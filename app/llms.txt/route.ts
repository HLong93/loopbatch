import { absoluteSiteUrl, siteConfig } from "../../lib/site-config";
import { loadPageContent } from "../../lib/content-loader";

export const dynamic = "force-static";

// llms.txt (https://llmstxt.org): a compact markdown map AI answer engines
// read before deciding what to cite. Same source of truth and same route
// filter as sitemap.ts — the route contract plus the frozen copy — so what an
// answer engine reads is exactly what the site already says about itself, on
// the same origin the sitemap advertises. Deliberately primary-language only:
// locale pages are translations of these same pages, and hreflang (not this
// map) is how engines pick the language variant.
function inline(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export async function GET(): Promise<Response> {
  const routes = siteConfig.routes.filter((route) => route.index !== false);
  const pages = await Promise.all(routes.map(async (route) => {
    const content = await loadPageContent(route.contentKey, route);
    const title = inline(content.title || route.title || content.h1);
    // Mirrors the meta-description precedence in PageRenderer, so the answer
    // engine sees the same one-liner a search snippet would.
    const description = inline(content.description || route.description || content.heroText || content.h1).slice(0, 300);
    return `- [${title}](${absoluteSiteUrl(route.path)})${description ? `: ${description}` : ""}`;
  }));
  const zh = (siteConfig.language || "").toLowerCase().startsWith("zh");
  const body = [
    `# ${inline(siteConfig.brandName)}`,
    "",
    "> LoopBatch is a browser-based BPM calculator for WAV, MP3 and M4A loops. Audio analysis runs on the device. Confirm estimated tempo and musical key by ear.",
    "",
    "## Tools and limits",
    "",
    "- The free Sample Pack Validator checks up to 500 filenames, not recordings. It previews names and downloads a CSV report without reading audio or changing originals.",
    "- To measure tempo, select the audio separately in Batch Rename. Free export covers up to 3 loops with BPM-only names.",
    "- LoopBatch Pro costs US$4.99 once, not a subscription. It supports up to 50 loops per batch, optional key or Camelot tags, a renamed ZIP and a CSV manifest.",
    "",
    zh ? "## 页面" : "## Pages",
    "",
    ...pages,
    "",
    zh ? "## 可选" : "## Optional",
    "",
    `- [${zh ? "全部页面正文" : "Full text of every page"}](${absoluteSiteUrl("/llms-full.txt")})`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
