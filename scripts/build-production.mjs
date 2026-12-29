// Keep normal builds preview-safe. Production needs both the public origin
// and the production marker baked into the browser code before static export.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import config from '../lib/site-config.json' with { type: 'json' };

const origin = 'https://' + config.domain;
if (origin !== 'https://audiobpmcalculator.com') {
  throw new Error('Unexpected LoopBatch production domain');
}

execFileSync(process.execPath, [process.env.npm_execpath, 'run', 'build'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    NEXT_PUBLIC_BUILD_ENV: 'production',
    NEXT_PUBLIC_SITE_URL: origin,
  },
});

const home = readFileSync('dist/index.html', 'utf8');
if (!home.includes('name="robots" content="index, follow"') || !home.includes(origin)) {
  throw new Error('The static export does not match the public LoopBatch homepage');
}
