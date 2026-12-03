import { initBotId } from "botid/client/core";

initBotId({
  protect: [
    { path: "/api/auth/login", method: "POST" },
    { path: "/api/auth/send-link", method: "POST" },
    { path: "/api/v1/public/org-applications", method: "POST" },
    { path: "/api/v1/public/contact", method: "POST" },
    { path: "/api/v1/public/history", method: "POST" },
    { path: "/api/v1/gate/session", method: "POST" },
    { path: "/api/v1/voting/orders", method: "POST" },
    { path: "/api/v1/tickets/orders", method: "POST" },
  ],
});
