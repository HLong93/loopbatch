import { HeroTool, Section, Points, Faq, Container } from '../Layout'
import { SiteHeader, SiteFooter } from '../site/SiteChrome'
import { CalculatorLinks } from './CalculatorPage'
import Analyzer from './Analyzer'
import EmailReportCard from './EmailReportCard'
import { Copy } from './Copy'
import type { NativeRouteProps } from './registry'
import s from './Mp3BpmCalculatorPage.module.css'

const MP3_EDGE_CASES = [
  [
    'LAME priming silence (26–50 ms)',
    'MP3 encoders prepend a brief silent frame before beat 1, which can make bar-length math look slightly slow.',
    'Press Space to inspect beat 1 on the waveform and trim the silent lead-in before locking a DAW loop grid.',
  ],
  [
    'Half-time / double-time (70 vs 140, 87 vs 174)',
    'Sparse trap snares or dense 16th hi-hats can lock onset correlation onto 0.5× or 2× the tempo you count.',
    'Click Half or Double on the deck and toggle M (click track) to hear which pulse matches your bars.',
  ],
  [
    'VBR vs CBR bitrates (128–320 kbps)',
    'Variable bitrate MP3s confuse naive header-based duration estimates when frames vary in byte size.',
    'LoopBatch decodes the full PCM audio locally (Web Audio + WASM mpg123 fallback), so VBR frame sizes never skew BPM.',
  ],
  [
    'ID3 TBPM tags vs filename labels',
    'Rekordbox, Serato, and DAW browsers sometimes display old embedded ID3 Title or TBPM metadata instead of the filename.',
    'LoopBatch leaves your MP3 audio bytes untouched and exports clean renamed copies—verify both filename and tag view in your library.',
  ],
  [
    'Full-length songs vs 30s batch loops',
    'A 4-minute MP3 mixdown exceeds the 30-second per-file cap built for multi-file ZIP sample packs.',
    'Measure full-length MP3s right here or in BPM & Key Detector; send ≤30s / ≤8 MB loops to Batch Rename.',
  ],
] as const

