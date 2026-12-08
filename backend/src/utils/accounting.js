async function lockEditableMonth(conn, tenantId, date) {
  const month = `${date.slice(0, 7)}-01`;
  const [rows] = await conn.query(
    `SELECT status FROM monthly_hisab
     WHERE tenant_id = ? AND month = ? FOR UPDATE`,
    [tenantId, month],
  );
  if (rows[0]?.status === "finalized") {
    const error = new Error("Entries cannot be changed for a finalized month");
    error.status = 409;
    throw error;
  }
}

module.exports = { lockEditableMonth };
