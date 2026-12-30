import { execFileSync } from "node:child_process";
import type { NextConfig } from "next";

const VERSION_ID_RE = /^ver_[a-zA-Z0-9_.-]{1,124}$/;

export function resolveShipsiteVersionId(env: NodeJS.ProcessEnv = process.env): string {
  for (const candidate of [env.SHIPSITE_VERSION_ID, env.NEXT_PUBLIC_SHIPSITE_VERSION_ID]) {
    const trimmed = typeof candidate === "string" ? candidate.trim() : "";
    if (VERSION_ID_RE.test(trimmed)) return trimmed;
  }
  try {
    const sha = execFileSync("git", ["rev-parse", "--short=7", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .trim()
      .replace(/[^a-zA-Z0-9_.-]/g, "");
    if (sha) return `ver_lb_${sha}`;
  } catch {
    // Non-git build context falls back to a valid static version tag.
  }
  return "ver_lb_build";
}

const nextConfig: NextConfig = {
  output: "export",
  distDir: "dist",
  // Route contracts and canonical URLs are normalized to a trailing slash by
  // the engine, so the exported file layout has to match them exactly.
  trailingSlash: true,
  env: {
    NEXT_PUBLIC_SHIPSITE_VERSION_ID: resolveShipsiteVersionId(),
  },
  turbopack: {
    root: process.cwd(),
    resolveAlias: { '@eshaz/web-worker': '@eshaz/web-worker/cjs/browser.js' },
  },
  experimental: {
    cpus: 2,
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
