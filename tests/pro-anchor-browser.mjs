// Real-browser regression tests for HLO-684 P1-01 / HLO-687:
// Run after `npm run build` (or `npm run build:production`):
//   node --experimental-strip-types --test tests/pro-anchor-browser.mjs
import {test, before, after} from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {spawn} from 'node:child_process'
import {DatabaseSync} from 'node:sqlite'
import {api} from '../backend/api.mjs'
import {render as renderAccount} from '../billing/sign-in.mjs'

const ROOT = path.resolve(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const DIST_DIR = path.join(ROOT, 'dist')
const SCHEMA_SQL = fs.readFileSync(path.join(ROOT, 'migrations', '0001_schema.sql'), 'utf8')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.wav': 'audio/wav',
}

function findChromeExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH
  const msPlaywrightDirs = [
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'ms-playwright') : '',
    path.join(os.homedir(), '.cache', 'ms-playwright'),
    path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'),
  ].filter(Boolean)
  for (const base of msPlaywrightDirs) {
    if (!fs.existsSync(base)) continue
    const entries = fs.readdirSync(base).filter(d => d.startsWith('chromium-')).sort().reverse()
    for (const dir of entries) {
      for (const rel of [
        ['chrome-win', 'chrome.exe'],
        ['chrome-win64', 'chrome.exe'],
        ['chrome-linux', 'chrome'],
        ['chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'],
      ]) {
        const candidate = path.join(base, dir, ...rel)
        if (fs.existsSync(candidate)) return candidate
      }
    }
  }
  const systemCandidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ]
  for (const candidate of systemCandidates) {
    if (fs.existsSync(candidate)) return candidate
  }
  throw new Error('No Chromium/Chrome/Edge executable found. Set CHROME_PATH to run browser regressions.')
}

function createHarnessServer() {
  const db = new DatabaseSync(':memory:')
  db.exec(SCHEMA_SQL)
  const DB = {
    prepare(query) {
      const stmt = db.prepare(query)
      return {
        first: () => stmt.get(),
        bind: (...args) => ({
          first: () => stmt.get(...args),
          all: () => ({results: stmt.all(...args)}),
          run: () => ({meta: stmt.run(...args)}),
        }),
      }
    },
  }
  let checkoutPosts = 0
  let origin = ''

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', origin)
      if (url.pathname === '/api/_site/events' || url.pathname === '/_funnel') {
        const chunks = []
        for await (const chunk of req) chunks.push(chunk)
        const body = Buffer.concat(chunks)
        const headers = new Headers()
        for (const [k, v] of Object.entries(req.headers)) {
          if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v)
        }
        const webReq = new Request(url.href, {method: req.method, headers, body: body.length ? body : undefined})
        const env = {
          DB,
          SHIPSITE_ENVIRONMENT: 'preview',
          NEXT_PUBLIC_SITE_URL: origin,
          CF_VERSION_METADATA: {id: 'local-browser-test'},
        }
        const webRes = await api(webReq, env)
        const out = Buffer.from(await webRes.arrayBuffer())
        res.writeHead(webRes.status, Object.fromEntries(webRes.headers.entries()))
        res.end(out)
        return
      }
      if (url.pathname === '/api/pay/plan') {
        res.writeHead(200, {'Content-Type': 'application/json', 'Cache-Control': 'private, no-store'})
        res.end(JSON.stringify({
          account: null,
          products: ['pro'],
          grants: [],
          credits: 0,
          ready: true,
          mode: 'test',
          provider: 'waffo',
          active: false,
          plan: 'free',
        }))
        return
      }
      if (url.pathname === '/api/pay/checkout') {
        checkoutPosts++
        res.writeHead(401, {'Content-Type': 'application/json', 'Cache-Control': 'private, no-store'})
        res.end(JSON.stringify({error: 'sign_in_required'}))
        return
      }
      if (url.pathname === '/api/pay/account') {
        const sku = url.searchParams.get('sku') || ''
        const html = renderAccount({
          site: 'audiobpmcalculator.com',
          landing: '/batch/',
          prices: {pro: 499},
          client: 'local-regression-client',
          nonce: 'local-regression-nonce',
          route: 'account',
          challengeHash: 'local-regression-challenge',
          sku,
        })
        res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store'})
        res.end(html)
        return
      }

      // Serve static build output from dist/
      const decodedPath = decodeURIComponent(url.pathname)
      let filePath = path.join(DIST_DIR, decodedPath)
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html')
      } else if (!fs.existsSync(filePath) && fs.existsSync(path.join(DIST_DIR, decodedPath, 'index.html'))) {
        res.writeHead(308, {Location: url.pathname + '/' + url.search})
        res.end()
        return
      }
      if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        res.writeHead(404, {'Content-Type': 'text/plain; charset=utf-8'})
        res.end('Not found')
        return
      }
      const ext = path.extname(filePath).toLowerCase()
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        // Disable HTTP caching for HTML documents to faithfully exercise non-BFCache reload/back paths.
        'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=3600',
      })
      fs.createReadStream(filePath).pipe(res)
    } catch (err) {
      res.writeHead(500, {'Content-Type': 'text/plain; charset=utf-8'})
      res.end(String(err))
    }
  })

  return {
    async start() {
      await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
      const addr = server.address()
      origin = `http://127.0.0.1:${addr.port}`
      return origin
    },
    reset() {
      db.exec('DELETE FROM shipsite_events')
      checkoutPosts = 0
    },
    events() {
      return db.prepare('SELECT id, name, path, props, sid FROM shipsite_events ORDER BY rowid ASC').all().map(row => ({
        ...row,
        props: JSON.parse(row.props),
      }))
    },
    checkoutPosts: () => checkoutPosts,
    async close() {
      await new Promise(resolve => server.close(resolve))
      db.close()
    },
  }
}

