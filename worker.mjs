import { googleGateway } from './analytics/gateway.mjs';
import { payment } from './billing/payment.mjs';
import {handleShipsiteRelay} from "./lib/shipsite-relay.mjs";
import {handleShipsiteAuth} from './lib/shipsite-auth.mjs';
import {api} from "./backend/api.mjs";
import {handleAiSetFlow} from "./backend/aiSetFlow.mjs";
// CSP script-src (CSP_SCRIPT_SRC wrangler var):
//   unset / anything else -> no script-src of either kind (the default). The
//                            enforced header still carries base-uri,
//                            object-src, frame-src, frame-ancestors and
//                            form-action on every response.
//   "enforce"             -> script-src joins the enforced header, by an
//                            explicit per-site decision.
// The default used to be Content-Security-Policy-Report-Only with no report
// endpoint: it enforced nothing, reported nowhere, and every browser logged a
// console error about it on every page, which the QA tester reported as the
// site's defect (Mashup Creator run_0a7bd2d5-2e9-infra-qa, 2026-11-14).
// Enforcing by default is not safe yet: the sites' ad and analytics tags load
// scripts the allowlist cannot foresee, and a blocked script is a broken tool
// or lost revenue that nothing on the page reports.
// The enforce allowlist comes from dist/__shipsite/csp.json (written by the
// postbuild generate-csp-manifest.mjs): per-route sha256 hashes for inline
// scripts plus the sanctioned external script hosts, with 'wasm-unsafe-eval'
// and blob: for the in-browser tools (WebAssembly decoders, blob-URL workers
// and audio worklets). A missing manifest or an unmapped route fails open: no
// script-src is sent for that response, with a console note so the gap is
// observable.
const cspManifestCache = new WeakMap();

// The site's analytics report through its own Content-Security-Policy. A
// feature that reaches another host (sign-in, payments, a model download)
// adds that host to the header's connect-src or script-src; the measurement
// hosts stay beside it, whatever else the header names. Pitch Changer
// (2026-12-10): the build that turned sign-in on wrote `connect-src 'self'`
// plus Google's sign-in hosts, and every GA4 and Plausible hit was refused
// while the page still carried both tags. withMeasurementHosts runs on the
// final header, so the header can grow anywhere above it. A directive the
// header leaves out allows everything already; with default-src only, the
// directive is spelled out from it. Must stay a superset of what
// shared/measurement-csp.ts reads on the live page.
const MEASUREMENT_SCRIPT_HOSTS = [
  "https://www.googletagmanager.com", "https://*.googletagmanager.com",
  "https://www.google-analytics.com", "https://*.google-analytics.com",
  "https://www.clarity.ms", "https://*.clarity.ms",
  "https://static.cloudflareinsights.com",
  "https://plausible.io",
];
const MEASUREMENT_CONNECT_HOSTS = [
  ...MEASUREMENT_SCRIPT_HOSTS,
  "https://*.analytics.google.com", "https://www.google.com",
  "https://cloudflareinsights.com",
];

/** `policy` with the measurement hosts (plus `extraHosts`: the site's own Plausible and ad hosts from csp.json) in its connect-src and script-src. */
export function withMeasurementHosts(policy, extraHosts = []) {
  const parts = String(policy ?? "").split(";").map((part) => part.trim()).filter(Boolean);
  const named = (name) => parts.findIndex((part) => part.split(/\s+/)[0].toLowerCase() === name);
  const fallback = named("default-src");
  for (const [directive, hosts] of [["connect-src", MEASUREMENT_CONNECT_HOSTS], ["script-src", MEASUREMENT_SCRIPT_HOSTS]]) {
    let at = named(directive);
    if (at < 0) {
      if (fallback < 0) continue;
      parts.push(`${directive} ${parts[fallback].split(/\s+/).slice(1).join(" ")}`.trim());
      at = parts.length - 1;
    }
    const [name, ...sources] = parts[at].split(/\s+/);
    const kept = sources.filter((source) => source.toLowerCase() !== "'none'");
    const have = new Set(kept.map((source) => source.toLowerCase()));
    const added = [...hosts, ...extraHosts.filter((host) => /^https:\/\/[a-z0-9*.-]+$/i.test(String(host)))].filter((host) => !have.has(host.toLowerCase()) && have.add(host.toLowerCase()));
    if (!added.length && kept.length === sources.length) continue;
    parts[at] = [name, ...(kept.length || added.length ? [...kept, ...added] : ["'none'"])].join(" ");
  }
  return parts.join("; ");
}

