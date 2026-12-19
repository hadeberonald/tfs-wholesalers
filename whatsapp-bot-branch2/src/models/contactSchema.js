const mongoose = require("mongoose");

/**
 * Everyone who has messaged the bot, plus anyone an admin imported.
 *
 * Saving a number here is NOT marketing consent. Campaigns only go to
 * contacts where optedIn === true AND optedOut !== true:
 *   - optedIn is set by the "Promo updates" bot menu option, or by an admin
 *     import that ticked the consent confirmation (recorded in optInSource).
 *   - optedOut is set by a STOP reply / "Stop promotions" button, and always
 *     wins — an import never re-subscribes someone who opted out.
 */
const schema = new mongoose.Schema({
  waId: { type: String, required: true, unique: true, index: true }, // digits only, e.g. 27735550001
  name: { type: String, default: null },
  source: { type: String, enum: ["bot", "import"], default: "bot" },
  optedIn: { type: Boolean, default: false, index: true },
  optInSource: { type: String, default: null }, // "bot_menu" | "import: <note>"
  optInAt: { type: Date, default: null },
  optedOut: { type: Boolean, default: false },
  optedOutAt: { type: Date, default: null },
  firstSeen: { type: Date, default: Date.now },
  lastSeen: { type: Date, default: Date.now },
});

module.exports = { schema };
