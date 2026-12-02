const ProcessedMessage = require("../models/ProcessedMessage");

/**
 * Returns true the first time a message id is seen, false for any repeat.
 * Relies on the unique index on messageId — the insert itself is the lock,
 * so it is safe even with several server instances.
 */
async function claimMessage(messageId) {
  if (!messageId) return true; // nothing to dedupe on; process it
  try {
    await ProcessedMessage.create({ messageId });
    return true;
  } catch (err) {
    if (err && err.code === 11000) return false;
    throw err;
  }
}

module.exports = { claimMessage };
