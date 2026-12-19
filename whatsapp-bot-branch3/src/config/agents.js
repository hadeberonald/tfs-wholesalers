/**
 * Human agent numbers, in WhatsApp wa_id format (digits only, no +, no spaces).
 * e.g. South African number +27 73 572 0641 -> "27735720641"
 *
 * Each "queue" is a single agent number for now. If you later want a team
 * inbox rather than one phone per queue, replace this with a proper
 * ticket/routing system — this is deliberately the simplest version that works.
 */

module.exports = {
  // _3 suffix = Vryheid's own agents. Deliberately NOT falling back to
  // Dundee's ORDERS_AGENT_NUMBER/SUPPORT_AGENT_NUMBER — if _3 isn't set,
  // messages should go to an obvious placeholder, not silently to Dundee's
  // staff.
  ORDERS_AGENT: process.env.ORDERS_AGENT_NUMBER_3 || "27000000001",
  SUPPORT_AGENT: process.env.SUPPORT_AGENT_NUMBER_3 || "27000000002",

  // Wholesale orders go to their own number. Until WHOLESALE_AGENT_NUMBER_3 is
  // set it falls back to Vryheid's OWN orders agent (never another branch's),
  // so choosing "Wholesale orders" still reaches a person.
  WHOLESALE_AGENT:
    process.env.WHOLESALE_AGENT_NUMBER_3 ||
    process.env.ORDERS_AGENT_NUMBER_3 ||
    "27000000001",

  // Butchery orders: same idea — own number once BUTCHERY_AGENT_NUMBER_3 is set,
  // otherwise Vryheid's own orders agent (never another branch's).
  BUTCHERY_AGENT:
    process.env.BUTCHERY_AGENT_NUMBER_3 ||
    process.env.ORDERS_AGENT_NUMBER_3 ||
    "27000000001",

  // Any of these agent numbers, typed as a message BY the agent, hands the
  // customer back to the bot and shows them the main menu again.
  CLOSE_COMMANDS: ["/close", "/end", "/menu", "close chat", "done"],
};
