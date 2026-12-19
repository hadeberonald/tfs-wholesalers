// services/campaignSender.js — sends queued Campaigns, a few messages at a time.
//
// Runs inside the same Node process as the rest of the site (started from
// server.ts), so there is no extra Render service. All progress lives in Mongo
// (Campaign + CampaignRecipient), which means a restart or deploy in the middle
// of a send simply carries on with whoever is still "queued".
const Campaign = require("../models/Campaign");
const CampaignRecipient = require("../models/CampaignRecipient");
const Contact = require("../models/Contact");
const { sendTemplate, uploadMediaFromUrl, inferMimeType } = require("./whatsapp");

const BATCH_SIZE = 20;
const GAP_MS = 150; // ~6 messages/second — well under Meta's throughput limits
const IDLE_MS = 5000;
const ERROR_BACKOFF_MS = 15000;

// Errors that mean "something is wrong with the template/account", not "this
// one recipient is unreachable". The campaign pauses (and that recipient goes
// back in the queue) so the admin can fix it and press Resume.
const SYSTEMIC_CODES = new Set([
  190, // access token expired / invalid
  100, // invalid parameter
  131031, // account locked
  131042, // payment method problem
  132000, // template parameter count mismatch
  132001, // template doesn't exist in this language
  132005, // translated text too long
  132007, // template violates policy
  132012, // template parameter format mismatch
  132015, // template paused
  132016, // template disabled
]);
const THROUGHPUT_CODE = 130429; // slow down, then retry

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function firstName(name) {
  const first = String(name || "").trim().split(/\s+/)[0] || "";
  // WhatsApp rejects empty variables; profile names are sometimes only emoji.
  return /\p{L}/u.test(first) ? first.slice(0, 40) : "there";
}

function buildComponents(campaign, recipient) {
  const components = [];
  if (campaign.headerFormat === "DOCUMENT") {
    components.push({
      type: "header",
      parameters: [{ type: "document", document: { id: campaign.mediaId, filename: campaign.documentFilename || "brochure.pdf" } }],
    });
  } else if (campaign.headerFormat === "IMAGE") {
    components.push({ type: "header", parameters: [{ type: "image", image: { id: campaign.mediaId } }] });
  }
  if (campaign.bodyVarCount >= 1) {
    components.push({ type: "body", parameters: [{ type: "text", text: firstName(recipient.name) }] });
  }
  if (campaign.stopButtonIndex !== null && campaign.stopButtonIndex !== undefined) {
    components.push({
      type: "button",
      sub_type: "quick_reply",
      index: String(campaign.stopButtonIndex),
      parameters: [{ type: "payload", payload: "STOP_PROMOS" }],
    });
  }
  return components;
}

function parseSendError(err) {
  const e = err?.response?.data?.error;
  return {
    code: e?.code ?? null,
    message: String(e?.error_data?.details || e?.message || err?.message || "Send failed").slice(0, 300),
  };
}

async function setRecipient(id, fields) {
  await CampaignRecipient.updateOne({ _id: id }, { $set: { ...fields, updatedAt: new Date() } });
}

