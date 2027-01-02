import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import sax from 'sax'
import siteConfig from '../lib/site-config.json' with { type: 'json' }

const ORIGIN = 'https://audiobpmcalculator.com'
const FEED_PATH = join('public', 'pinterest', 'feed.xml')
const EXPECTED_PINS = [
  { file: 'lb-06-loopbatch-pro-499-onetime-comparison.png', route: '/pricing/' },
  { file: 'lb-05-zero-upload-browser-audio-privacy.png', route: '/privacy/' },
  { file: 'lb-04-offline-batch-50-loops-checklist.png', route: '/batch/' },
  { file: 'lb-03-dj-120-to-126-bpm-transition-guide.png', route: '/pitch-shift-bpm-calculator/' },
  { file: 'lb-02-441khz-vs-48khz-sample-frames.png', route: '/loop-length-samples-calculator/' },
  { file: 'lb-01-bpm-to-ms-delay-reverb-chart.png', route: '/bpm-delay-chart/' },
  { file: 'half-time-double-time-bpm-chart.png', route: '/half-time-double-time/' },
  { file: '44100-vs-48000-sample-frames-cheat-sheet.png', route: '/loop-length-samples-calculator/' },
  { file: 'pitch-shift-semitones-bpm-table.png', route: '/pitch-shift-bpm-calculator/' },
  { file: 'genre-bpm-range-reference-2027.png', route: '/' },
  { file: 'sample-pack-batch-rename-checklist.png', route: '/batch/' },
]

function readPngDimensions(buffer) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  assert(buffer.subarray(0, 8).equals(signature), 'invalid PNG signature')
  assert.equal(buffer.subarray(12, 16).toString('ascii'), 'IHDR', 'missing IHDR chunk')
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  }
}

function parseRssItems(xml) {
  const parser = sax.parser(true)
  const items = []
  let current = null
  let currentTag = null
  let channelLink = ''
  let selfAtomLink = ''
  let lastBuildDate = ''

  parser.onopentag = (node) => {
    currentTag = node.name
    if (node.name === 'item') {
      current = { title: '', link: '', guid: '', guidPermaLink: null, description: '', pubDate: '', enclosure: null, mediaContent: null }
    } else if (node.name === 'atom:link' && node.attributes.rel === 'self') {
      selfAtomLink = node.attributes.href || ''
    } else if (current && node.name === 'guid') {
      current.guidPermaLink = node.attributes.isPermaLink ?? null
    } else if (current && node.name === 'enclosure') {
      current.enclosure = { ...node.attributes }
    } else if (current && node.name === 'media:content') {
      current.mediaContent = { ...node.attributes }
    }
  }
  parser.ontext = (text) => {
    const trimmed = text.trim()
    if (!trimmed) return
    if (current) {
      if (['title', 'link', 'guid', 'description', 'pubDate'].includes(currentTag)) {
        current[currentTag] += trimmed
      }
    } else if (currentTag === 'link') {
      channelLink += trimmed
    } else if (currentTag === 'lastBuildDate') {
      lastBuildDate += trimmed
    }
  }
  parser.onclosetag = (name) => {
    if (name === 'item' && current) {
      items.push(current)
      current = null
    }
    currentTag = null
  }
  parser.write(xml).close()
  return { items, channelLink, selfAtomLink, lastBuildDate }
}

test('Pinterest PNG infographics are valid 1000x1500 PNGs', () => {
  for (const { file } of EXPECTED_PINS) {
    const buf = readFileSync(join('public', 'pinterest', file))
    const dims = readPngDimensions(buf)
    assert.deepEqual(dims, { width: 1000, height: 1500 }, `${file} must be 1000x1500 PNG`)
  }
})

test('Pinterest RSS 2.0 feed is well-formed, matches exact PNG byte sizes, and obeys pricing truth', () => {
  const xml = readFileSync(FEED_PATH, 'utf8')
  // Pricing guardrail: never advertise stale $12 pricing
  assert.doesNotMatch(xml, /\$\s*12(?:\.00)?\b/, 'RSS feed must never mention $12')

  const { items, channelLink, selfAtomLink, lastBuildDate } = parseRssItems(xml)
  assert.equal(channelLink, `${ORIGIN}/`)
  assert.equal(selfAtomLink, `${ORIGIN}/pinterest/feed.xml`)
  assert(!Number.isNaN(Date.parse(lastBuildDate)), 'valid RFC-822 lastBuildDate')
  assert.equal(items.length, EXPECTED_PINS.length)

  const publicRoutes = new Set(siteConfig.routes.filter((r) => r.publicExposure !== false).map((r) => r.path))
  const seenGuids = new Set()
  const seenImages = new Set()

  for (const item of items) {
    assert(item.title.length >= 20, `short title: ${item.title}`)
    assert(item.description.length >= 60, `short description: ${item.description}`)
    assert.equal(item.guidPermaLink, 'false', 'guid must set isPermaLink="false"')
    assert(item.guid.length > 0 && !seenGuids.has(item.guid), `duplicate or empty guid: ${item.guid}`)
    seenGuids.add(item.guid)
    assert(!Number.isNaN(Date.parse(item.pubDate)), `invalid pubDate: ${item.pubDate}`)

    const linkUrl = new URL(item.link)
    assert.equal(linkUrl.origin, ORIGIN)
    assert(publicRoutes.has(linkUrl.pathname), `unregistered or non-public target route: ${linkUrl.pathname}`)

    assert(item.enclosure && item.mediaContent, 'item must have both enclosure and media:content')
    assert.equal(item.enclosure.type, 'image/png')
    assert.equal(item.mediaContent.type, 'image/png')
    assert.equal(item.mediaContent.medium, 'image')
    assert.equal(item.mediaContent.width, '1000')
    assert.equal(item.mediaContent.height, '1500')
    assert.equal(item.enclosure.url, item.mediaContent.url)

    const imgUrl = new URL(item.enclosure.url)
    assert.equal(imgUrl.origin, ORIGIN)
    assert(imgUrl.pathname.startsWith('/pinterest/') && imgUrl.pathname.endsWith('.png'))
    const filename = imgUrl.pathname.slice('/pinterest/'.length)
    assert(!seenImages.has(filename), `duplicate image in feed: ${filename}`)
    seenImages.add(filename)

    const actualSize = String(statSync(join('public', 'pinterest', filename)).size)
    assert.equal(item.enclosure.length, actualSize, `enclosure length mismatch for ${filename}`)
    assert.equal(item.mediaContent.fileSize, actualSize, `media:content fileSize mismatch for ${filename}`)
  }

  for (const { file, route } of EXPECTED_PINS) {
    assert(seenImages.has(file), `missing expected pin image in feed: ${file}`)
    const matching = items.find((i) => i.enclosure.url === `${ORIGIN}/pinterest/${file}`)
    assert.equal(new URL(matching.link).pathname, route, `route mismatch for ${file}`)
  }
})

test('Pinterest domain verification token is configured in site-config.json', () => {
  assert.match(siteConfig.pinterestDomainVerify ?? '', /^[A-Za-z0-9_-]{8,200}$/)
})
