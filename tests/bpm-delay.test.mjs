import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { delays, embedHtml, mountWidget, recordTap } from '../widgets/bpm-delay.mjs'
import worker from '../worker.mjs'

const example = ['500', '250', '125', '375', '166.67']

test('quarter, eighth, sixteenth, dotted eighth and eighth triplet round only for display', () => {
  assert.deepEqual(delays('120'), example)
  assert.deepEqual(delays('30'), ['2000', '1000', '500', '1500', '666.67'])
  assert.deepEqual(delays('300'), ['200', '100', '50', '150', '66.67'])
  assert.deepEqual(delays('128.0'), ['468.75', '234.38', '117.19', '351.56', '156.25'])
  assert.deepEqual(delays('92,5'), delays('92.5'))
  for (const value of ['', ' ', '0', '-80', '29.9', '300.1', '301', '1e2', '99.99', '100bpm']) {
    assert.equal(delays(value), null, value)
  }
})

test('four beats start a reading; ignore bounce, take the median, keep only seven intervals', () => {
  const taps = []
  for (const time of [0, 500, 1000]) assert.equal(recordTap(taps, time).bpm, '')
  assert.equal(recordTap(taps, 1099), null)
  assert.equal(taps.at(-1), 1000)
  assert.equal(recordTap(taps, 1500).bpm, '120')
  assert.equal(recordTap(taps, 3100).bpm, '120')
  for (let i = 1; i <= 7; i++) recordTap(taps, 3100 + 400 * i)
  assert.equal(taps.length, 8)
  assert.equal(recordTap(taps, 6300).bpm, '150')
})

test('tap boundaries and restart never carry an old estimate forward', () => {
  for (const gap of [100, 199, 2001, 2100]) {
    const taps = [0, 500, 1000, 1500]
    assert.deepEqual(recordTap(taps, 1500 + gap), { bpm: '', restart: true })
    assert.deepEqual(taps, [1500 + gap])
  }
  for (const [gap, bpm] of [[200, '300'], [2000, '30'], [501, '119.8']]) {
    assert.equal(recordTap([0, gap, 2 * gap], 3 * gap).bpm, bpm)
  }
})

// Keep the DOM fixture tied to the actual document's controls and result cells.
function widget(hash = '') {
  const html = readFileSync('widgets/bpm-delay.html', 'utf8')
  const elements = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => [id, {}]))
  elements.bpm.setAttribute = (name, value) => { elements.bpm[name] = value }
  elements.notice.toggleAttribute = () => {}
  elements.credit.remove = () => { delete elements.credit }
  elements.linked.checked = true
  elements.copy.focus = () => { doc.activeElement = elements.copy }
  const cells = Array.from(html.matchAll(/<dd>/g), () => ({}))
  const doc = {
    location: { hash }, defaultView: {}, getElementById: id => elements[id],
    querySelectorAll: () => cells, querySelector: () => ({ showModal() {} }),
    addEventListener(name, fn) { this[name] = fn },
  }
  mountWidget(doc)
  return { ...elements, values: () => cells.map(c => c.textContent), doc }
}

test('widget clears stale readings, handles held keys, resets on manual input and tab changes', () => {
  const w = widget()
  assert.deepEqual(w.values(), example)
  w.bpm.value = '301'
  w.bpm.oninput()
  assert.equal(w.bpm['aria-invalid'], 'true')
  assert.deepEqual(w.values(), Array(5).fill('—'))
  w.tap.onclick()
  assert.match(w.notice.textContent, /1 of 4/)
  let blocked = false
  w.tap.onkeydown({ key: 'Enter', repeat: true, preventDefault() { blocked = true } })
  assert.ok(blocked)
  w.doc.hidden = true
  w.doc.visibilitychange()
  assert.match(w.notice.textContent, /Tap four/)
  w.bpm.value = '60'
  w.bpm.oninput()
  assert.equal(w.values()[0], '1000')
  w.tap.onclick()
  assert.match(w.notice.textContent, /1 of 4/)
  w.reset.onclick()
  assert.equal(w.bpm.value, '120')
  assert.deepEqual(w.values(), example)
})

