const Contact = require("../models/Contact");

/**
 * Called for every inbound customer message. Saves the number (and WhatsApp
 * profile name) so it can be used by Campaigns — but NEVER opts anyone in.
 * Must never throw into the message flow: callers wrap it, and a failure here
 * must not stop the bot replying.
 */
async function touchContact(waId, profileName) {
  const now = new Date();
  const name = typeof profileName === "string" ? profileName.trim().slice(0, 80) : "";

  await Contact.updateOne(
    { waId },
    {
      $set: { lastSeen: now },
      $setOnInsert: { source: "bot", firstSeen: now, optedIn: false, optedOut: false, ...(name ? { name } : {}) },
    },
    { upsert: true }
  );

  // Fill in a missing name later, but never overwrite one an admin imported.
  if (name) {
    await Contact.updateOne({ waId, $or: [{ name: null }, { name: "" }] }, { $set: { name } });
  }
}

/** Customer chose "Promo updates" in the bot menu — an explicit opt-in (also clears an earlier STOP). */
async function optIn(waId, source = "bot_menu") {
  const now = new Date();
  await Contact.updateOne(
    { waId },
    {
      $set: { optedIn: true, optInSource: source, optInAt: now, optedOut: false, optedOutAt: null, lastSeen: now },
      $setOnInsert: { source: "bot", firstSeen: now },
    },
    { upsert: true }
  );
}

/** STOP / "Stop promotions" button. Always wins over any earlier opt-in. */
async function optOut(waId) {
  const now = new Date();
  await Contact.updateOne(
    { waId },
    {
      $set: { optedOut: true, optedOutAt: now, lastSeen: now },
      $setOnInsert: { source: "bot", firstSeen: now, optedIn: false },
    },
    { upsert: true }
  );
}

module.exports = { touchContact, optIn, optOut };
