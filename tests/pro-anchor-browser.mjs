// Real-browser regression tests for HLO-684 P1-01 / HLO-687 / HLO-706 P1-02:
// Run after `npm run build` (or `npm run build:production`):
//   node --experimental-strip-types --test tests/pro-anchor-browser.mjs
// Optional: set PRO_ANCHOR_EVIDENCE_DIR=<dir> to save screenshots and replay JSON.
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
  let planDelayMs = 0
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
        if (planDelayMs > 0) await new Promise(r => setTimeout(r, planDelayMs))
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
      planDelayMs = 0
    },
    setPlanDelayMs(ms) {
      planDelayMs = ms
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
    await call('DOM.enable')
    await call('Runtime.enable')
    await call('Network.enable')
    const mobile = width < 768
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile,
    })
    if (mobile) {
      await call('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 1})
    }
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

    const measureVisibleTarget = async selector => {
      const point = await evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)})
        if (!el) return null
        const headerH = document.querySelector('header')?.getBoundingClientRect().height || 0
        const r = el.getBoundingClientRect()
        return {
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
          top: r.top,
          bottom: r.bottom,
          left: r.left,
          right: r.right,
          width: r.width,
          height: r.height,
          headerH,
          innerWidth: window.innerWidth,
          innerHeight: window.innerHeight,
        }
      })()`)
      assert.ok(point && point.width > 0 && point.height > 0, `Visible target missing: ${selector}`)
      assert.ok(
        point.top >= point.headerH - 1 && point.bottom <= point.innerHeight + 1 &&
        point.left >= 0 && point.right <= point.innerWidth + 1,
        `Target ${selector} must already be visible without helper scroll: ${JSON.stringify(point)}`,
      )
      return point
    }

    const clickVisible = async selector => {
      const point = await measureVisibleTarget(selector)
      await call('Input.dispatchMouseEvent', {type: 'mouseMoved', x: point.x, y: point.y})
      await call('Input.dispatchMouseEvent', {type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1})
      await call('Input.dispatchMouseEvent', {type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1})
    }

    const tapVisible = async selector => {
      const point = await measureVisibleTarget(selector)
      const pt = {x: Math.round(point.x), y: Math.round(point.y), id: 1}
      await call('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [pt]})
      await call('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []})
    }

    const activateEnterVisible = async selector => {
      await measureVisibleTarget(selector)
      const focused = await evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)})
        if (!el) return false
        el.focus({preventScroll: true})
        return document.activeElement === el
      })()`)
      assert.equal(focused, true, `Failed to focus ${selector} without scroll before pressing Enter`)
      await call('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: 'Enter',
        code: 'Enter',
        text: '\r',
        unmodifiedText: '\r',
        windowsVirtualKeyCode: 13,
        nativeVirtualKeyCode: 13,
      })
      await call('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: 'Enter',
        code: 'Enter',
        windowsVirtualKeyCode: 13,
        nativeVirtualKeyCode: 13,
      })
    }

    const pressTab = async () => {
      await call('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: 'Tab',
        code: 'Tab',
        windowsVirtualKeyCode: 9,
        nativeVirtualKeyCode: 9,
      })
      await call('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: 'Tab',
        code: 'Tab',
        windowsVirtualKeyCode: 9,
        nativeVirtualKeyCode: 9,
      })
    }

    const setFiles = async (selector, files) => {
      const {root} = await call('DOM.getDocument', {depth: -1})
      const {nodeId} = await call('DOM.querySelector', {nodeId: root.nodeId, selector})
      assert.ok(nodeId > 0, `File input not found: ${selector}`)
      await call('DOM.setFileInputFiles', {nodeId, files})
    }

    const screenshot = async filename => {
      if (!EVIDENCE_DIR) return null
      fs.mkdirSync(EVIDENCE_DIR, {recursive: true})
      const {data} = await call('Page.captureScreenshot', {format: 'png'})
      const outPath = path.join(EVIDENCE_DIR, filename)
      fs.writeFileSync(outPath, Buffer.from(data, 'base64'))
      return outPath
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

    return {
      call, evaluate, waitFor, goto, click, clickVisible, tapVisible, activateEnterVisible,
      pressTab, setFiles, screenshot, reload, goBack, close,
    }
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
const EVIDENCE_DIR = process.env.PRO_ANCHOR_EVIDENCE_DIR || ''
const replayLog = []

function writeValidLoopWav(filePath, bpm) {
  let seed = bpm | 0
  const nextRand = () => {
    let x = seed = (seed + 0x6D2B79F5) | 0
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
  const rate = 22050
  const beat = Math.round(rate * 60 / bpm)
  const sampleCount = beat * 8
  const bytes = new ArrayBuffer(44 + 2 * sampleCount)
  const wav = new DataView(bytes)
  wav.setUint32(0, 0x52494646)
  wav.setUint32(4, bytes.byteLength - 8, true)
  wav.setUint32(8, 0x57415645)
  wav.setUint32(12, 0x666d7420)
  wav.setUint32(16, 16, true)
  wav.setUint16(20, 1, true)
  wav.setUint16(22, 1, true)
  wav.setUint32(24, rate, true)
  wav.setUint32(28, 2 * rate, true)
  wav.setUint16(32, 2, true)
  wav.setUint16(34, 16, true)
  wav.setUint32(36, 0x64617461)
  wav.setUint32(40, 2 * sampleCount, true)
  for (let i = 0; i < sampleCount; i++) {
    const t = (i % beat) / rate
    const hat = ((2 * i) % beat) / (2 * rate)
    const noise = nextRand() * 2 - 1
    const kick = Math.sin(340 * t + 15 * (1 - Math.exp(-60 * t))) * Math.exp(-18 * t)
    const snare = (Math.floor(i / beat) % 2) * noise * Math.exp(-25 * t)
    const sample = Math.max(-32767, Math.min(32767, Math.round(19000 * kick + 9000 * snare + 3800 * noise * Math.exp(-110 * hat))))
    wav.setInt16(44 + i * 2, sample, true)
  }
  fs.writeFileSync(filePath, Buffer.from(bytes))
  return filePath
}

let harness
let origin
let browser
let wavDir
let wavFixtures

before(async () => {
  assert.ok(fs.existsSync(path.join(DIST_DIR, 'pricing', 'index.html')), 'Run `npm run build` before browser regressions')
  assert.ok(fs.existsSync(path.join(DIST_DIR, 'batch', 'index.html')), 'Run `npm run build` before browser regressions')
  wavDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lb-wav-fixtures-'))
  wavFixtures = {
    firstTwo: [
      writeValidLoopWav(path.join(wavDir, 'loop_alpha_120.wav'), 120),
      writeValidLoopWav(path.join(wavDir, 'loop_beta_130.wav'), 130),
    ],
    nextTwo: [
      writeValidLoopWav(path.join(wavDir, 'loop_gamma_125.wav'), 125),
      writeValidLoopWav(path.join(wavDir, 'loop_delta_140.wav'), 140),
    ],
  }
  harness = createHarnessServer()
  origin = await harness.start()
  browser = await launchBrowser()
})

after(async () => {
  if (EVIDENCE_DIR && replayLog.length) {
    fs.mkdirSync(EVIDENCE_DIR, {recursive: true})
    fs.writeFileSync(path.join(EVIDENCE_DIR, 'replay.json'), JSON.stringify({
      generatedAt: new Date().toISOString(),
      entries: replayLog,
    }, null, 2))
  }
  if (browser) await browser.close()
  if (harness) await harness.close()
  if (wavDir) {
    try { fs.rmSync(wavDir, {recursive: true, force: true}) } catch {}
  }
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
      assert.match(pricingCheck.ctaText, /Unlock 50-Loop Pro/i)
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
      replayLog.push({
        suite: 'p1_01_reload_and_reentry',
        viewport: `${width}x${height}`,
        afterReloadPaywallShown: 1,
        afterNewEntryPaywallShown: evs.filter(e => e.name === 'paywall_shown' && e.props.source === 'pricing_pro').length,
        offerOpenCount: evs.filter(e => e.name === 'offer_open' && e.props.source === 'pricing_pro').length,
        checkoutStartedCount: evs.filter(e => e.name === 'checkout_started').length,
      })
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

      // Fresh new entry from /pricing/ -> /batch/#pro (>1s) after Back MUST count as 2nd paywall_shown.
      await page.goto(`${origin}/pricing/`)
      await page.waitFor(`!!document.querySelector('a[data-pro-action="nav"]')`)
      await page.click('a[data-pro-action="nav"]')
      await page.waitFor(`location.pathname === '/batch/' && location.hash === '#pro' && !!document.getElementById('batch-pro-heading')`)
      await wait(1350)
      evs = harness.events()
      assert.equal(evs.filter(e => e.name === 'offer_open' && e.props.source === 'pricing_pro').length, 2, `new entry offer_open after Back (${width})`)
      assert.equal(evs.filter(e => e.name === 'paywall_shown' && e.props.source === 'pricing_pro').length, 2, `new entry paywall_shown after Back (${width})`)
      replayLog.push({
        suite: 'p1_01_back_and_reentry',
        viewport: `${width}x${height}`,
        afterBackPaywallShown: 1,
        afterNewEntryPaywallShown: evs.filter(e => e.name === 'paywall_shown' && e.props.source === 'pricing_pro').length,
        offerOpenCount: evs.filter(e => e.name === 'offer_open' && e.props.source === 'pricing_pro').length,
        checkoutStartedCount: evs.filter(e => e.name === 'checkout_started').length,
      })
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

const SNAPSHOT_BATCH_STATE_EXPR = `(() => {
  const headerH = document.querySelector('header')?.getBoundingClientRect().height || 0
  const card = document.getElementById('pro')
  const heading = document.getElementById('batch-pro-heading')
  const buy = card?.querySelector('[data-pro-action="buy"]') || null
  const jump = document.querySelector('.bp-limit-jump')
  const ratio = el => {
    if (!el) return 0
    const r = el.getBoundingClientRect()
    if (r.width <= 0 || r.height <= 0) return 0
    const h = Math.max(0, Math.min(window.innerHeight, r.bottom) - Math.max(headerH, r.top))
    const w = Math.max(0, Math.min(window.innerWidth, r.right) - Math.max(0, r.left))
    return Number(((h * w) / (r.width * r.height)).toFixed(3))
  }
  const rectOf = el => {
    if (!el) return null
    const r = el.getBoundingClientRect()
    return {
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      left: Math.round(r.left),
      right: Math.round(r.right),
      width: Math.round(r.width),
      height: Math.round(r.height),
    }
  }
  const active = document.activeElement
  const headerEl = document.querySelector('header')
  const rows = Array.from(document.querySelectorAll('.batch-strip')).map(strip => ({
    file: strip.querySelector('.batch-file')?.textContent?.trim() || '',
    bpm: strip.querySelector('input[type="text"]')?.value || '',
    out: strip.querySelector('.batch-out')?.textContent?.trim() || '',
    note: strip.querySelector('.batch-note')?.textContent?.trim() || '',
  }))
  return {
    scrollY: Math.round(window.scrollY),
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    headerH: Math.round(headerH),
    headerRect: rectOf(headerEl),
    hash: location.hash,
    overflow: document.documentElement.scrollWidth > window.innerWidth,
    activeTag: active?.tagName || '',
    activeId: active?.id || '',
    activeClass: typeof active?.className === 'string' ? active.className : '',
    activeAction: active?.getAttribute?.('data-pro-action') || '',
    activeGoogleLogin: active?.getAttribute?.('data-shipsite-google-login') === 'true',
    activeHref: active?.getAttribute?.('href') || '',
    activeText: active?.textContent?.trim() || '',
    activeInsidePro: !!(card && active && card.contains(active)),
    cardRect: rectOf(card),
    headingRect: rectOf(heading),
    buyRect: rectOf(buy),
    jumpRect: rectOf(jump),
    cardRatio: ratio(card),
    btnRatio: ratio(buy),
    hasLimitNotice: !!document.querySelector('.bp-limit'),
    proCollapsed: !!document.querySelector('.bp-batch-pro-collapsed'),
    confirmText: document.querySelector('.batch-confirm-all')?.textContent?.trim() || '',
    rows,
  }
})()`

test('HLO-706 P1-02 regression: 2 valid WAVs + 2 more -> explicit Jump to Pro (click/tap & Enter) scrolls & focuses #pro before Tab, reaches buy CTA without masking scroll, keeps 2 rows & Keep works (375x812, 375x667, 1440x900)', async () => {
  const cases = [
    {width: 375, height: 812, method: 'tap'},
    {width: 375, height: 812, method: 'enter'},
    {width: 375, height: 667, method: 'tap'},
    {width: 375, height: 667, method: 'enter'},
    {width: 1440, height: 900, method: 'click'},
    {width: 1440, height: 900, method: 'enter'},
  ]

  for (const {width, height, method} of cases) {
    harness.reset()
    const label = `${width}x${height}_${method}`
    const page = await browser.newPage({width, height})
    try {
      await page.goto(`${origin}/batch/`)
      await page.waitFor(`!!document.querySelector('#pro [data-pro-action="buy"]') && !!document.querySelector('input[type="file"]')`)

      // Step 1: Add 2 valid WAV files and wait for real decode + BPM analysis to finish.
      await page.setFiles('input[type="file"]', wavFixtures.firstTwo)
      await page.waitFor(`(() => {
        const strips = Array.from(document.querySelectorAll('.batch-strip'))
        if (strips.length !== 2) return false
        const confirmBtn = document.querySelector('.batch-confirm-all')
        if (!confirmBtn || confirmBtn.disabled) return false
        return strips.every(s => {
          const v = Number(s.querySelector('input[type="text"]')?.value)
          const out = s.querySelector('.batch-out')?.textContent?.trim() || ''
          return Number.isFinite(v) && v >= 1 && v <= 999 && out.includes('BPM.wav')
        })
      })()`, 15000)

      const analyzedState = await page.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
      assert.equal(analyzedState.rows.length, 2, `${label}: expected 2 analyzed rows`)
      assert.equal(analyzedState.confirmText, 'Confirm all (2)', `${label}: both loops should be ready to confirm`)
      assert.equal(analyzedState.overflow, false, `${label}: no overflow after 2-loop analysis`)

      // Step 2: Add 2 more valid WAV files (2 + 2 = 4 > 3 free limit).
      await page.setFiles('input[type="file"]', wavFixtures.nextTwo)
      await page.waitFor(`!!document.querySelector('.bp-limit .bp-limit-jump') && !!document.querySelector('.bp-limit .bp-limit-dismiss')`)
      await wait(80)

      const afterLimitDrop = await page.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
      assert.equal(afterLimitDrop.scrollY, 0, `${label}: hitting limit alone must not auto-scroll`)
      assert.equal(afterLimitDrop.activeInsidePro, false, `${label}: hitting limit alone must not steal focus to #pro`)
      assert.deepEqual(afterLimitDrop.rows, analyzedState.rows, `${label}: original 2 files & analysis must stay intact after over-limit drop`)
      assert.equal(afterLimitDrop.hasLimitNotice, true, `${label}: LaunchNotice must be visible`)

      // On short viewports (375x667) the bottom of LaunchNotice sits below the fold at scrollY=0.
      // Scroll ONLY enough to bring the trigger button (.bp-limit-jump) comfortably into view BEFORE
      // recording beforeJump; #pro must still be outside/below its target position before activation.
      if (afterLimitDrop.jumpRect && afterLimitDrop.jumpRect.bottom > afterLimitDrop.innerHeight - 8) {
        const neededToSeeTrigger = Math.ceil(afterLimitDrop.jumpRect.bottom - afterLimitDrop.innerHeight + 24)
        await page.evaluate(`window.scrollTo({top: ${neededToSeeTrigger}, behavior: 'instant'})`)
        await wait(40)
      }

      const beforeJump = await page.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
      assert.equal(beforeJump.activeInsidePro, false, `${label}: focus must not be inside #pro before Jump activation`)
      if (width < 768) {
        assert.equal(beforeJump.cardRatio, 0, `${label}: #pro card must still be below fold before Jump activation`)
        assert.equal(beforeJump.btnRatio, 0, `${label}: #pro buy CTA must still be below fold before Jump activation`)
      }

      if (method === 'tap' || method === 'click') {
        await page.screenshot(`hlo706_${width}x${height}_01_before_jump.png`)
      }

      // Step 3: Explicitly activate "Jump to Pro ($4.99 once)" WITHOUT any scrollIntoView helper.
      if (method === 'tap') await page.tapVisible('.bp-limit-jump')
      else if (method === 'click') await page.clickVisible('.bp-limit-jump')
      else await page.activateEnterVisible('.bp-limit-jump')

      // Wait briefly for React commit + layout frame (NO helper scroll, NO Tab yet!).
      await wait(160)

      // Step 4: FIRST record real scroll and real focus BEFORE pressing Tab.
      const afterJump = await page.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
      assert.equal(afterJump.hash, '#pro', `${label}: URL hash must update to #pro`)
      assert.ok(afterJump.scrollY > beforeJump.scrollY, `${label}: real scrollY must increase (before=${beforeJump.scrollY}, after=${afterJump.scrollY})`)
      assert.ok(
        afterJump.activeId === 'batch-pro-heading' || afterJump.activeId === 'pro',
        `${label}: focus must move to #pro card or heading before Tab, got id="${afterJump.activeId}" class="${afterJump.activeClass}" text="${afterJump.activeText}"`,
      )
      assert.equal(afterJump.activeInsidePro, true, `${label}: activeElement must be inside #pro before Tab`)
      assert.ok(afterJump.cardRatio >= 0.5, `${label}: #pro card visible ratio (${afterJump.cardRatio}) must be >= 0.5 before Tab`)
      assert.ok(afterJump.btnRatio >= 0.5, `${label}: Pro buy button visible ratio (${afterJump.btnRatio}) must be >= 0.5 before Tab`)
      assert.ok(
        afterJump.headerRect && afterJump.headingRect &&
        afterJump.headingRect.top >= afterJump.headerRect.bottom &&
        afterJump.headingRect.bottom <= afterJump.innerHeight &&
        afterJump.headingRect.left >= 0 &&
        afterJump.headingRect.right <= afterJump.innerWidth,
        `${label}: heading must stay completely below fixed header and inside viewport before Tab: ${JSON.stringify({headerRect: afterJump.headerRect, headingRect: afterJump.headingRect, innerWidth: afterJump.innerWidth, innerHeight: afterJump.innerHeight})}`,
      )
      assert.ok(
        afterJump.buyRect && afterJump.buyRect.top >= afterJump.headerH && afterJump.buyRect.bottom <= afterJump.innerHeight,
        `${label}: buy button must already be inside viewport below sticky header before Tab: ${JSON.stringify({buyRect: afterJump.buyRect, headerH: afterJump.headerH, innerHeight: afterJump.innerHeight})}`,
      )
      assert.equal(afterJump.overflow, false, `${label}: no horizontal overflow after jump`)
      assert.deepEqual(afterJump.rows, analyzedState.rows, `${label}: original 2 files & analysis must stay intact after jump`)

      await page.screenshot(`hlo706_${width}x${height}_02_after_${method}_before_tab.png`)

      // Step 5: Disable subsequent programmatic auto-scroll so nothing can mask a failed jump, then press Tab.
      await page.evaluate(`(() => {
        window.__origScrollTo = window.scrollTo
        window.__origScrollBy = window.scrollBy
        window.__origScrollIntoView = Element.prototype.scrollIntoView
        window.__blockedScrollCalls = 0
        window.scrollTo = () => { window.__blockedScrollCalls++ }
        window.scrollBy = () => { window.__blockedScrollCalls++ }
        Element.prototype.scrollIntoView = function() { window.__blockedScrollCalls++ }
      })()`)

      await page.pressTab()
      await wait(80)

      const afterTab = await page.evaluate(`(() => ({
        ...(${SNAPSHOT_BATCH_STATE_EXPR}),
        blockedScrollCalls: window.__blockedScrollCalls || 0,
      }))()`)
      assert.equal(afterTab.activeAction, 'buy', `${label}: first Tab after jump must land on Pro buy CTA, got tag=${afterTab.activeTag} id=${afterTab.activeId} text="${afterTab.activeText}"`)
      assert.equal(afterTab.blockedScrollCalls, 0, `${label}: no programmatic auto-scroll may run after jump`)
      assert.ok(
        Math.abs(afterTab.scrollY - afterJump.scrollY) <= 2,
        `${label}: pressing Tab must not rely on browser rescue scroll (beforeTab=${afterJump.scrollY}, afterTab=${afterTab.scrollY})`,
      )
      assert.deepEqual(afterTab.rows, analyzedState.rows, `${label}: original 2 files & analysis must stay intact after Tab`)

      await page.screenshot(`hlo706_${width}x${height}_03_after_${method}_tab_buy.png`)

      // Restore native scroll methods for subsequent Keep checks.
      await page.evaluate(`(() => {
        if (window.__origScrollTo) window.scrollTo = window.__origScrollTo
        if (window.__origScrollBy) window.scrollBy = window.__origScrollBy
        if (window.__origScrollIntoView) Element.prototype.scrollIntoView = window.__origScrollIntoView
      })()`)

      // Step 6: Verify Keep controls preserve original 2 files and results.
      const waitScrollSettle = async () => {
        let prevY = -1
        for (let i = 0; i < 25; i++) {
          await wait(70)
          const curY = await page.evaluate(`Math.round(window.scrollY)`)
          if (curY === prevY) break
          prevY = curY
        }
      }
      let keepCheck
      if (method === 'enter') {
        // Test "Keep using 3 loops free" inside #pro, then also dismiss LaunchNotice with "Keep my 2 loops".
        await page.click('.bp-free-link')
        await page.waitFor(`!!document.querySelector('.bp-batch-pro-collapsed') && location.hash === ''`)
        await waitScrollSettle()
        const afterFreeKeep = await page.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
        assert.equal(afterFreeKeep.proCollapsed, true, `${label}: Pro card should collapse on Keep using 3 loops free`)
        assert.equal(afterFreeKeep.hash, '', `${label}: #pro hash should clear on Keep using 3 loops free`)
        assert.equal(afterFreeKeep.activeText, 'Add files', `${label}: Keep using 3 loops free should focus Add files, got "${afterFreeKeep.activeText}"`)
        assert.deepEqual(afterFreeKeep.rows, analyzedState.rows, `${label}: original 2 rows preserved after Keep using 3 loops free`)

        await page.click('.bp-limit-dismiss')
        await page.waitFor(`!document.querySelector('.bp-limit')`)
        await waitScrollSettle()
        keepCheck = await page.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
      } else {
        // Test "Keep my 2 loops" in LaunchNotice directly.
        await page.click('.bp-limit-dismiss')
        await page.waitFor(`!document.querySelector('.bp-limit')`)
        await waitScrollSettle()
        keepCheck = await page.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
      }

      assert.equal(keepCheck.hasLimitNotice, false, `${label}: LaunchNotice must close on Keep my 2 loops`)
      assert.equal(keepCheck.activeText, 'Add files', `${label}: Keep my 2 loops should return focus to Add files, got "${keepCheck.activeText}"`)
      assert.deepEqual(keepCheck.rows, analyzedState.rows, `${label}: original 2 files & analysis must remain intact after Keep`)
      assert.equal(keepCheck.confirmText, 'Confirm all (2)', `${label}: Confirm all (2) must remain usable after Keep`)

      // Confirm the 2 kept rows still work end-to-end.
      await page.click('.batch-confirm-all')
      await page.waitFor(`document.querySelector('.batch-confirm-all')?.textContent?.trim() === 'Confirm all (0)'`)
      const afterConfirm = await page.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
      assert.equal(afterConfirm.rows.length, 2)

      replayLog.push({
        suite: 'p1_02_overlimit_jump',
        viewport: `${width}x${height}`,
        method,
        beforeJump: {
          scrollY: beforeJump.scrollY,
          activeId: beforeJump.activeId,
          cardRatio: beforeJump.cardRatio,
          btnRatio: beforeJump.btnRatio,
        },
        afterJumpBeforeTab: {
          scrollY: afterJump.scrollY,
          hash: afterJump.hash,
          activeId: afterJump.activeId,
          cardRatio: afterJump.cardRatio,
          btnRatio: afterJump.btnRatio,
          cardRect: afterJump.cardRect,
          headingRect: afterJump.headingRect,
          buyRect: afterJump.buyRect,
          overflow: afterJump.overflow,
        },
        afterTab: {
          scrollY: afterTab.scrollY,
          activeAction: afterTab.activeAction,
          activeText: afterTab.activeText,
          blockedScrollCalls: afterTab.blockedScrollCalls,
        },
        keptRows: afterConfirm.rows.map(r => ({file: r.file, bpm: r.bpm, out: r.out})),
        keepFocusText: keepCheck.activeText,
      })
    } finally {
      await page.close()
    }
  }
})

test('HLO-706 P1-02 regression: async /api/pay/plan load on /batch/#pro must NOT steal focus if user focused another control (375x812 & 1440x900)', async () => {
  for (const [width, height] of [[375, 812], [1440, 900]]) {
    harness.reset()
    harness.setPlanDelayMs(3000)

    // Case A: User focuses "Choose files" while /api/pay/plan is still in flight -> MUST NOT steal focus or scroll.
    const busyPage = await browser.newPage({width, height})
    try {
      await busyPage.goto(`${origin}/batch/#pro`)
      await busyPage.waitFor(`!!document.querySelector('.batch-drop button')`)
      const focusedEarly = await busyPage.evaluate(`(async () => {
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
        const hasStaticProAnchor = !!document.getElementById('pro')
        const hadHeadingAlready = !!document.getElementById('batch-pro-heading')
        window.scrollTo({top: 0, behavior: 'instant'})
        await new Promise(r => requestAnimationFrame(r))
        const btn = document.querySelector('.batch-drop button')
        btn?.focus({preventScroll: true})
        return {
          hasStaticProAnchor,
          hadHeadingAlready,
          scrollBefore: Math.round(window.scrollY),
          focusedText: document.activeElement?.textContent?.trim() || '',
        }
      })()`)
      assert.equal(focusedEarly.hasStaticProAnchor, true, `Static HTML must expose #pro anchor immediately (${width}x${height})`)
      assert.equal(focusedEarly.hadHeadingAlready, false, `Plan delay should keep live #batch-pro-heading unmounted before early focus (${width}x${height})`)
      assert.equal(focusedEarly.focusedText, 'Choose files')

      // Wait for async /api/pay/plan to resolve and live #batch-pro-heading to mount.
      await busyPage.waitFor(`!!document.getElementById('batch-pro-heading')`)
      await wait(250)

      const afterAsync = await busyPage.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
      assert.equal(afterAsync.activeText, 'Choose files', `Async load must NOT steal focus from Choose files (${width}x${height}), got "${afterAsync.activeText}" (#${afterAsync.activeId})`)
      assert.equal(afterAsync.activeInsidePro, false, `Async load must NOT move focus inside #pro (${width}x${height})`)
      assert.ok(Math.abs(afterAsync.scrollY - focusedEarly.scrollBefore) <= 2, `Async load must NOT hijack scroll when focus is busy elsewhere (${width}x${height}): before=${focusedEarly.scrollBefore}, after=${afterAsync.scrollY}`)

      replayLog.push({
        suite: 'p1_02_async_focus_guard',
        viewport: `${width}x${height}`,
        case: 'busy_focus_preserved',
        activeText: afterAsync.activeText,
        activeInsidePro: afterAsync.activeInsidePro,
        scrollY: afterAsync.scrollY,
      })
    } finally {
      await busyPage.close()
    }

    // Case B: Neutral focus (document.body) during async load on /batch/#pro -> still focuses heading & scrolls once.
    const neutralPage = await browser.newPage({width, height})
    try {
      await neutralPage.goto(`${origin}/batch/#pro`)
      await neutralPage.waitFor(`!!document.getElementById('batch-pro-heading')`)
      await wait(200)
      const afterNeutral = await neutralPage.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
      assert.equal(afterNeutral.activeId, 'batch-pro-heading', `Neutral #pro arrival should still focus heading (${width}x${height})`)
      assert.ok(afterNeutral.cardRatio >= 0.5 && afterNeutral.btnRatio >= 0.5, `Neutral #pro arrival should scroll #pro into view (${width}x${height})`)
      assert.ok(
        afterNeutral.headerRect && afterNeutral.headingRect &&
        afterNeutral.headingRect.top >= afterNeutral.headerRect.bottom &&
        afterNeutral.headingRect.bottom <= afterNeutral.innerHeight &&
        afterNeutral.headingRect.left >= 0 &&
        afterNeutral.headingRect.right <= afterNeutral.innerWidth,
        `Neutral #pro arrival heading must not be occluded (${width}x${height}): ${JSON.stringify({headerRect: afterNeutral.headerRect, headingRect: afterNeutral.headingRect})}`,
      )
    } finally {
      await neutralPage.close()
    }
  }
})

test('HLO-726 P1-03 regression: 375x812 & 1440x900 >=6 consecutive reloads + 3 account-Back rounds (>=1.45s settle each), live header/heading rects + focus + screenshot before Tab, Tab order, and P1-01 counts', async () => {
  const SETTLE_MS = 1500
  const reloadDelays = [0, 80, 80, 40, 0, 80]
  const backDelays = [80, 0, 60]

  const assertHeadingGeometryAndFocus = (snap, label) => {
    assert.equal(snap.hash, '#pro', `${label}: URL hash must stay #pro`)
    assert.equal(snap.activeId, 'batch-pro-heading', `${label}: focus before Tab must be #batch-pro-heading, got id="${snap.activeId}" tag=${snap.activeTag}`)
    assert.ok(snap.headerRect && snap.headerRect.height > 0, `${label}: sticky header rect missing`)
    assert.ok(snap.headingRect && snap.headingRect.width > 0 && snap.headingRect.height > 0, `${label}: heading rect missing`)
    assert.ok(
      snap.headingRect.top >= snap.headerRect.bottom,
      `${label}: heading top (${snap.headingRect.top}) must be >= fixed header bottom (${snap.headerRect.bottom}); scrollY=${snap.scrollY}`,
    )
    assert.ok(
      snap.headingRect.bottom <= snap.innerHeight,
      `${label}: heading bottom (${snap.headingRect.bottom}) must be <= viewport height (${snap.innerHeight}); scrollY=${snap.scrollY}`,
    )
    assert.ok(
      snap.headingRect.left >= 0 && snap.headingRect.right <= snap.innerWidth,
      `${label}: heading horizontal bounds [${snap.headingRect.left}, ${snap.headingRect.right}] must fit inside [0, ${snap.innerWidth}]`,
    )
    assert.equal(snap.overflow, false, `${label}: no horizontal page overflow`)
    assert.ok(snap.cardRatio >= 0.5, `${label}: #pro card visible ratio (${snap.cardRatio}) must be >= 0.5`)
    assert.ok(snap.btnRatio >= 0.5, `${label}: Pro buy button visible ratio (${snap.btnRatio}) must be >= 0.5`)
  }

  const verifyProTabOrder = async (page, label) => {
    await page.pressTab()
    await wait(60)
    const tab1 = await page.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
    assert.equal(tab1.activeAction, 'buy', `${label}: Tab #1 must land on [data-pro-action="buy"], got tag=${tab1.activeTag} text="${tab1.activeText}"`)

    await page.pressTab()
    await wait(60)
    const tab2 = await page.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
    assert.equal(tab2.activeGoogleLogin, true, `${label}: Tab #2 must land on Google restore link, got tag=${tab2.activeTag} text="${tab2.activeText}"`)

    await page.pressTab()
    await wait(60)
    const tab3 = await page.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
    assert.ok(tab3.activeClass.includes('bp-free-link'), `${label}: Tab #3 must land on .bp-free-link, got tag=${tab3.activeTag} class="${tab3.activeClass}" text="${tab3.activeText}"`)

    // Wait for any smooth scroll triggered by focusing .bp-free-link to settle before subsequent actions.
    let prevY = -1
    for (let s = 0; s < 15; s++) {
      await wait(60)
      const curY = await page.evaluate(`Math.round(window.scrollY)`)
      if (curY === prevY) break
      prevY = curY
    }

    return [
      {step: 1, action: tab1.activeAction, text: tab1.activeText},
      {step: 2, googleLogin: tab2.activeGoogleLogin, text: tab2.activeText},
      {step: 3, className: tab3.activeClass, text: tab3.activeText},
    ]
  }

  for (const [width, height] of [[375, 812], [1440, 900]]) {
    harness.reset()
    const vp = `${width}x${height}`
    const rounds = []
    const page = await browser.newPage({width, height})
    try {
      // Initial arrival: /pricing/ -> click Review Pro -> /batch/#pro, settle >= 1.45s
      await page.goto(`${origin}/pricing/`)
      await page.waitFor(`!!document.querySelector('a[data-pro-action="nav"]')`)
      await page.click('a[data-pro-action="nav"]')
      await page.waitFor(`location.pathname === '/batch/' && location.hash === '#pro' && !!document.getElementById('batch-pro-heading')`)
      await wait(SETTLE_MS)

      const initialSnap = await page.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
      const initialShot = await page.screenshot(`hlo726_${vp}_00_initial_before_tab.png`)
      assertHeadingGeometryAndFocus(initialSnap, `${vp} initial`)
      const initialTabs = await verifyProTabOrder(page, `${vp} initial`)

      let evs = harness.events()
      assert.equal(evs.filter(e => e.name === 'offer_open' && e.props.source === 'pricing_pro').length, 1, `${vp} initial offer_open`)
      assert.equal(evs.filter(e => e.name === 'paywall_shown' && e.props.source === 'pricing_pro').length, 1, `${vp} initial paywall_shown`)
      assert.equal(evs.filter(e => e.name === 'checkout_started').length, 0, `${vp} initial checkout_started`)

      rounds.push({
        phase: 'initial',
        planDelayMs: 0,
        settleMs: SETTLE_MS,
        scrollY: initialSnap.scrollY,
        activeId: initialSnap.activeId,
        headerRect: initialSnap.headerRect,
        headingRect: initialSnap.headingRect,
        cardRect: initialSnap.cardRect,
        buyRect: initialSnap.buyRect,
        cardRatio: initialSnap.cardRatio,
        btnRatio: initialSnap.btnRatio,
        overflow: initialSnap.overflow,
        tabOrder: initialTabs,
        paywallShown: 1,
        screenshot: initialShot ? path.basename(initialShot) : null,
      })

      // 6 consecutive reloads on /batch/#pro (varying /api/pay/plan latency to cover fast & in-flight scroll restoration)
      for (let i = 0; i < reloadDelays.length; i++) {
        const roundNum = i + 1
        const delayMs = reloadDelays[i]
        harness.setPlanDelayMs(delayMs)
        await page.reload()
        await page.waitFor(`location.pathname === '/batch/' && location.hash === '#pro' && !!document.getElementById('batch-pro-heading')`)
        await wait(SETTLE_MS)

        const snap = await page.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
        const shot = await page.screenshot(`hlo726_${vp}_reload_${roundNum}_before_tab.png`)
        assertHeadingGeometryAndFocus(snap, `${vp} reload#${roundNum} (planDelay=${delayMs}ms)`)
        const tabOrder = await verifyProTabOrder(page, `${vp} reload#${roundNum}`)

        evs = harness.events()
        const shownCount = evs.filter(e => e.name === 'paywall_shown' && e.props.source === 'pricing_pro').length
        assert.equal(evs.filter(e => e.name === 'offer_open' && e.props.source === 'pricing_pro').length, 1, `${vp} reload#${roundNum} offer_open`)
        assert.equal(shownCount, 1, `${vp} reload#${roundNum} paywall_shown must stay 1`)
        assert.equal(evs.filter(e => e.name === 'checkout_started').length, 0, `${vp} reload#${roundNum} checkout_started`)
        assert.equal(harness.checkoutPosts(), 0)

        rounds.push({
          phase: `reload_${roundNum}`,
          planDelayMs: delayMs,
          settleMs: SETTLE_MS,
          scrollY: snap.scrollY,
          activeId: snap.activeId,
          headerRect: snap.headerRect,
          headingRect: snap.headingRect,
          cardRect: snap.cardRect,
          buyRect: snap.buyRect,
          cardRatio: snap.cardRatio,
          btnRatio: snap.btnRatio,
          overflow: snap.overflow,
          tabOrder,
          paywallShown: shownCount,
          screenshot: shot ? path.basename(shot) : null,
        })
      }

      // 3 consecutive Account -> Browser Back rounds on the same /batch/#pro entry
      for (let i = 0; i < backDelays.length; i++) {
        const roundNum = i + 1
        const delayMs = backDelays[i]
        harness.setPlanDelayMs(0)
        await page.click('[data-pro-action="buy"]')
        await page.waitFor(`location.pathname === '/api/pay/account' && document.getElementById('heading')?.textContent?.includes('Sign in')`)
        await wait(300)

        harness.setPlanDelayMs(delayMs)
        await page.goBack('/batch/')
        await page.waitFor(`location.pathname === '/batch/' && location.hash === '#pro' && !!document.getElementById('batch-pro-heading')`)
        await wait(SETTLE_MS)

        const snap = await page.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
        const shot = await page.screenshot(`hlo726_${vp}_account_back_${roundNum}_before_tab.png`)
        assertHeadingGeometryAndFocus(snap, `${vp} account_back#${roundNum} (planDelay=${delayMs}ms)`)
        const tabOrder = await verifyProTabOrder(page, `${vp} account_back#${roundNum}`)

        evs = harness.events()
        const shownCount = evs.filter(e => e.name === 'paywall_shown' && e.props.source === 'pricing_pro').length
        assert.equal(evs.filter(e => e.name === 'offer_open' && e.props.source === 'pricing_pro').length, 1, `${vp} back#${roundNum} offer_open`)
        assert.equal(shownCount, 1, `${vp} back#${roundNum} paywall_shown must stay 1`)
        assert.equal(evs.filter(e => e.name === 'checkout_started').length, 0, `${vp} back#${roundNum} checkout_started`)
        assert.equal(harness.checkoutPosts(), 0)

        rounds.push({
          phase: `account_back_${roundNum}`,
          planDelayMs: delayMs,
          settleMs: SETTLE_MS,
          scrollY: snap.scrollY,
          activeId: snap.activeId,
          headerRect: snap.headerRect,
          headingRect: snap.headingRect,
          cardRect: snap.cardRect,
          buyRect: snap.buyRect,
          cardRatio: snap.cardRatio,
          btnRatio: snap.btnRatio,
          overflow: snap.overflow,
          tabOrder,
          paywallShown: shownCount,
          screenshot: shot ? path.basename(shot) : null,
        })
      }

      // Fresh new entry from /pricing/ -> Review Pro -> /batch/#pro must accumulate paywall_shown to 2
      harness.setPlanDelayMs(0)
      await page.goto(`${origin}/pricing/`)
      await page.waitFor(`!!document.querySelector('a[data-pro-action="nav"]')`)
      await page.click('a[data-pro-action="nav"]')
      await page.waitFor(`location.pathname === '/batch/' && location.hash === '#pro' && !!document.getElementById('batch-pro-heading')`)
      await wait(SETTLE_MS)

      const reentrySnap = await page.evaluate(SNAPSHOT_BATCH_STATE_EXPR)
      const reentryShot = await page.screenshot(`hlo726_${vp}_reentry_before_tab.png`)
      assertHeadingGeometryAndFocus(reentrySnap, `${vp} fresh_reentry`)
      const reentryTabs = await verifyProTabOrder(page, `${vp} fresh_reentry`)

      evs = harness.events()
      assert.equal(evs.filter(e => e.name === 'offer_open' && e.props.source === 'pricing_pro').length, 2, `${vp} reentry offer_open must be 2`)
      assert.equal(evs.filter(e => e.name === 'paywall_shown' && e.props.source === 'pricing_pro').length, 2, `${vp} reentry paywall_shown must be 2`)
      assert.equal(evs.filter(e => e.name === 'checkout_started').length, 0)
      assert.ok(evs.every(e => e.sid === ''))

      rounds.push({
        phase: 'fresh_reentry',
        planDelayMs: 0,
        settleMs: SETTLE_MS,
        scrollY: reentrySnap.scrollY,
        activeId: reentrySnap.activeId,
        headerRect: reentrySnap.headerRect,
        headingRect: reentrySnap.headingRect,
        cardRect: reentrySnap.cardRect,
        buyRect: reentrySnap.buyRect,
        cardRatio: reentrySnap.cardRatio,
        btnRatio: reentrySnap.btnRatio,
        overflow: reentrySnap.overflow,
        tabOrder: reentryTabs,
        paywallShown: 2,
        screenshot: reentryShot ? path.basename(reentryShot) : null,
      })

      replayLog.push({
        suite: 'p1_03_reload_and_account_back_geometry',
        viewport: vp,
        rounds,
      })
    } finally {
      harness.setPlanDelayMs(0)
      await page.close()
    }
  }
})
