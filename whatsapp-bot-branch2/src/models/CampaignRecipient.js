const { getConnection } = require("../config/db");
const { schema } = require("./campaignRecipientSchema");

// Compiled against Ladysmith's own connection (see config/db.js), same as Session.js.
const conn = getConnection();
module.exports = conn.models.CampaignRecipient || conn.model("CampaignRecipient", schema);
