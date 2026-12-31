import type { MetadataRoute } from "next";
import { siteOrigin } from "../lib/site-config";

export const dynamic = "force-static";

// /api/ is the Worker's routes, never a page: a crawler that followed a buy link
// to /api/pay/checkout opened a real payment session and a checkout_started row
// (BPM Finder, 2026-12-10).
export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  // A named bot group does not inherit '*' restrictions. Keep search bots
  // and the default policy together so none can follow checkout links.
  return {
    rules: {
      userAgent: [
        "*",
        "OAI-SearchBot",
        "ChatGPT-User",
        "PerplexityBot",
        "Perplexity-User",
        "Claude-SearchBot",
        "Claude-User",
      ],
      allow: "/",
      disallow: ["/api/", "/uploads/", "/downloads/", "/*?file=", "/*?*&file=", "/*?download=", "/*?*&download="],
    },
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