test('copy area offers an optional credit, never exports inputs or host-page links', () => {
  const w = widget()
  w.bpm.value = '142.5'
  w.embed.onclick()
  assert.equal(w.doc.activeElement, w.copy)
  assert.equal(w.code.value, embedHtml(true))
  assert.match(w.code.value, /src="https:\/\/audiobpmcalculator.com\/embed\/bpm-delay\/"/)
  assert.match(w.code.value, /width="100%" height="360"/)
  assert.match(w.code.value, /referrerpolicy="no-referrer"/)
  assert.doesNotMatch(w.code.value, /142\.5|<a |allow-same-origin|allow-top-navigation|utm_/)
  w.linked.checked = false
  w.linked.onchange()
  assert.match(w.code.value, /#credit=off/)
  assert.match(w.code.value, /sandbox="allow-scripts"/)
  assert.equal(widget('#credit=off').credit, undefined)
  assert.ok(widget('#credit=other').credit)
})

const origin = 'https://audiobpmcalculator.com'
const path = '/embed/bpm-delay/'
function serve(url, { method = 'GET', dest = 'iframe', status = 200, manifest = true } = {}) {
  const req = new Request(origin + url, { method, headers: {
    'sec-fetch-dest': dest, cookie: 'fixture=1', authorization: 'fixture', referer: 'https://blog.example/',
  } })
  const ASSETS = { async fetch(input) {
    const asset = new Request(input)
    if (asset.url.endsWith('/__shipsite/csp.json')) return Response.json(manifest ? {
      routes: { '/embed/bpm-delay': ['sha256-script'] }, styles: { '/embed/bpm-delay': ['sha256-style'] },
    } : { routes: {} })
    if (url.startsWith(path + '?')) {
      assert.equal(asset.url, origin + path)
      for (const header of ['cookie', 'authorization', 'referer']) assert.equal(asset.headers.has(header), false)
    }
    return new Response('asset', { status, headers: {
      'Content-Type': 'text/html', 'X-Frame-Options': 'DENY', 'Set-Cookie': 'fixture=1',
    } })
  } }
  return worker.fetch(req, { NEXT_PUBLIC_SITE_URL: origin, SHIPSITE_ENVIRONMENT: 'production', ASSETS })
}

test('only the exact successful frame is anonymous, sandboxed and hash-only', async () => {
  const { headers, status } = await serve(path + '?ignore=1')
  assert.equal(status, 200)
  assert.equal(headers.get('x-robots-tag'), 'noindex, nofollow')
  assert.equal(headers.get('referrer-policy'), 'no-referrer')
  assert.equal(headers.has('set-cookie'), false)
  assert.equal(headers.has('x-frame-options'), false)
  assert.match(headers.get('permissions-policy'), /clipboard-write=\(\)/)
  const csp = headers.get('content-security-policy')
  for (const value of ['frame-ancestors *', "script-src 'sha256-script'", "style-src 'sha256-style'", "connect-src 'none'", 'sandbox allow-scripts']) assert.ok(csp.includes(value))
  assert.doesNotMatch(csp, /https:|unsafe-|allow-same-origin|allow-top-navigation/)
  assert.equal(await (await serve(path, { method: 'HEAD' })).text(), '')
})

test('top-level installer and all non-widget paths retain framing protection; missing assets fail closed', async () => {
  const installer = await serve(path, { dest: 'document' })
  assert.match(installer.headers.get('permissions-policy'), /clipboard-write=\(self\)/)
  assert.equal(installer.headers.get('cache-control'), 'no-store')
  assert.equal(installer.headers.get('vary'), 'Sec-Fetch-Dest')
  assert.match(installer.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  for (const url of ['/methodology/', '/pricing/', '/embed/other/', path + 'index.html']) {
    assert.equal((await serve(url)).headers.get('x-frame-options'), 'DENY')
  }
  for (const [opts, status] of [[{ method: 'POST' }, 405], [{ manifest: false }, 503], [{ status: 404 }, 404]]) {
    const result = await serve(path, opts)
    assert.equal(result.status, status)
    assert.match(result.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  }
})
