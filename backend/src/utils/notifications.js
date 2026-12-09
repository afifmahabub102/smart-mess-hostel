async function createNotification(executor, { tenantId, userId, type, message }) {
  await executor.query(
    `INSERT INTO notifications (tenant_id, user_id, type, message)
     VALUES (?, ?, ?, ?)`,
    [tenantId, userId, type, message],
  );
}

async function notifyTenantManagers(executor, tenantId, type, message) {
  const [managers] = await executor.query(
    `SELECT user_id AS userId
     FROM memberships
     WHERE tenant_id = ? AND status = 'active'
       AND role IN ('manager', 'hostel_manager')`,
    [tenantId],
  );
  for (const manager of managers) {
    await createNotification(executor, {
      tenantId,
      userId: manager.userId,
      type,
      message,
    });
  }
}

module.exports = { createNotification, notifyTenantManagers };
