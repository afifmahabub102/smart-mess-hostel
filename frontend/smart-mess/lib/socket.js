import { io } from "socket.io-client";
import { getToken } from "./auth";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

// /api bad diye server-er root address
export function connectSocket() {
  return io(API.replace(/\/api\/?$/, ""), { auth: { token: getToken() } });
}
