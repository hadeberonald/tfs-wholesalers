const express = require("express");
const router = express.Router();
const { handleIncomingMessage } = require("../services/menuRouter");
const { markAsRead } = require("../services/whatsapp");
const handoff = require("../services/handoff");
const { logEvent } = require("../services/analytics");
const { touchContact } = require("../services/contactStore");
const CampaignRecipient = require("../models/CampaignRecipient");

// _2 suffix = Ladysmith's own verify token, set separately in Meta's
// App Dashboard for the Ladysmith WABA/App.
const { VERIFY_TOKEN_2: VERIFY_TOKEN } = process.env;

/**
 * Keeps Campaign recipients in step with Meta's receipts (matched on the
 * message id stored when sending). Only ever moves a recipient forward —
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

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("Webhook verified successfully.");
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

/**
 * POST /webhook
 * Meta calls this on every incoming message/status update.
 * Always respond 200 quickly — Meta retries aggressively on non-200s,
 * so do the real work async and don't block the response on it.
 */
router.post("/", async (req, res) => {
  // Respond immediately; process after
  res.sendStatus(200);

  try {
    const entry = req.body.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;

    // Delivery/read/failed receipts for messages WE sent. This is the only
    // place Meta gives us pricing data (category + billable), so this can't
    // be dropped the way the old handler dropped it — it's the sole source
    // for both "messages delivered" and all pricing analytics.
    if (value?.statuses) {
      for (const status of value.statuses) {
        await updateCampaignRecipient(status).catch((err) =>
          console.error("updateCampaignRecipient failed:", err.message)
        );
        if (handoff.isAgentNumber(status.recipient_id)) continue; // agent-directed, not customer analytics
        await logEvent("message_status", {
          waId: status.recipient_id || null,
          meta: {
            status: status.status, // sent | delivered | read | failed
            pricingCategory: status.pricing?.category || null,
            billable: status.pricing?.billable ?? null,
            conversationOrigin: status.conversation?.origin?.type || null,
          },
        });
      }
      return;
    }

    // Ignore anything that's neither a status callback nor an inbound message.
    if (!value?.messages) return;

    const message = value.messages[0];
    const waId = message.from; // sender's WhatsApp ID (phone number, no +)

    // Log inbound BEFORE the agent/customer branch so agent replies aren't
    // double-counted as customer "messages received" — isAgentNumber below
    // still routes correctly either way, but this keeps the metric to
    // customer-originated traffic to match "messages received" as sold.
    if (!handoff.isAgentNumber(waId)) {
      await logEvent("message_received", { waId, meta: { messageType: message.type } });
      // Save the number for Campaigns. Not marketing consent, and never allowed to break the reply.
      const profileName = (value.contacts || []).find((c) => c.wa_id === waId)?.profile?.name;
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
  } catch (err) {
    console.error("Error handling webhook payload:", err.response?.data || err);
  }
});

module.exports = router;