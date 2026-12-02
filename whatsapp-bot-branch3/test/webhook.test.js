/**
 * Webhook tests with REAL assertions (unlike simulate*.js, which only print a
 * log). Exits non-zero on any failure, so `npm test` can actually fail.
 * No MongoDB or WhatsApp access — models and sends are faked.
 */
process.env.VERIFY_TOKEN_3 = "test-verify-token";
process.env.META_APP_SECRET_3 = "test-app-secret";
process.env.ORDERS_AGENT_NUMBER_3 = "27811110001";
process.env.SUPPORT_AGENT_NUMBER_3 = "27811110002";

const assert = require("assert");
const crypto = require("crypto");
const http = require("http");
const express = require("express");

const { installFakeModels } = require("./mocks/installFakeModels");
const fakes = installFakeModels();

// Stub outgoing WhatsApp calls BEFORE requiring anything that destructures them.
const whatsapp = require("../src/services/whatsapp");
const sent = [];
let failSendsTo = null;
whatsapp.sendText = async (to, body) => {
  if (failSendsTo === to) throw new Error("(#131047) Re-engagement message");
  sent.push({ fn: "sendText", to, body });
  return `wamid.OUT${sent.length}`;
};
whatsapp.sendList = async (to, menuDef) => {
  sent.push({ fn: "sendList", to, header: menuDef.header });
  return `wamid.OUT${sent.length}`;
};
whatsapp.sendDocument = async (to) => {
  sent.push({ fn: "sendDocument", to });
  return `wamid.OUT${sent.length}`;
};
whatsapp.markAsRead = async () => {};

const webhookRouter = require("../src/routes/webhook");

const app = express();
app.use(express.json({ verify: (req, res, buf) => { req.rawBody = buf; } }));
app.use("/webhook", webhookRouter);

const sign = (body, secret = process.env.META_APP_SECRET_3) =>
  "sha256=" + crypto.createHmac("sha256", secret).update(body).digest("hex");

function request(port, { method = "POST", path = "/webhook", body, headers = {} }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, path, method, headers: { "content-type": "application/json", ...headers } },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve({ status: res.statusCode, body: data }));
      }
    );
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

async function waitFor(cond, label, ms = 2000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (cond()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`Timed out waiting for: ${label}`);
}

const textMsg = (id, from, text) => ({ id, from, type: "text", text: { body: text } });
const payload = (...changes) => JSON.stringify({ entry: [{ changes: changes.map((value) => ({ value })) }] });
const signed = (body) => ({ "x-hub-signature-256": sign(body) });

