const { getConnection } = require("../config/db");
const { schema } = require("./campaignSchema");

// Compiled against Ladysmith's own connection (see config/db.js), same as Session.js.
const conn = getConnection();
module.exports = conn.models.Campaign || conn.model("Campaign", schema);