class CdpBrowser {
  constructor(proc, ws, userDataDir) {
    this.proc = proc
    this.ws = ws
    this.userDataDir = userDataDir
    this.nextId = 1
    this.pending = new Map()
    this.listeners = new Set()
    ws.addEventListener('message', ev => {
      const msg = JSON.parse(String(ev.data))
      if (msg.id && this.pending.has(msg.id)) {
        const {resolve, reject} = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`))
        else resolve(msg.result)
      } else {
        for (const fn of this.listeners) fn(msg)
      }
    })
  }

  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++
    const payload = sessionId ? {id, method, params, sessionId} : {id, method, params}
    return new Promise((resolve, reject) => {
      this.pending.set(id, {resolve, reject})
      this.ws.send(JSON.stringify(payload))
    })
  }

  async newPage({width, height, extraHeaders = null, initScript = null}) {
    const {browserContextId} = await this.send('Target.createBrowserContext')
    const {targetId} = await this.send('Target.createTarget', {url: 'about:blank', browserContextId})
    const {sessionId} = await this.send('Target.attachToTarget', {targetId, flatten: true})
    const call = (method, params = {}) => this.send(method, params, sessionId)
    await call('Page.enable')
    await call('Runtime.enable')
    await call('Network.enable')
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: width < 768,
    })
    if (extraHeaders) await call('Network.setExtraHTTPHeaders', {headers: extraHeaders})
    if (initScript) await call('Page.addScriptToEvaluateOnNewDocument', {source: initScript})

    const waitForEvent = (method, timeoutMs = 15000) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.listeners.delete(onMsg)
        reject(new Error(`Timed out waiting for ${method}`))
      }, timeoutMs)
      const onMsg = msg => {
        if (msg.sessionId === sessionId && msg.method === method) {
          clearTimeout(timer)
          this.listeners.delete(onMsg)
          resolve(msg.params)
        }
      }
      this.listeners.add(onMsg)
    })

    const evaluate = async expression => {
      const res = await call('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true})
      if (res.exceptionDetails) {
        throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text)
      }
      return res.result?.value
    }

    const waitFor = async (predicateExpr, timeoutMs = 12000) => {
      const deadline = Date.now() + timeoutMs
      while (Date.now() < deadline) {
        try {
          const val = await evaluate(predicateExpr)
          if (val) return val
        } catch { /* transient navigation context destroyed */ }
        await new Promise(r => setTimeout(r, 40))
      }
      throw new Error(`Timed out waiting for predicate: ${predicateExpr}`)
    }

    const goto = async url => {
      const loaded = waitForEvent('Page.loadEventFired')
      await call('Page.navigate', {url})
      await loaded
    }

    const click = async selector => {
      const point = await evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)})
        if (!el) return null
        el.scrollIntoView({block: 'center', behavior: 'instant'})
        const r = el.getBoundingClientRect()
        return {x: r.left + r.width / 2, y: r.top + r.height / 2, width: r.width, height: r.height}
      })()`)
      assert.ok(point && point.width > 0 && point.height > 0, `Clickable target missing: ${selector}`)
      await call('Input.dispatchMouseEvent', {type: 'mouseMoved', x: point.x, y: point.y})
      await call('Input.dispatchMouseEvent', {type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1})
      await call('Input.dispatchMouseEvent', {type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1})
    }

    const reload = async () => {
      const loaded = waitForEvent('Page.loadEventFired')
      await call('Page.reload', {ignoreCache: false})
      await loaded
    }

    const goBack = async expectedPathname => {
      const {currentIndex, entries} = await call('Page.getNavigationHistory')
      assert.ok(currentIndex > 0, 'Cannot go back from initial history entry')
      await call('Page.navigateToHistoryEntry', {entryId: entries[currentIndex - 1].id})
      await waitFor(`document.readyState === 'complete' && location.pathname === ${JSON.stringify(expectedPathname)}`)
    }

    const close = async () => {
      try { await this.send('Target.disposeBrowserContext', {browserContextId}) } catch {}
    }

    return {call, evaluate, waitFor, goto, click, reload, goBack, close}
  }

  async close() {
    try { this.ws.close() } catch {}
    try { this.proc.kill() } catch {}
    await new Promise(r => setTimeout(r, 150))
    try { fs.rmSync(this.userDataDir, {recursive: true, force: true}) } catch {}
  }
}

async function launchBrowser() {
  const exe = findChromeExecutable()
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lb-pro-anchor-'))
  const proc = spawn(exe, [
    '--headless=new',
    '--remote-debugging-port=0',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ], {stdio: ['ignore', 'pipe', 'pipe']})

  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = ''
    const timer = setTimeout(() => reject(new Error(`Chromium startup timed out:\n${stderr}`)), 15000)
    proc.stderr.on('data', chunk => {
      stderr += chunk.toString('utf8')
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/)
      if (match) {
        clearTimeout(timer)
        resolve(match[1])
      }
    })
    proc.once('exit', code => {
      clearTimeout(timer)
      reject(new Error(`Chromium exited early (${code}):\n${stderr}`))
    })
  })

  const ws = new WebSocket(wsUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, {once: true})
    ws.addEventListener('error', err => reject(err), {once: true})
  })
  return new CdpBrowser(proc, ws, userDataDir)
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