function loadCspManifest(env, requestUrl) {
  let cached = cspManifestCache.get(env.ASSETS);
  if (!cached) {
    cached = env.ASSETS.fetch(new URL("/__shipsite/csp.json", requestUrl))
      .then(async (response) => {
        if (!response.ok) throw new Error(`status_${response.status}`);
        const manifest = await response.json();
        if (!manifest || typeof manifest !== "object" || typeof manifest.routes !== "object" || manifest.routes === null) {
          throw new Error("malformed_manifest");
        }
        return manifest;
      })
      .catch((error) => {
        console.warn(`csp-manifest-unavailable: withholding script-src (fail-open): ${error?.message ?? error}`);
        return null;
      });
    cspManifestCache.set(env.ASSETS, cached);
  }
  return cached;
}

// Request pathname -> manifest route key. Must stay behavior-identical to
// routeKeyForDistPath in scripts/generate-csp-manifest.mjs.
export function cspRouteKey(pathname) {
  let path = pathname;
  if (path.endsWith("/index.html")) path = path.slice(0, -"/index.html".length);
  else if (path.endsWith(".html")) path = path.slice(0, -".html".length);
  while (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return path === "" ? "/" : path;
}

// huggingface.co answers a model download whose Referer is a *.workers.dev
// page with a 404 and no CORS header, while the same request with no Referer,
// or with a custom-domain or pages.dev Referer, gets its CDN redirect and
// Access-Control-Allow-Origin (measured 2026-11-17). Under
// strict-origin-when-cross-origin every preview's on-device model failed to
// load and the tool fell back silently (Mashup Creator HTDemucs). A page on
// workers.dev (previews, dev Workers, a site with no domain yet) therefore
// sends no Referer off its own origin; a site on its own domain keeps the
// default policy, so ad networks, partners' referral reports and API keys
// restricted by referrer still see where the visitor came from. Must stay
// behavior-identical to referrerPolicyFor in worker.backend.mjs.
export function referrerPolicyFor(requestUrl) {
  let host = "";
  try { host = new URL(requestUrl).hostname.toLowerCase(); } catch { /* unparsable: strictest */ return "same-origin"; }
  return host === "workers.dev" || host.endsWith(".workers.dev") ? "same-origin" : "strict-origin-when-cross-origin";
}

// Search hygiene the asset layer leaves out (claude-seo audit of Beat Maker,
// 2026-11-18). Must stay behavior-identical to the same functions in
// worker.backend.mjs.
// - A visitor or crawler on plain http is sent to https once, permanently.
//   HSTS only works after a first https visit, and http answered 200, so
//   every page also existed at a second, insecure URL. Local hosts
//   (wrangler dev, the local stack) keep http.
export function httpsRedirectFor(requestUrl) {
  let url;
  try { url = new URL(requestUrl); } catch { return null; }
  if (url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || /^[\d.]+$/.test(host) || host.startsWith("[")) return null;
  url.protocol = "https:";
  return url.toString();
}

// - A page or crawler request is moved with 301. Any other method (a
//   webhook or form POST sent to http) gets 308, because a 301 lets the
//   client resend it as a GET without its body.
export function httpsRedirectStatus(method) {
  return method === "GET" || method === "HEAD" ? 301 : 308;
}

// - The asset layer's trailing-slash redirect (/pricing -> /pricing/) is a
//   307, which says "temporary"; the slash URL is the canonical one for
//   good, so the redirect says so (308 keeps the method like 307 does).
export function permanentRedirectStatus(status) {
  return status === 307 ? 308 : status;
}

// - Next's hashed build output (/_next/static/), and the platform files
//   emit-static-assets.mjs names by their hash (/__shipsite/static/), never
//   change under their name, yet they were served max-age=0, so every page
//   view re-checked every script and stylesheet. Hashed files are cached for
//   a year, on a 304 too, since a revalidation answer replaces the cached
//   headers.
export function cacheControlFor(pathname, status) {
  return (status === 200 || status === 304) && (pathname.startsWith("/_next/static/") || pathname.startsWith("/__shipsite/static/")) ? "public, max-age=31536000, immutable" : null;
}

export function publicHostRedirect(request, env) {
  if (env.SHIPSITE_ENVIRONMENT !== "production" || !["GET", "HEAD"].includes(request.method)) return null;
  const url = new URL(request.url);
  let site;
  try { site = new URL(env.NEXT_PUBLIC_SITE_URL); } catch { return null; }
  if (site.protocol !== "https:" || site.port || site.pathname !== "/" || url.port || !["https:", "http:"].includes(url.protocol) ||
      !site.hostname.includes(".") || /(?:^|\.)(?:workers\.dev|pages\.dev|localhost)$/.test(site.hostname)) return null;
  const twin = site.hostname.startsWith("www.") ? site.hostname.slice(4) : "www." + site.hostname;
  if (url.hostname !== twin || !/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]*$|^\/(?:robots\.txt|sitemap\.xml)$/i.test(url.pathname) ||
      /\/(?:api|auth|oauth|callback|login|logout|sign-?in|sign-?up|account|billing|checkout|pay|payment|webhook|admin)(?:\/|$)/i.test(url.pathname) ||
      /(?:^|[?&])(?:code|token|state|session_id)=/i.test(url.search)) return null;
  url.protocol = "https:";
  url.hostname = site.hostname;
  return url.href;
}

