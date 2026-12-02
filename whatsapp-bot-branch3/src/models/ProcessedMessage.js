const { getConnection } = require("../config/db");
const { schema } = require("./processedMessageSchema");

const conn = getConnection();
module.exports = conn.models.ProcessedMessage || conn.model("ProcessedMessage", schema);