let harness
let origin
let browser

before(async () => {
  assert.ok(fs.existsSync(path.join(DIST_DIR, 'pricing', 'index.html')), 'Run `npm run build` before browser regressions')
  assert.ok(fs.existsSync(path.join(DIST_DIR, 'batch', 'index.html')), 'Run `npm run build` before browser regressions')
  harness = createHarnessServer()
  origin = await harness.start()
  browser = await launchBrowser()
})

after(async () => {
  if (browser) await browser.close()
  if (harness) await harness.close()
})

test('HLO-684 P1-01 regression #1: reload on /batch/#pro dedupes same-entry paywall_shown and preserves new entry (375 & 1440)', async () => {
  for (const [width, height] of [[375, 812], [1440, 900]]) {
    harness.reset()
    const page = await browser.newPage({width, height})
    try {
      await page.goto(`${origin}/pricing/`)
      await page.waitFor(`!!document.querySelector('a[data-pro-action="nav"]')`)
      const pricingCheck = await page.evaluate(`({
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        ctaText: document.querySelector('a[data-pro-action="nav"]')?.textContent?.trim(),
        hasDollar12: /\\$12\\b/.test(document.body.innerText),
      })`)
      assert.equal(pricingCheck.overflow, false, `No horizontal overflow on /pricing/ at ${width}x${height}`)
      assert.match(pricingCheck.ctaText, /Review Pro/i)
      assert.match(pricingCheck.ctaText, /\$4\.99 once/i)
      assert.equal(pricingCheck.hasDollar12, false)

      await page.click('a[data-pro-action="nav"]')
      await page.waitFor(`location.pathname === '/batch/' && location.hash === '#pro' && !!document.getElementById('batch-pro-heading')`)

      // Wait briefly for initial focus + layout settle, verify heading focused once and >=50% visibility.
      await wait(150)
      const arrival = await page.evaluate(`(() => {
        const heading = document.getElementById('batch-pro-heading')
        const card = document.getElementById('pro')
        const btn = card?.querySelector('[data-pro-action="buy"]')
        const headerH = document.querySelector('header')?.getBoundingClientRect().height || 0
        const ratio = el => {
          const r = el.getBoundingClientRect()
          const h = Math.max(0, Math.min(window.innerHeight, r.bottom) - Math.max(headerH, r.top))
          const w = Math.max(0, Math.min(window.innerWidth, r.right) - Math.max(0, r.left))
          return (h * w) / (r.width * r.height)
        }
        return {
          focusedId: document.activeElement?.id || '',
          cardRatio: card ? ratio(card) : 0,
          btnRatio: btn ? ratio(btn) : 0,
          overflow: document.documentElement.scrollWidth > window.innerWidth,
        }
      })()`)
      assert.equal(arrival.focusedId, 'batch-pro-heading', `Heading should focus once on arrival (${width}x${height})`)
      assert.ok(arrival.cardRatio >= 0.5, `Card ratio ${arrival.cardRatio} must be >= 0.5 (${width}x${height})`)
      assert.ok(arrival.btnRatio >= 0.5, `Buy button ratio ${arrival.btnRatio} must be >= 0.5 (${width}x${height})`)
      assert.equal(arrival.overflow, false, `No horizontal overflow on /batch/#pro at ${width}x${height}`)

      await wait(1250)
      let evs = harness.events()
      assert.equal(evs.filter(e => e.name === 'offer_open' && e.props.source === 'pricing_pro').length, 1)
      assert.equal(evs.filter(e => e.name === 'paywall_shown' && e.props.source === 'pricing_pro').length, 1)
      assert.equal(evs.filter(e => e.name === 'checkout_started').length, 0)
      assert.equal(harness.checkoutPosts(), 0)
      assert.ok(evs.every(e => e.sid === ''))

      // Reload /batch/#pro and wait >1s: must NOT emit a second paywall_shown.
      await page.reload()
      await page.waitFor(`location.pathname === '/batch/' && location.hash === '#pro' && !!document.getElementById('batch-pro-heading')`)
      await wait(1350)
      evs = harness.events()
      assert.equal(evs.filter(e => e.name === 'offer_open' && e.props.source === 'pricing_pro').length, 1, `offer_open after reload (${width})`)
      assert.equal(evs.filter(e => e.name === 'paywall_shown' && e.props.source === 'pricing_pro').length, 1, `paywall_shown must stay 1 after reload (${width})`)
      assert.equal(evs.filter(e => e.name === 'checkout_started').length, 0)
      assert.equal(harness.checkoutPosts(), 0)

      // Fresh new entry from /pricing/ -> click Review Pro again -> /batch/#pro (>1s) MUST count as a 2nd entry.
      await page.goto(`${origin}/pricing/`)
      await page.waitFor(`!!document.querySelector('a[data-pro-action="nav"]')`)
      await page.click('a[data-pro-action="nav"]')
      await page.waitFor(`location.pathname === '/batch/' && location.hash === '#pro' && !!document.getElementById('batch-pro-heading')`)
      await wait(1350)
      evs = harness.events()
      assert.equal(evs.filter(e => e.name === 'offer_open' && e.props.source === 'pricing_pro').length, 2, `new entry offer_open (${width})`)
      assert.equal(evs.filter(e => e.name === 'paywall_shown' && e.props.source === 'pricing_pro').length, 2, `new entry paywall_shown (${width})`)
      assert.equal(evs.filter(e => e.name === 'checkout_started').length, 0)
    } finally {
      await page.close()
    }
  }
})