async function run() {
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  const results = [];
  const check = (name, fn) => results.push([name, fn]);

  check("GET verify: correct token echoes the challenge", async () => {
    const r = await request(port, {
      method: "GET",
      path: "/webhook?hub.mode=subscribe&hub.verify_token=test-verify-token&hub.challenge=abc123",
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body, "abc123");
  });

  check("GET verify: wrong or missing token is refused", async () => {
    const wrong = await request(port, {
      method: "GET",
      path: "/webhook?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=x",
    });
    assert.strictEqual(wrong.status, 403);
    const missing = await request(port, { method: "GET", path: "/webhook?hub.mode=subscribe&hub.challenge=x" });
    assert.strictEqual(missing.status, 403);
  });

  check("POST: missing or wrong signature is rejected and nothing is processed", async () => {
    const body = payload({ messages: [textMsg("wamid.SIG1", "27735550100", "hi")] });
    const none = await request(port, { body });
    assert.strictEqual(none.status, 401);
    const bad = await request(port, { body, headers: { "x-hub-signature-256": sign(body, "wrong-secret") } });
    assert.strictEqual(bad.status, 401);
    await new Promise((r) => setTimeout(r, 100));
    assert.strictEqual(sent.length, 0, "unsigned request must not trigger any send");
  });

  check("POST: forged agent message is rejected", async () => {
    const body = payload({ messages: [textMsg("wamid.FORGE", "27811110002", "Your order is free!")] });
    const r = await request(port, { body });
    assert.strictEqual(r.status, 401);
    assert.strictEqual(sent.length, 0);
  });

  check("POST: signed batch with several messages processes every one", async () => {
    sent.length = 0;
    const body = payload(
      { messages: [textMsg("wamid.B1", "27735550101", "hi"), textMsg("wamid.B2", "27735550102", "hello")] },
      { messages: [textMsg("wamid.B3", "27735550103", "menu")] }
    );
    const r = await request(port, { body, headers: signed(body) });
    assert.strictEqual(r.status, 200);
    await waitFor(() => sent.filter((s) => s.fn === "sendList").length === 3, "3 main menus");
    const recipients = sent.filter((s) => s.fn === "sendList").map((s) => s.to).sort();
    assert.deepStrictEqual(recipients, ["27735550101", "27735550102", "27735550103"]);
  });

  check("POST: a repeated delivery of the same message id is ignored", async () => {
    sent.length = 0;
    const body = payload({ messages: [textMsg("wamid.DUP", "27735550104", "hi")] });
    await request(port, { body, headers: signed(body) });
    await waitFor(() => sent.some((s) => s.fn === "sendList"), "first delivery handled");
    const afterFirst = sent.length;
    await request(port, { body, headers: signed(body) }); // Meta retry
    await new Promise((r) => setTimeout(r, 200));
    assert.strictEqual(sent.length, afterFirst, "retry must not send anything again");
  });

  check("Without META_APP_SECRET_3 the webhook works unsigned, like the other bots", async () => {
    sent.length = 0;
    const saved = process.env.META_APP_SECRET_3;
    delete process.env.META_APP_SECRET_3;
    try {
      const body = payload({ messages: [textMsg("wamid.NOSECRET", "27735550108", "hi")] });
      const r = await request(port, { body });
      assert.strictEqual(r.status, 200);
      await waitFor(() => sent.some((s) => s.fn === "sendList" && s.to === "27735550108"), "menu sent without signature");
    } finally {
      process.env.META_APP_SECRET_3 = saved;
    }
  });

  check("Handoff: if the agent can't be alerted the customer is rolled back to the menu", async () => {
    sent.length = 0;
    const customer = "27735550105";
    failSendsTo = process.env.SUPPORT_AGENT_NUMBER_3;
    const open = (id, text) => payload({ messages: [textMsg(id, customer, text)] });
    // Select "Customer support" via a list reply
    const listReply = JSON.stringify({
      entry: [{ changes: [{ value: { messages: [{
        id: "wamid.SUP1", from: customer, type: "interactive",
        interactive: { type: "list_reply", list_reply: { id: "support" } },
      }] } }] }],
    });
    await request(port, { body: listReply, headers: signed(listReply) });
    await waitFor(
      () => sent.some((s) => s.to === customer && /couldn't reach a team member/.test(s.body || "")),
      "apology to customer"
    );
    failSendsTo = null;
    const session = await fakes.Session.findOne({ waId: customer });
    assert.notStrictEqual(session.mode, "handoff", "customer must not be stuck in handoff");
    const queued = await fakes.QueueEntry.findOne({ customerWaId: customer });
    assert.strictEqual(queued, null, "queue entry must be removed");
    void open;
  });

  check("Handoff: when the agent alert succeeds the customer is connected", async () => {
    sent.length = 0;
    const customer = "27735550106";
    const listReply = JSON.stringify({
      entry: [{ changes: [{ value: { messages: [{
        id: "wamid.SUP2", from: customer, type: "interactive",
        interactive: { type: "list_reply", list_reply: { id: "support" } },
      }] } }] }],
    });
    await request(port, { body: listReply, headers: signed(listReply) });
    await waitFor(() => sent.some((s) => s.to === customer && /connected to a team member/.test(s.body || "")), "connected");
    const session = await fakes.Session.findOne({ waId: customer });
    assert.strictEqual(session.mode, "handoff");
    assert.ok(sent.some((s) => s.to === process.env.SUPPORT_AGENT_NUMBER_3 && /New support query/.test(s.body || "")));
  });

  check("Status callbacks: failed sends are logged with Meta's error code", async () => {
    const body = payload({
      statuses: [{
        id: "wamid.X", status: "failed", recipient_id: "27735550107",
        errors: [{ code: 131047, title: "Re-engagement message" }],
      }],
    });
    await request(port, { body, headers: signed(body) });
    await waitFor(() => fakes.AnalyticsEvent._docs.some((d) => d.type === "message_status" && d.meta?.errorCode === 131047), "failed status logged");
  });

  let failed = 0;
  const origError = console.error;
  console.error = () => {}; // quiet the expected error logs
  const origWarn = console.warn;
  console.warn = () => {};
  for (const [name, fn] of results) {
    try {
      await fn();
      console.log(`  ✓ ${name}`);
    } catch (e) {
      failed++;
      console.log(`  ✗ ${name}\n      ${e.message}`);
    }
  }
  console.error = origError;
  console.warn = origWarn;
  server.close();
  console.log(failed ? `\n${failed} FAILED` : `\nAll ${results.length} webhook tests passed`);
  process.exit(failed ? 1 : 0);
}

run().catch((e) => {
  console.error("TEST HARNESS ERROR:", e);
  process.exit(1);
});
