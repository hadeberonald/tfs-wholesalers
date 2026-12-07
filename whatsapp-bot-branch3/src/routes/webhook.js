const crypto = require("crypto");
const express = require("express");
const router = express.Router();
const { handleIncomingMessage } = require("../services/menuRouter");
const { markAsRead } = require("../services/whatsapp");
const handoff = require("../services/handoff");
const { logEvent } = require("../services/analytics");
const { claimMessage } = require("../services/dedupe");
const { touchContact } = require("../services/contactStore");
const CampaignRecipient = require("../models/CampaignRecipient");

// _3 suffix = Vryheid's own credentials, set separately in Meta's App
// Dashboard for the Vryheid WABA/App.
//   VERIFY_TOKEN_3   — the string you type into Meta's "Verify token" box
//   META_APP_SECRET_3 — OPTIONAL. App settings → Basic → App secret. When set,
//                       every POST must carry a valid Meta signature; when not
//                       set, behaviour is identical to the other branch bots.
const { VERIFY_TOKEN_3: VERIFY_TOKEN } = process.env;

if (!VERIFY_TOKEN) {
  console.error("[Vryheid] VERIFY_TOKEN_3 is not set — Meta's webhook verification will be refused.");
}
if (!process.env.META_APP_SECRET_3) {
  console.log("[Vryheid] META_APP_SECRET_3 not set — webhook signatures are not being checked (optional).");
}

/**
 * Checks Meta's X-Hub-Signature-256 header against an HMAC of the raw request
 * body. Without this anyone who finds the URL could POST a fake payload —
 * including one claiming to come from an agent's number.
 * Optional: only enforced when META_APP_SECRET_3 is set. Needs req.rawBody,
 * captured by the express.json({ verify }) in server.ts.
 */
function verifySignature(req) {
  const APP_SECRET = process.env.META_APP_SECRET_3;
  if (!APP_SECRET) return true; // not configured — same as the other bots
  const header = req.get("x-hub-signature-256") || "";
  const raw = req.rawBody;
  if (!raw || !header.startsWith("sha256=")) return false;

  const expected = crypto.createHmac("sha256", APP_SECRET).update(raw).digest("hex");
  const received = header.slice("sha256=".length);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(received, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * GET /webhook
 * Meta calls this once when you save the webhook config in the App Dashboard,
 * and periodically to re-verify. Must echo back hub.challenge if the
 * verify token matches.
 */
router.get("/", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  // `VERIFY_TOKEN &&` — an unset token must never match a missing query param.
  if (VERIFY_TOKEN && mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("Webhook verified successfully (Vryheid).");
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

/** Delivery/read/failed receipts for messages WE sent. */
/**
 * Keeps Campaign recipients in step with Meta's receipts (matched on the
 * message id we stored when sending). Only ever moves a recipient forward —
 * receipts can arrive out of order.
 */
async function updateCampaignRecipient(status) {
  if (!status.id) return;
  const next = status.status;
  if (next === "delivered") {
    await CampaignRecipient.updateOne({ wamid: status.id, status: "sent" }, { $set: { status: "delivered", updatedAt: new Date() } });
  } else if (next === "read") {
    await CampaignRecipient.updateOne(
      { wamid: status.id, status: { $in: ["sent", "delivered"] } },
      { $set: { status: "read", updatedAt: new Date() } }
    );
  } else if (next === "failed") {
    await CampaignRecipient.updateOne(
      { wamid: status.id, status: { $in: ["sent", "delivered"] } },
      {
        $set: {
          status: "failed",
          errorCode: status.errors?.[0]?.code != null ? String(status.errors[0].code) : null,
          errorMessage: String(status.errors?.[0]?.error_data?.details || status.errors?.[0]?.title || "Failed").slice(0, 300),
          updatedAt: new Date(),
        },
      }
    );
  }
}

async function handleStatus(status) {
  try {
    await updateCampaignRecipient(status);
  } catch (err) {
    console.error("updateCampaignRecipient failed:", err.message);
  }
  if (handoff.isAgentNumber(status.recipient_id)) return; // agent-directed, not customer analytics
  await logEvent("message_status", {
    waId: status.recipient_id || null,
    meta: {
      status: status.status, // sent | delivered | read | failed
      pricingCategory: status.pricing?.category || null,
      billable: status.pricing?.billable ?? null,
      conversationOrigin: status.conversation?.origin?.type || null,
      // Failed sends (e.g. outside the 24h window) carry Meta's error here —
      // keep it so they're visible instead of silently disappearing.
      errorCode: status.errors?.[0]?.code ?? null,
      errorTitle: status.errors?.[0]?.title ?? null,
    },
  });
  if (status.status === "failed") {
    console.error(
      `[Vryheid] WhatsApp send FAILED to ${status.recipient_id}:`,
      JSON.stringify(status.errors || [])
    );
  }
}

async function handleMessage(message, profileName) {
  const waId = message.from; // sender's WhatsApp ID (phone number, no +)

  // Meta re-delivers when it doesn't get a quick 200 — never act twice.
  if (!(await claimMessage(message.id))) {
    console.log(`Duplicate webhook delivery ignored: ${message.id}`);
    return;
  }

  // Log inbound BEFORE the agent/customer branch so agent replies aren't
  // double-counted as customer "messages received".
  if (!handoff.isAgentNumber(waId)) {
    await logEvent("message_received", { waId, meta: { messageType: message.type } });
    // Save the number for Campaigns. Not marketing consent, and never allowed to break the reply.
    await touchContact(waId, profileName).catch((err) => console.error("touchContact failed:", err.message));
  }

  await markAsRead(message.id).catch((err) =>
    console.error("markAsRead failed:", err.response?.data || err.message)
  );

  // Is this message FROM one of our human agents (replying to a customer),
  // or FROM a customer (going through the normal bot flow)?
  if (handoff.isAgentNumber(waId)) {
    if (message.type === "text") {
      await handoff.relayAgentToCustomer(waId, message);
    }
    return;
  }

  await handleIncomingMessage(waId, message);
}

/**
 * POST /webhook
 * Meta calls this on every incoming message/status update.
 * Respond 200 quickly — Meta retries on non-200s — and do the work after.
 */
router.post("/", async (req, res) => {
  if (!verifySignature(req)) {
    console.warn("Vryheid webhook POST rejected: bad or missing signature.");
    return res.sendStatus(401);
  }

  res.sendStatus(200);

  // One POST can batch several entries, changes and messages — handle all of
  // them, and let one bad item fail without dropping the rest.
  for (const entry of req.body?.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value;
      if (!value) continue;

      for (const status of value.statuses || []) {
        try {
          await handleStatus(status);
        } catch (err) {
          console.error("Error handling status callback:", err.response?.data || err);
        }
      }

      for (const message of value.messages || []) {
        try {
          const profileName = (value.contacts || []).find((c) => c.wa_id === message.from)?.profile?.name;
          await handleMessage(message, profileName);
        } catch (err) {
          console.error("Error handling inbound message:", err.response?.data || err);
        }
      }
    }
  }
});

module.exports = router;
module.exports.verifySignature = verifySignature;