test('HLO-684 P1-01 regression #2: /pricing/ -> /batch/#pro -> unauthenticated account -> browser Back dedupes paywall_shown (375 & 1440)', async () => {
  for (const [width, height] of [[375, 812], [1440, 900]]) {
    harness.reset()
    const page = await browser.newPage({width, height})
    try {
      await page.goto(`${origin}/pricing/`)
      await page.waitFor(`!!document.querySelector('a[data-pro-action="nav"]')`)
      await page.click('a[data-pro-action="nav"]')
      await page.waitFor(`location.pathname === '/batch/' && location.hash === '#pro' && !!document.querySelector('[data-pro-action="buy"]')`)
      await wait(1350)

      let evs = harness.events()
      assert.equal(evs.filter(e => e.name === 'offer_open' && e.props.source === 'pricing_pro').length, 1)
      assert.equal(evs.filter(e => e.name === 'paywall_shown' && e.props.source === 'pricing_pro').length, 1)

      // Enter unauthenticated account page via real buy CTA click.
      await page.click('[data-pro-action="buy"]')
      await page.waitFor(`location.pathname === '/api/pay/account' && document.getElementById('heading')?.textContent?.includes('Sign in')`)
      await wait(350)

      evs = harness.events()
      assert.equal(evs.filter(e => e.name === 'cta_click' && e.props.source === 'pricing_pro').length, 1)
      assert.ok(evs.some(e => e.name === 'auth_required' && e.props.reason === 'sign_in_prompt'))
      assert.equal(evs.filter(e => e.name === 'checkout_started').length, 0)
      assert.equal(harness.checkoutPosts(), 0)

      // Press Browser Back to /batch/#pro and wait >1s: must NOT emit a 2nd paywall_shown.
      await page.goBack('/batch/')
      await page.waitFor(`location.pathname === '/batch/' && location.hash === '#pro' && !!document.getElementById('batch-pro-heading')`)
      await wait(1350)

      evs = harness.events()
      assert.equal(evs.filter(e => e.name === 'offer_open' && e.props.source === 'pricing_pro').length, 1, `offer_open after Back (${width})`)
      assert.equal(evs.filter(e => e.name === 'paywall_shown' && e.props.source === 'pricing_pro').length, 1, `paywall_shown must stay 1 after Back (${width})`)
      assert.equal(evs.filter(e => e.name === 'cta_click').length, 1)
      assert.equal(evs.filter(e => e.name === 'checkout_started').length, 0)
      assert.equal(harness.checkoutPosts(), 0)
      assert.ok(evs.every(e => e.sid === ''))
    } finally {
      await page.close()
    }
  }
})

