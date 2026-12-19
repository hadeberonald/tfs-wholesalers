const mongoose = require("mongoose");

/**
 * One bulk (or test) send of an approved WhatsApp template. Recipients live in
 * their own collection (campaignRecipientSchema.js) so a campaign with
 * thousands of people never hits Mongo's document size limit, and so progress
 * survives a Render restart.
 */
const schema = new mongoose.Schema({
  name: { type: String, required: true },
  templateName: { type: String, required: true },
  language: { type: String, required: true }, // e.g. "en"
  headerFormat: { type: String, enum: ["NONE", "DOCUMENT", "IMAGE"], default: "NONE" },
  documentUrl: { type: String, default: null }, // Cloudinary URL of the attachment
  documentFilename: { type: String, default: null },
  mediaId: { type: String, default: null }, // Meta media id, uploaded once when the send starts
  bodyVarCount: { type: Number, default: 0 }, // 0 or 1 — {{1}} is filled with the contact's first name
  stopButtonIndex: { type: Number, default: null }, // index of the "Stop promotions" quick-reply button, if any
  isTest: { type: Boolean, default: false },
  status: {
    type: String,
    enum: ["queued", "sending", "paused", "completed", "cancelled", "failed"],
    default: "queued",
    index: true,
  },
  error: { type: String, default: null },
  createdBy: { type: String, default: null },
  createdAt: { type: Date, default: Date.now },
  startedAt: { type: Date, default: null },
  completedAt: { type: Date, default: null },
});

module.exports = { schema };
