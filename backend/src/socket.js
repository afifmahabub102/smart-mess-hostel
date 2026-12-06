const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const pool = require("./db");

function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: process.env.CLIENT_URL || "http://localhost:3000" },
  });

  io.use((socket, next) => {
    try {
      socket.user = jwt.verify(
        socket.handshake.auth?.token,
        process.env.JWT_SECRET,
      );
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", async (socket) => {
    try {
      const { userId, tenantId } = socket.user;
      if (!tenantId) return socket.disconnect(true);

      // Role protibar DB theke, token-e na
      const [rows] = await pool.query(
        `SELECT m.role, t.status
         FROM memberships m JOIN tenants t ON t.id = m.tenant_id
         WHERE m.user_id = ? AND m.tenant_id = ? AND m.status = 'active'`,
        [userId, tenantId],
      );
      if (
        !rows.length ||
        rows[0].status === "blocked" ||
        rows[0].role !== "manager"
      ) {
        return socket.disconnect(true);
      }
      socket.join(`tenant:${tenantId}`);
      socket.emit("ready", { tenantId });
    } catch (err) {
      console.error("socket error:", err.message);
      socket.disconnect(true);
    }
  });

  return io;
}

module.exports = { initSocket };