test('HLO-687 browser guardrails: visible fast-click backfill + Back dedupe, free queue preservation, and DNT/GPC suppression', async () => {
  // 1. Visible fast-click (<1s) backfills 1 paywall_shown + 1 cta_click and does not duplicate on Back
  harness.reset()
  const fastPage = await browser.newPage({width: 1440, height: 900})
  try {
    await fastPage.goto(`${origin}/pricing/`)
    await fastPage.waitFor(`!!document.querySelector('a[data-pro-action="nav"]')`)
    await fastPage.click('a[data-pro-action="nav"]')
    await fastPage.waitFor(`location.pathname === '/batch/' && location.hash === '#pro' && !!document.querySelector('[data-pro-action="buy"]')`)
    await fastPage.click('[data-pro-action="buy"]')
    await fastPage.waitFor(`location.pathname === '/api/pay/account'`)
    await wait(250)
    await fastPage.goBack('/batch/')
    await fastPage.waitFor(`location.pathname === '/batch/' && !!document.getElementById('batch-pro-heading')`)
    await wait(1350)
    const evs = harness.events()
    assert.equal(evs.filter(e => e.name === 'offer_open' && e.props.source === 'pricing_pro').length, 1)
    assert.equal(evs.filter(e => e.name === 'paywall_shown' && e.props.source === 'pricing_pro').length, 1)
    assert.equal(evs.filter(e => e.name === 'cta_click' && e.props.source === 'pricing_pro').length, 1)
    assert.equal(evs.filter(e => e.name === 'checkout_started').length, 0)

    // 2. Dismiss to free queue collapses Pro, clears #pro, focuses Choose files, and free 3-loop queue works
    await fastPage.click('.bp-free-link')
    await fastPage.waitFor(`!!document.querySelector('.bp-batch-pro-collapsed') && location.hash === ''`)
    await fastPage.click('[data-shipsite-sample]')
    await fastPage.waitFor(`document.querySelectorAll('.batch-strip').length === 3`)
  } finally {
    await fastPage.close()
  }

  // 3. DNT/GPC suppresses all events completely across pricing -> batch/#pro -> reload
  harness.reset()
  const dntPage = await browser.newPage({
    width: 375,
    height: 812,
    extraHeaders: {DNT: '1', 'Sec-GPC': '1'},
    initScript: `
      Object.defineProperty(navigator, 'doNotTrack', {get: () => '1', configurable: true});
      Object.defineProperty(navigator, 'globalPrivacyControl', {get: () => true, configurable: true});
    `,
  })
  try {
    await dntPage.goto(`${origin}/pricing/`)
    await dntPage.waitFor(`!!document.querySelector('a[data-pro-action="nav"]')`)
    await dntPage.click('a[data-pro-action="nav"]')
    await dntPage.waitFor(`location.pathname === '/batch/' && location.hash === '#pro' && !!document.getElementById('batch-pro-heading')`)
    await wait(1350)
    await dntPage.reload()
    await dntPage.waitFor(`location.pathname === '/batch/' && location.hash === '#pro' && !!document.getElementById('batch-pro-heading')`)
    await wait(1350)
    assert.equal(harness.events().length, 0, 'DNT/GPC must emit zero events in SQLite')
  } finally {
    await dntPage.close()
  }
})