// Only the registered spelling of a translated home is public. Cloudflare
// otherwise redirects /es, /es/index.html, etc. to /es/. Preserve its normal
// English redirects and the static Next payloads under each locale.
async function pageAsset(request, env, ctx) {
  const asset = await env.ASSETS.fetch(request);
  const location = asset.headers.get("Location");
  if (location && asset.status >= 300 && asset.status < 400 && /^\/(es|de|fr|ja|pt)\/$/.test(new URL(location, request.url).pathname)) {
    const missing = await env.ASSETS.fetch(new URL("/404/", request.url));
    return new Response(request.method === "HEAD" ? null : missing.body, { status: 404, headers: missing.headers });
  }
  return retainedStyle(request, asset, env, ctx);
}

// Keep only public content-addressed styles at the edge. Never substitute a
// different version for a replay, or cache the HTML of a missing asset.
async function retainedStyle(request, response, env, ctx) {
  const url = new URL(request.url);
  if (env.SHIPSITE_ENVIRONMENT !== "production" || request.method !== "GET" || url.search ||
      request.headers.has("Authorization") || request.headers.has("Range") ||
      !/^\/(?:_next\/static\/(?:chunks|css)|__shipsite\/static)\/(?:recipe\.)?[a-z0-9_-]{8,}\.css$/i.test(url.pathname)) return response;
  try {
    const cache = globalThis.caches?.default;
    if (!cache) return response;
    if (response.status === 404) {
      const old = await cache.match(url.href);
      if (old?.status === 200 && old.headers.get("X-Shipsite-Style") === "1" && /^text\/css\b/i.test(old.headers.get("Content-Type"))) return old;
    }
    if (ctx?.waitUntil && response.status === 200 && /^text\/css\b/i.test(response.headers.get("Content-Type")) &&
        !response.headers.has("Set-Cookie") && !/private|no-store/i.test(response.headers.get("Cache-Control"))) {
      const copy = new Response(response.clone().body, { headers: {
        "Content-Type": "text/css; charset=utf-8", "Cache-Control": "public, max-age=2592000, immutable", "X-Shipsite-Style": "1",
      } });
      ctx.waitUntil(cache.put(url.href, copy).catch(() => {}));
    }
  } catch { /* Cache availability never blocks asset delivery. */ }
  return response;
}

