const Session = require("../models/Session");

/**
 * Same function names/shape as the original in-memory version — every
 * caller just needed `await` added in front. Session survives restarts now.
 */

async function getSession(waId) {
  // Upsert instead of find-then-create: two messages from a brand-new customer
  // arriving at the same moment would otherwise race and one would hit a
  // duplicate-key error (and be dropped).
  return Session.findOneAndUpdate(
    { waId },
    { $setOnInsert: { waId } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

async function setSession(waId, updates) {
  const doc = await Session.findOneAndUpdate(
    { waId },
    { ...updates, lastActive: new Date() },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  return doc;
}

module.exports = { getSession, setSession };
