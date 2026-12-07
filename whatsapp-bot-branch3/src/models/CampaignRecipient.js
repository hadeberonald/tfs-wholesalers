const { getConnection } = require("../config/db");
const { schema } = require("./campaignRecipientSchema");

// Compiled against Vryheid's own connection (see config/db.js), same as Session.js.
const conn = getConnection();
module.exports = conn.models.CampaignRecipient || conn.model("CampaignRecipient", schema);
