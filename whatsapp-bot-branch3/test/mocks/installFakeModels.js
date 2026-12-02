const { createFakeModel } = require("./fakeModel");

/**
 * Must be called BEFORE requiring any service/route file in the test process —
 * it intercepts their `require("../models/...")` calls and hands back in-memory
 * fakes, so no real MongoDB connection is ever opened.
 */
function installFakeModels() {
  const fakes = {
    Session: createFakeModel(),
    QueueEntry: createFakeModel(),
    MessageIndex: createFakeModel(),
    Counter: createFakeModel(),
    AnalyticsEvent: createFakeModel(),
    BotMessage: createFakeModel(),
    PromoDocument: createFakeModel(),
    ProcessedMessage: createFakeModel({ uniqueKeys: ["messageId"] }),
  };

  for (const [name, fake] of Object.entries(fakes)) {
    const path = require.resolve(`../../src/models/${name}`);
    require.cache[path] = { id: path, filename: path, loaded: true, exports: fake };
  }
  return fakes;
}

module.exports = { installFakeModels };