export default function Mp3BpmCalculatorPage({ config, content, route }: NativeRouteProps) {
  const primaryCta = content.ctas?.find((c) => c.primary) ?? content.ctas?.[0]

  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className={s.page}>
        <HeroTool
          id="tool"
          title={content.h1}
          intro={content.heroText ? <Copy text={content.heroText} /> : undefined}
        >
          <Analyzer choose={primaryCta?.label ?? 'Choose an MP3, WAV or M4A'} />
          <p className={s.workedStrip}>
            Works on CBR and VBR MP3 files locally. Your audio bytes never leave your device, and your original MP3 stays untouched.
          </p>
          <nav aria-label="MP3 BPM workflow shortcuts" className={s.quickNav}>
            <a href="/bpm-key-detector/">Need MP3 Key &amp; Camelot too?</a>
            <a href="/batch/">Batch rename 3 MP3 loops free</a>
            <a href="/batch/#pro">Unlock 50-Loop Pro ($4.99 once)</a>
            <a href="/tap-tempo/">Tap tempo by ear</a>
            <a href="/loop-length-calculator/">Bars &amp; song length calculator</a>
          </nav>
        </HeroTool>

        <section className={`ss-section ss-band ${s.bridgeSection}`} aria-label="Batch MP3 renaming and workflow checklist">
          <Container>
            <div className={s.bridgeGrid}>
              <aside className={s.proCard} aria-labelledby="mp3-pro-bridge-title">
                <span className={s.proEyebrow}>LOCAL MP3 BATCH WORKFLOW · NO SUBSCRIPTION</span>
                <h2 id="mp3-pro-bridge-title">One MP3 checked free. Have a folder of 20 to 50 loops waiting for BPM and Key tags?</h2>
                <p>
                  Keep checking single full-length MP3 songs free right here whenever you need a quick tempo check. When you need to label a whole pack of WAV, MP3, or M4A loops (up to 30s / 8 MB each) for Splice-style folders, beatmakers, or DJ performance pads:
                </p>

                <div className={s.compareTableWrap}>
                  <table className={s.compareTable} aria-label="LoopBatch Free vs LoopBatch Pro for MP3 files">
                    <thead>
                      <tr>
                        <th scope="col">What you need</th>
                        <th scope="col">Free ($0, no account)</th>
                        <th scope="col">LoopBatch Pro ($4.99 one-time)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th scope="row">Single-file MP3/WAV/M4A BPM &amp; Key</th>
                        <td data-col="Free ($0, no account)">Full-length tracks included</td>
                        <td data-col="LoopBatch Pro ($4.99 one-time)">Full-length tracks included</td>
                      </tr>
                      <tr>
                        <th scope="row">Browser-local privacy (zero upload)</th>
                        <td data-col="Free ($0, no account)">100% local</td>
                        <td data-col="LoopBatch Pro ($4.99 one-time)">100% local</td>
                      </tr>
                      <tr>
                        <th scope="row">Batch ZIP rename limit</th>
                        <td data-col="Free ($0, no account)">Up to <strong>3 loops/batch</strong> (BPM only)</td>
                        <td data-col="LoopBatch Pro ($4.99 one-time)">Up to <strong>50 loops / 64 MB per batch</strong>, unlimited batches</td>
                      </tr>
                      <tr>
                        <th scope="row">Key &amp; Camelot tags + custom template</th>
                        <td data-col="Free ($0, no account)">Single-file preview only</td>
                        <td data-col="LoopBatch Pro ($4.99 one-time)">Editable <strong>Key + Camelot</strong> + custom <code>{'{name}_{bpm}BPM_{camelot}_{key}'}</code></td>
                      </tr>
                      <tr>
                        <th scope="row">Export output</th>
                        <td data-col="Free ($0, no account)">Byte-identical renamed ZIP</td>
                        <td data-col="LoopBatch Pro ($4.99 one-time)">Byte-identical collision-safe ZIP + <code>mapping.csv</code> manifest</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className={s.specimen} aria-label="Example LoopBatch Pro MP3 output">
                  <span className={s.specimenLabel}>Pro output inside LoopBatch-Pro.zip (byte-identical MP3 copies)</span>
                  <code>
                    Club_Top_Loop<span className={s.tokBpm}>_124BPM</span>
                    <span className={s.tokKey}>_8A_Am</span>.mp3 + <span className={s.tokCsv}>mapping.csv</span>
                  </code>
                </div>

                <div className={s.proActions}>
                  <a href="/batch/#pro" className="ss-primary">
                    Unlock 50-Loop Pro — $4.99 once
                  </a>
                  <a href="/batch/" className={s.secondaryBtn}>
                    Test 3 loops free
                  </a>
                </div>

                <p className={s.proFootnote}>
                  Zero audio uploads · One-time $4.99 payment, never a subscription ·{' '}
                  <a href="/pricing/">Compare Free vs. Pro ($4.99 once)</a> · <a href="/batch/#set-flow">Plan DJ Set-Flow →</a>
                </p>
              </aside>

              <div className={s.emailWrap}>
                <EmailReportCard sourcePath="/mp3-bpm-calculator/" cheatSheetMode />
              </div>
            </div>
          </Container>
        </section>

        {content.sections.map((section) => (
          <Section key={section.id} id={section.id} title={section.title}>
            {section.body && (
              <p>
                <Copy text={section.body} />
              </p>
            )}
            {section.steps && (
              <Points
                ordered
                items={section.steps.map(({ title, body }) => ({
                  title,
                  text: <Copy text={body} />,
                }))}
              />
            )}
            {section.id === 'mp3-accuracy-edge-cases' && (
              <div className={s.edgeTableWrap}>
                <table className={s.edgeTable} aria-labelledby={`${section.id}-title`}>
                  <thead>
                    <tr>
                      <th scope="col">MP3 quirk</th>
                      <th scope="col">Why it affects tempo checks</th>
                      <th scope="col">How to verify in LoopBatch</th>
                    </tr>
                  </thead>
                  <tbody>
                    {MP3_EDGE_CASES.map(([quirk, why, fix]) => (
                      <tr key={quirk}>
                        <th scope="row">{quirk}</th>
                        <td>{why}</td>
                        <td>{fix}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        ))}

        {content.faq && (
          <Section id="faq" title="MP3 BPM calculator FAQ" band>
            <Faq items={content.faq} />
            <nav aria-label="Related MP3 and tempo tools" className={s.relatedStrip}>
              <a href="/">Audio BPM Calculator (All Formats)</a>
              <a href="/bpm-key-detector/">BPM &amp; Key Detector</a>
              <a href="/batch/">Batch Rename (3 loops free)</a>
              <a href="/batch-bpm-analyzer-offline/">Offline DJ Batch BPM Tagger</a>
              <a href="/batch/#pro">LoopBatch Pro ($4.99 once)</a>
              <a href="/tempo-change-calculator/">Tempo Change Calculator</a>
              <a href="/loop-length-calculator/">Bars &amp; Song Length Calculator</a>
              <a href="/bpm-to-ms/">BPM to Delay &amp; Reverb</a>
              <a href="#tool">Back to MP3 BPM deck</a>
            </nav>
          </Section>
        )}

        <CalculatorLinks current={route.path} />
      </main>
      <SiteFooter config={config} />
    </>
  )
}