export default {
  async fetch(request, env, ctx) {
    const response = await serve(request, env, ctx);
    const preview = env.SHIPSITE_ENVIRONMENT !== 'production' || new URL(request.url).hostname !== new URL(env.NEXT_PUBLIC_SITE_URL || 'https://localhost').hostname;

    const headers = new Headers(response.headers);
    if (preview) headers.set('X-Robots-Tag', 'noindex, nofollow');
    const html = /^text\/html\b/i.test(headers.get('Content-Type') || '');
    if (html) headers.set('Content-Type', 'text/html; charset=utf-8');
    if (preview && html && response.body) {
      headers.delete('Content-Length');
      headers.delete('ETag');
      const body = (await response.text()).replace(/<meta\b[^>]*\bname=["']robots["'][^>]*>/gi, '')
        .replace(/<head>/i, '<head><meta name="robots" content="noindex, nofollow">');
      return new Response(body, {status:response.status, headers});
    }
    return new Response(response.body, {status:response.status, headers});
  }
};

const widgetPath = '/embed/bpm-delay/';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CREATE_EMAIL_LEADS_SQL = 'CREATE TABLE IF NOT EXISTS email_leads (id TEXT PRIMARY KEY, email TEXT NOT NULL, source_path TEXT, summary_json TEXT, marketing_opt_in INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)';

function writeFunnelPoint(env, point) {
  try {
    env?.SITE_FUNNEL?.writeDataPoint?.(point);
  } catch { /* Analytics Engine must never block requests or fail in dev/tests. */ }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function emailJson(body, status = 200, extraHeaders = {}) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function buildLoopBatchEmail(sourcePath, summary) {
  const lines = [
    'Your LoopBatch BPM & Key Batch Checklist',
    '',
    '1. Confirm half-time vs double-time against your DAW bar grid before renaming.',
    '2. Keep filenames collision-safe ({name}_{bpm}BPM) so repeated stems never overwrite each other.',
    '3. For full 50-loop packs with Key, Camelot codes, and mapping.csv, open https://audiobpmcalculator.com/batch/',
  ];
  const tracks = Array.isArray(summary?.tracks) ? summary.tracks.slice(0, 50) : [];
  if (tracks.length > 0) {
    lines.push('', `Session summary (${tracks.length} loop${tracks.length === 1 ? '' : 's'} from ${sourcePath}):`);
    for (const item of tracks) {
      const orig = typeof item?.original === 'string' ? item.original.slice(0, 120) : '';
      const out = typeof item?.filename === 'string' ? item.filename.slice(0, 120) : '';
      const bpm = Number.isFinite(Number(item?.bpm)) ? `${Number(item.bpm)} BPM` : '';
      if (orig || out) lines.push(`- ${orig}${out ? ` -> ${out}` : ''}${bpm ? ` (${bpm})` : ''}`);
    }
  } else if (typeof summary?.note === 'string' && summary.note.trim()) {
    lines.push('', `Summary note: ${summary.note.trim().slice(0, 400)}`);
  }
  lines.push('', 'Audio stays locally in your browser — LoopBatch never uploads your audio files.');
  const text = lines.join('\n');
  const html = `<div style="font-family:system-ui,-apple-system,sans-serif;line-height:1.55;color:#111827;max-width:600px">${lines.map((line) => line ? `<p style="margin:0 0 10px">${escapeHtml(line)}</p>` : '').join('')}</div>`;
  return { subject: 'Your LoopBatch BPM & Key Batch Checklist', text, html };
}

export async function handleEmailReport(request, env, sendFetch = fetch) {
  const incoming = new URL(request.url);
  const envName = String(env?.SHIPSITE_ENVIRONMENT || 'production');
  if (request.method !== 'POST') {
    return emailJson({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
  }
  const reqOrigin = request.headers.get('origin');
  if (reqOrigin && reqOrigin !== incoming.origin) {
    return emailJson({ error: 'invalid_origin' }, 403);
  }
  const raw = await request.text();
  if (raw.length > 16384) {
    return emailJson({ error: 'payload_too_large' }, 413);
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return emailJson({ error: 'invalid_input' }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return emailJson({ error: 'invalid_input' }, 400);
  }
  const sourcePathRaw = typeof body.sourcePath === 'string' ? body.sourcePath.trim()
    : typeof body.source_path === 'string' ? body.source_path.trim() : '/';
  const sourcePath = sourcePathRaw.startsWith('/') ? sourcePathRaw.slice(0, 120) : '/';
  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    writeFunnelPoint(env, { blobs: ['email_report', 'honeypot', sourcePath, envName], doubles: [0, 1], indexes: ['email_report'] });
    return emailJson({ ok: true, emailed: false }, 200);
  }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    writeFunnelPoint(env, { blobs: ['email_report', 'invalid_email', sourcePath, envName], doubles: [0, 1], indexes: ['email_report'] });
    return emailJson({ error: 'invalid_email' }, 400);
  }
  const marketingOptIn = body.marketingOptIn === true || body.marketing_opt_in === true ? 1 : 0;
  let summaryJson = null;
  if (body.summary !== undefined && body.summary !== null) {
    try {
      const encoded = typeof body.summary === 'string' ? body.summary : JSON.stringify(body.summary);
      summaryJson = encoded.slice(0, 4000);
    } catch {
      summaryJson = null;
    }
  }
  if (!env?.DB?.prepare) {
    writeFunnelPoint(env, { blobs: ['email_report', 'no_db', sourcePath, envName], doubles: [marketingOptIn, 1], indexes: ['email_report'] });
    return emailJson({ error: 'storage_unavailable' }, 503);
  }
  const id = 'lead_' + crypto.randomUUID().replaceAll('-', '').slice(0, 16);
  const createdAt = new Date().toISOString();
  try {
    const createStmt = env.DB.prepare(CREATE_EMAIL_LEADS_SQL);
    if (typeof createStmt.run === 'function') await createStmt.run();
    else await createStmt.bind().run();
    await env.DB.prepare(
      'INSERT INTO email_leads (id, email, source_path, summary_json, marketing_opt_in, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(id, email, sourcePath, summaryJson, marketingOptIn, createdAt).run();
  } catch {
    writeFunnelPoint(env, { blobs: ['email_report', 'db_error', sourcePath, envName], doubles: [marketingOptIn, 1], indexes: ['email_report'] });
    return emailJson({ error: 'storage_unavailable' }, 503);
  }

  let emailed = false;
  const content = buildLoopBatchEmail(sourcePath, typeof body.summary === 'object' ? body.summary : null);
  const from = typeof env?.EMAIL_FROM === 'string' && env.EMAIL_FROM.trim()
    ? env.EMAIL_FROM.trim()
    : 'LoopBatch <reports@audiobpmcalculator.com>';
  if (typeof env?.RESEND_API_KEY === 'string' && env.RESEND_API_KEY.trim()) {
    try {
      const res = await sendFetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: [email], subject: content.subject, text: content.text, html: content.html }),
        signal: AbortSignal.timeout(8000),
      });
      emailed = res.ok;
    } catch { /* Lead is already safely stored in D1. */ }
  } else if (typeof env?.EMAIL?.send === 'function') {
    try {
      await env.EMAIL.send({ from, to: email, subject: content.subject, text: content.text, html: content.html });
      emailed = true;
    } catch { /* Lead is already safely stored in D1. */ }
  }

  writeFunnelPoint(env, {
    blobs: ['email_report', emailed ? 'emailed' : 'stored', sourcePath, envName],
    doubles: [marketingOptIn, 1],
    indexes: ['email_report'],
  });
  return emailJson({ ok: true, id, stored: true, emailed }, 200);
}

// Only this static document may be framed by other sites. Fetch an anonymous
// asset (no query, credentials, Range or referrer), never the site shell/API.
async function serveWidget(request, env) {
  // Only the unframeable, top-level installer gets a real origin for a
  // user-initiated clipboard write. Unknown destinations stay sandboxed.
  const installer = request.headers.get('Sec-Fetch-Dest') === 'document';
  const headers = new Headers({
    'Vary': 'Sec-Fetch-Dest',
    'X-Robots-Tag': 'noindex, nofollow',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
    'Permissions-Policy': `camera=(), microphone=(), geolocation=(), payment=(), clipboard-read=(), clipboard-write=(${installer ? 'self' : ''})`,
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'Cache-Control': 'no-store',
  });
  if (!['GET', 'HEAD'].includes(request.method)) {
    headers.set('Allow', 'GET, HEAD');
    return new Response(null, { status: 405, headers });
  }
  const [asset, manifest] = await Promise.all([
    env.ASSETS.fetch(new URL(widgetPath, request.url)), loadCspManifest(env, request.url),
  ]);
  const key = cspRouteKey(widgetPath);
  const scripts = manifest?.routes?.[key];
  const styles = manifest?.styles?.[key];
  if (asset.status !== 200 || !/^text\/html\b/i.test(asset.headers.get('Content-Type')) ||
      scripts?.length !== 1 || styles?.length !== 1) {
    return new Response(null, { status: asset.status === 404 ? 404 : 503, headers });
  }
  headers.set('Content-Type', 'text/html; charset=utf-8');
  if (!installer) headers.set('Cache-Control', 'public, max-age=300');
  headers.set('Content-Security-Policy', [
    "default-src 'none'", "base-uri 'none'", "form-action 'none'", "connect-src 'none'", 'img-src data:',
    `script-src '${scripts[0]}'`, `style-src '${styles[0]}'`,
    installer ? "frame-ancestors 'none'" : 'frame-ancestors *; sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox',
  ].join('; '));
  return new Response(request.method === 'HEAD' ? null : asset.body, { headers });
}

async function serve(request, env, ctx) {
    const incoming = new URL(request.url);
    if (env.SHIPSITE_ENVIRONMENT === "production" && incoming.hostname.endsWith(".workers.dev") && env.NEXT_PUBLIC_SITE_URL) {
      const target = new URL(env.NEXT_PUBLIC_SITE_URL);
      if (target.hostname !== incoming.hostname) {
        return Response.redirect(target.origin + incoming.pathname + incoming.search, 301);
      }
    }
    const canonical = publicHostRedirect(request, env);
    if (canonical) return Response.redirect(canonical, 301);
    const secureUrl = httpsRedirectFor(request.url);
    if (secureUrl) return new Response(null, { status: httpsRedirectStatus(request.method), headers: { Location: secureUrl, "Cache-Control": "public, max-age=3600" } });

    if (incoming.pathname === '/_funnel') return api(request, env);
    if (incoming.pathname === '/api/email-report') return handleEmailReport(request, env);
    if (incoming.pathname === widgetPath) return serveWidget(request, env);
    if (incoming.pathname.startsWith('/metrics/') && env.SHIPSITE_ENVIRONMENT === 'production') {
      return googleGateway(request);
    }
    if (request.method === 'GET' && (incoming.pathname === '/batch/' || incoming.pathname === '/batch')) {
      writeFunnelPoint(env, {
        blobs: ['page_hit', '/batch/', String(env?.SHIPSITE_ENVIRONMENT || 'production')],
        doubles: [1],
        indexes: ['batch'],
      });
    }
    const response = incoming.pathname.startsWith("/api/pay/") ? await payment(request, env) : new URL(request.url).pathname.startsWith("/api/") ? await handleShipsiteAuth(request, env) ?? await handleShipsiteRelay(request, env) ?? (incoming.pathname === "/api/ai-set-flow" ? await handleAiSetFlow(request, env) : await api(request,env).catch(()=>Response.json({error:"storage_unavailable"},{status:503}))) : await pageAsset(request, env, ctx);
    if (incoming.pathname.startsWith("/api/pay/") && response.headers.has("Content-Security-Policy")) return response;
    const headers = new Headers(response.headers);
    const cacheControl = cacheControlFor(new URL(request.url).pathname, response.status);
    if (cacheControl) headers.set("Cache-Control", cacheControl);
    // The assets layer answers a miss (404) with no Content-Type header at
    // all. Paired with the nosniff header this worker always sets, firefox
    // reports any such script/style miss as `blocked due to MIME type ("")
    // mismatch` — which reads like a serving bug and buried a propagation
    // 404 behind a MIME mystery (run_2873ca24-9c0-infra, 2026-08-12). A body
    // without a declared type is served as plain text, so the block message
    // names an honest type and the 404 stays diagnosable as a 404.
    // Production ASSETS serves the UTF-8 guide as bare text/plain.
    const isGuide = incoming.pathname === "/llms.txt" && response.status === 200 &&
      (request.method === "GET" || request.method === "HEAD");
    if (isGuide || !headers.has("Content-Type")) headers.set("Content-Type", "text/plain; charset=utf-8");
    const preview = env.SHIPSITE_ENVIRONMENT === "preview";
    headers.set("Content-Security-Policy", `base-uri 'self'; object-src 'none'; frame-src 'self' https://www.youtube-nocookie.com; frame-ancestors ${preview ? "https://shipsite.ai https://www.shipsite.ai" : "'none'"}; form-action 'self' https://accounts.google.com https://connect.stripe.com`);
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
    headers.set("X-Content-Type-Options", "nosniff");
    if (!preview) headers.set("X-Frame-Options", "DENY");
    else headers.delete("X-Frame-Options");
    headers.set("Referrer-Policy", referrerPolicyFor(request.url));
    headers.set("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
    if (env.CF_VERSION_METADATA?.id) headers.set("X-Shipsite-Worker-Version", env.CF_VERSION_METADATA.id);
    const enforceScriptSrc = String(env.CSP_SCRIPT_SRC ?? "").toLowerCase() === "enforce";
    if (enforceScriptSrc && (headers.get("Content-Type") ?? "").toLowerCase().includes("text/html")) {
      const manifest = await loadCspManifest(env, request.url);
      // Unknown paths serve the exported 404 page, so its hashes are the
      // right ones for every 404 response regardless of the requested path.
      const routeKey = response.status === 404 ? "/404" : cspRouteKey(new URL(request.url).pathname);
      const hashes = manifest?.routes?.[routeKey];
      if (Array.isArray(hashes)) {
        const hosts = Array.isArray(manifest.hosts) ? manifest.hosts : [];
        const scriptSrc = ["script-src 'self' 'wasm-unsafe-eval' blob:", ...hosts, ...hashes.map((hash) => `'${hash}'`)].join(" ");
        headers.set("Content-Security-Policy", `${headers.get("Content-Security-Policy")}; ${scriptSrc}; worker-src 'self' blob:`);
      } else if (manifest) {
        console.warn(`csp-route-unmapped:${routeKey} — withholding script-src (fail-open)`);
      }
    }
    const policy = headers.get("Content-Security-Policy") ?? "";
    if (/(^|;)\s*(connect-src|script-src|default-src)\s/i.test(policy) && (headers.get("Content-Type") ?? "").toLowerCase().includes("text/html")) {
      const manifest = await loadCspManifest(env, request.url);
      headers.set("Content-Security-Policy", withMeasurementHosts(policy, Array.isArray(manifest?.hosts) ? manifest.hosts : []));
    }
    const status = permanentRedirectStatus(response.status);
    return new Response(response.body, { status, statusText: status === response.status ? response.statusText : "Permanent Redirect", headers });
}
