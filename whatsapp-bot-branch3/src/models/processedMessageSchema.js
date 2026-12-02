const mongoose = require("mongoose");

/**
 * One row per inbound WhatsApp message id (wamid) we've already handled.
 * Meta re-delivers webhooks when it doesn't get a fast 200, so without this a
 * retry would e.g. create a second order handoff. Rows expire after 2 days —
 * far longer than Meta's retry window.
 */
const schema = new mongoose.Schema({
  messageId: { type: String, required: true, unique: true },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 2 },
});

module.exports = { schema };
