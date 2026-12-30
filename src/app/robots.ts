import type { MetadataRoute } from "next";

const APP_ORIGIN = (
  process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://tekvotes.com"
).replace(/\/+$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/api/v1/public/og"],
        disallow: [
          "/admin",
          "/org",
          "/judge",
          "/gate",
          "/me",
          "/api/",
          "/auth/",
          "/invite/",
        ],
      },
    ],
    sitemap: `${APP_ORIGIN}/sitemap.xml`,
    host: APP_ORIGIN,
  };
}
