import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "TekVotes — Voting, Tickets & Awards for Ghana",
    short_name: "TekVotes",
    description:
      "Cast verified votes, buy event tickets via MoMo or card, and track audited results across Ghanaian pageants, awards, and live shows.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#F7F6F2",
    theme_color: "#2E269E",
    categories: ["entertainment", "events", "social"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Vote in Competitions",
        short_name: "Vote",
        url: "/competitions",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Buy Event Tickets",
        short_name: "Tickets",
        url: "/tickets",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Verify Receipt or Pass",
        short_name: "Verify",
        url: "/verify",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "My Passes & Orders",
        short_name: "My Passes",
        url: "/me",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
