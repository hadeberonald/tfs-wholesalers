/**
 * All menu content lives here. Edit this file to change wording, options,
 * or add new branches — you shouldn't need to touch the routing logic
 * in services/menuRouter.js for most content changes.
 *
 * Each interactive LIST message needs:
 *  - header/body/footer text
 *  - a button label (what the user taps to open the list)
 *  - sections -> rows (each row needs a unique "id" used to route the reply)
 *
 * NOTE: Promotions (retail/wholesale) and Daily Specials no longer have their
 * files defined here — an admin uploads them from the storefront admin panel
 * (Admin -> Promo Files), and menuRouter.js fetches whatever's currently
 * uploaded from the PromoDocument collection at send time. The textReplies
 * below are only used as a fallback if nothing has been uploaded yet.
 *
 * NOTE: welcomeText, mainMenu.body, promotionsMenu.body, and every entry in
 * textReplies + fallbackText can ALSO be overridden by an admin from the
 * storefront admin panel (Admin -> WhatsApp Bot -> Bot Messages), stored in
 * the BotMessage collection. services/messages.js reads that collection
 * first and only falls back to the values below if nothing's been saved.
 * Everything in this file is still the source of truth for the *default*
 * wording (and for anything not yet exposed to the admin, like menu row
 * titles) — just don't assume these strings are what actually gets sent
 * once an admin has customized a message.
 */

const BUSINESS_NAME = "TFS Vryheid";

module.exports = {
  BUSINESS_NAME,

  // Shown once, then whenever the user types something like "hi" or "menu"
  welcomeText:
    `Welcome to the ${BUSINESS_NAME} Main Menu 👋 Select from the options below 🔢\n\n` +
    `To place an order, select the first option.`,

  mainMenu: {
    id: "main_menu",
    header: "Main Menu",
    body: `Welcome to the ${BUSINESS_NAME} Main Menu 👋`,
    footer: "Tap to select an item",
    buttonText: "Main Menu",
    sections: [
      {
        title: "Options",
        rows: [
          { id: "order", title: "Place an order 📝🚗", description: "" },
          { id: "promotions", title: "Promotions 💥", description: "" },
          { id: "location", title: "Location 📍", description: "" },
          { id: "support", title: "Customer support 🏬", description: "" },
          { id: "specials", title: "Daily specials 🥳", description: "" },
          { id: "promo_optin", title: "Promo updates 🔔", description: "" },
        ],
      },
    ],
  },

  // Shown after "Place an order" so the customer picks Retail or Wholesale —
  // each routes to a different agent number (see config/agents.js).
  orderTypeMenu: {
    id: "order_type_menu",
    header: "Place an order 📝🚗",
    body: "What type of order would you like to place? ⬇️",
    footer: "Tap to select an item",
    buttonText: "Choose Order Type",
    sections: [
      {
        title: "Order type",
        rows: [
          { id: "retail_order", title: "Retail orders 🛒", description: "" },
          { id: "wholesale_order", title: "Wholesale orders 📦", description: "" },
          { id: "butchery_order", title: "Butchery orders 🥩", description: "" },
          { id: "main_menu", title: "Main Menu", description: "" },
        ],
      },
    ],
  },

  promotionsMenu: {
    id: "promotions_menu",
    header: "Promotions 💥",
    body: "Please choose from the options below ⬇️",
    footer: "Tap to select an item",
    buttonText: "Choose Promotion",
    sections: [
      {
        title: "Promotions",
        rows: [
          { id: "retail_promo", title: "Retail Promotion", description: "" },
          { id: "wholesale_promo", title: "Wholesale Promotion", description: "" },
          { id: "butchery_promo", title: "Butchery Promotion", description: "" },
          { id: "main_menu", title: "Main Menu", description: "" },
        ],
      },
    ],
  },

  // Static replies keyed by row id — text-only responses, and fallbacks for
  // retail_promo / wholesale_promo / specials when no file has been uploaded.
  textReplies: {
    promo_optin:
      `You're subscribed to ${BUSINESS_NAME} promo updates ✅\n\nWe'll send you our specials and campaigns. ` +
      `Reply STOP at any time to unsubscribe.`,
    promo_optout:
      "You've been unsubscribed from promo updates 👍 You can subscribe again any time from the main menu.",
    location:
      "📍 TFS Vryheid\n\nPlease contact us for our address and trading hours.",
    support:
      "How can we help you?\n\nPlease reply with any request/account query/complaint below, and our support team will receive your message.",
    specials:
      "*Daily Specials* 🥳\nCheck back each morning — today's specials will be posted here.",
    retail_promo:
      "Sorry, the retail promotion isn't available right now. Please check back soon.",
    wholesale_promo:
      "Sorry, the wholesale promotion isn't available right now. Please check back soon.",
    butchery_promo:
      "Sorry, the butchery promotion isn't available right now. Please check back soon.",
    order:
      "Welcome to the TFS Vryheid orders & deliveries on WhatsApp 📝🚗\n\n" +
      "Please give us your name so we know who we're speaking to.\n\n" +
      "If you DO NOT want to place an order, click Main Menu.",
  },

  fallbackText:
    "Sorry, I didn't understand that 🤔 Type \"menu\" to see the options again.",
};
