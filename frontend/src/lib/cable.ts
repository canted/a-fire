import { io } from "socket.io-client";
import { createCable } from "./createCable";
import { apiBaseUrl, client } from "./api";

export const cable = createCable({
  getAccessToken: () => client.getAccessToken(),
  createSocket: (auth) => {
    const socket = io(new URL(apiBaseUrl).origin, {
      path: "/socket.io",
      transports: ["websocket", "polling"],
      tryAllTransports: true,
      auth,
    });
    socket.on("demo_session_ended", () => { void client.setSession(null); });
    return socket;
  },
});
