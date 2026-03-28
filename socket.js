import { io } from "socket.io-client";

// During development: uses localhost
// After deploying: set VITE_BACKEND_URL in Vercel environment variables
const URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:3000";

export const socket = io(URL, {
  transports: ["websocket", "polling"]
});