async function processOnce() {
  const campaign = await Campaign.findOne({ status: { $in: ["queued", "sending"] } }).sort({ createdAt: 1 });
  if (!campaign) return false;

  if (campaign.status === "queued") {
    try {
      let mediaId = campaign.mediaId;
      if (campaign.headerFormat !== "NONE" && !mediaId) {
        mediaId = await uploadMediaFromUrl(
          campaign.documentUrl,
          inferMimeType(campaign.documentFilename || ""),
          campaign.documentFilename || "file"
        );
      }
      const claimed = await Campaign.updateOne(
        { _id: campaign._id, status: "queued" },
        { $set: { status: "sending", startedAt: campaign.startedAt || new Date(), mediaId, error: null } }
      );
      if (!claimed.matchedCount) return true; // cancelled/changed while we were preparing
      campaign.mediaId = mediaId;
    } catch (err) {
      console.error(`[Campaigns] Could not prepare "${campaign.name}":`, err.message);
      await Campaign.updateOne(
        { _id: campaign._id },
        { $set: { status: "failed", error: `Could not upload the attachment to WhatsApp: ${err.message}`.slice(0, 400) } }
      );
      return true;
    }
  }

  // Claim a batch atomically so the same person can never be messaged twice.
  const batch = [];
  for (let i = 0; i < BATCH_SIZE; i++) {
    const r = await CampaignRecipient.findOneAndUpdate(
      { campaignId: campaign._id, status: "queued" },
      { $set: { status: "sending", updatedAt: new Date() } },
      { new: true }
    );
    if (!r) break;
    batch.push(r);
  }

  if (batch.length === 0) {
    const pending = await CampaignRecipient.countDocuments({
      campaignId: campaign._id,
      status: { $in: ["queued", "sending"] },
    });
    if (pending === 0) {
      await Campaign.updateOne(
        { _id: campaign._id, status: "sending" },
        { $set: { status: "completed", completedAt: new Date() } }
      );
      console.log(`[Campaigns] "${campaign.name}" finished.`);
    }
    return pending > 0 ? false : true;
  }

  for (let i = 0; i < batch.length; i++) {
    const r = batch[i];

    // Honour Pause / Cancel immediately: hand the unsent claims back.
    const live = await Campaign.findById(campaign._id).select("status").lean();
    if (!live || live.status !== "sending") {
      const rest = batch.slice(i).map((x) => x._id);
      await CampaignRecipient.updateMany(
        { _id: { $in: rest }, status: "sending" },
        { $set: { status: live?.status === "cancelled" ? "skipped" : "queued", errorMessage: live?.status === "cancelled" ? "Campaign cancelled" : null, updatedAt: new Date() } }
      );
      return true;
    }

    // Someone may have replied STOP since this campaign was queued.
    if (!campaign.isTest) {
      const contact = await Contact.findOne({ waId: r.waId }).select("optedIn optedOut").lean();
      if (!contact || !contact.optedIn || contact.optedOut) {
        await setRecipient(r._id, { status: "skipped", errorMessage: "Not opted in any more" });
        continue;
      }
    }

    try {
      const wamid = await sendTemplate(r.waId, campaign.templateName, campaign.language, buildComponents(campaign, r));
      await setRecipient(r._id, { status: "sent", wamid, sentAt: new Date(), errorCode: null, errorMessage: null });
    } catch (err) {
      const { code, message } = parseSendError(err);
      console.error(`[Campaigns] send to ${r.waId} failed (${code}): ${message}`);

      if (code === THROUGHPUT_CODE) {
        await setRecipient(r._id, { status: "queued" });
        await sleep(30000);
        continue;
      }
      if (SYSTEMIC_CODES.has(Number(code))) {
        // Put this person (and the rest of the batch) back and stop, so Resume retries them.
        const rest = batch.slice(i).map((x) => x._id);
        await CampaignRecipient.updateMany({ _id: { $in: rest }, status: "sending" }, { $set: { status: "queued", updatedAt: new Date() } });
        await Campaign.updateOne(
          { _id: campaign._id, status: "sending" },
          { $set: { status: "paused", error: `Paused automatically — Meta error ${code}: ${message}` } }
        );
        return true;
      }
      await setRecipient(r._id, { status: "failed", errorCode: code != null ? String(code) : null, errorMessage: message });
    }
    await sleep(GAP_MS);
  }
  return true;
}

let started = false;

function startCampaignWorker() {
  if (started) return;
  started = true;

  (async () => {
    // Anything still "sending" belongs to a process that died mid-send. We can't
    // know whether Meta accepted it, so don't risk a duplicate — flag it.
    try {
      const res = await CampaignRecipient.updateMany(
        { status: "sending" },
        { $set: { status: "failed", errorMessage: "Interrupted by a restart — may or may not have been delivered", updatedAt: new Date() } }
      );
      if (res.modifiedCount) console.warn(`[Campaigns] ${res.modifiedCount} recipient(s) were mid-send at restart and were marked failed.`);
    } catch (err) {
      console.error("[Campaigns] startup recovery failed:", err.message);
    }

    console.log("[Campaigns] Ladysmith campaign worker started.");
    for (;;) {
      let worked = false;
      try {
        worked = await processOnce();
      } catch (err) {
        console.error("[Campaigns] worker error:", err.message);
        await sleep(ERROR_BACKOFF_MS);
      }
      await sleep(worked ? 200 : IDLE_MS);
    }
  })();
}

module.exports = { startCampaignWorker, processOnce, buildComponents, firstName, parseSendError };
