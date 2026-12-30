// Keep normal builds preview-safe. Production needs both the public origin
// and the production marker baked into the browser code before static export.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import config from '../lib/site-config.json' with { type: 'json' };

const origin = 'https://' + config.domain;
if (origin !== 'https://audiobpmcalculator.com') {
  throw new Error('Unexpected LoopBatch production domain');
}

const VERSION_ID_RE = /^ver_[a-zA-Z0-9_.-]{1,124}$/;
function resolveVersionId() {
  for (const candidate of [process.env.SHIPSITE_VERSION_ID, process.env.NEXT_PUBLIC_SHIPSITE_VERSION_ID]) {
    const trimmed = typeof candidate === 'string' ? candidate.trim() : '';
    if (VERSION_ID_RE.test(trimmed)) return trimmed;
  }
  try {
    const sha = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim().replace(/[^a-zA-Z0-9_.-]/g, '');
    if (sha) return `ver_lb_${sha}`;
  } catch {
    // Non-git build fallback.
  }
  return 'ver_lb_build';
}

const versionId = resolveVersionId();

execFileSync(process.execPath, [process.env.npm_execpath, 'run', 'build'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    NEXT_PUBLIC_BUILD_ENV: 'production',
    NEXT_PUBLIC_SITE_URL: origin,
    NEXT_PUBLIC_SHIPSITE_VERSION_ID: versionId,
  },
});

const home = readFileSync('dist/index.html', 'utf8');
if (!home.includes('name="robots" content="index, follow"') || !home.includes(origin)) {
  throw new Error('The static export does not match the public LoopBatch homepage');
}
if (!home.includes(`name="shipsite-version" content="${versionId}"`)) {
  throw new Error(`Missing expected shipsite-version meta (${versionId}) in dist/index.html`);
}
