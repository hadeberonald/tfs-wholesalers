const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  campaignId: { type: mongoose.Schema.Types.ObjectId, required: true },
  waId: { type: String, required: true },
  name: { type: String, default: null },
  status: {
    type: String,
    enum: ["queued", "sending", "sent", "delivered", "read", "failed", "skipped"],
    default: "queued",
  },
  wamid: { type: String, default: null }, // Meta's message id — used to match delivery/read receipts
  errorCode: { type: String, default: null },
  errorMessage: { type: String, default: null },
  sentAt: { type: Date, default: null },
  updatedAt: { type: Date, default: Date.now },
});

schema.index({ campaignId: 1, status: 1 });
schema.index({ wamid: 1 }, { sparse: true });

module.exports = { schema };
