import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TekVotes — Voting, Tickets & Awards for Ghana",
    short_name: "TekVotes",
    description:
      "Cast verified votes, buy event tickets via MoMo or card, and track audited results across Ghanaian pageants, awards, and live shows.",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F6F2",
    theme_color: "#2E269E",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
