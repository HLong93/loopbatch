import { SiteHeader, SiteFooter } from '../site/SiteChrome'
import { Container, Section, Faq } from '../Layout'
import { Copy } from './Copy'
import BatchTool from './BatchTool'
import OwnerTesting from './OwnerTesting'
import DjCrateTagWorkbench from './DjCrateTagWorkbench'
import { CalculatorLinks } from './CalculatorPage'
import type { NativeRouteProps } from './registry'
import {
  ARCHITECTURE_COMPARISON_ROWS,
  DJ_TAGGING_EDGE_CASES,
  PRIVACY_AUDIT_STEPS,
} from '@/lib/offline-batch-tagger'
import './batch-pricing.css'
import s from './OfflineBatchBpmPage.module.css'

export default function OfflineBatchBpmPage({ config, content, route }: NativeRouteProps) {
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className={`inside Batch ${s.page}`}>
        <section id="tool" className={`ss-section ss-band ${s.heroSection}`}>
          <Container>
            <div className={s.telemetryBar} aria-label="Offline processing guarantees">
              <span className={s.telemetryLead}>
                <i className={s.ledOk} aria-hidden="true" />
                LOCAL DSP // 0 BYTES UPLOADED
              </span>
              <span className={s.telemetryMeta}>Web Audio API + WASM MP3</span>
              <span className={s.telemetryMeta}>3 loops Free · 50 loops Pro ($4.99 once)</span>
              <a href="#zero-upload-proof" className={s.telemetryLink}>
                Verify in DevTools → Network
              </a>
            </div>

            <div className={s.heroHeader}>
              <h1>{content.h1}</h1>
              {content.heroText && (
                <p className={s.heroIntro}>
                  <Copy text={content.heroText} />
                </p>
              )}
              <nav aria-label="Offline batch workflow shortcuts" className={s.quickNav}>
                <a href="#dj-tagging-presets">DJ crate naming presets</a>
                <a href="#zero-upload-proof">10s DevTools offline proof</a>
                <a href="#pro-bridge">50-loop Pro ($4.99 once)</a>
                <a href="/mp3-bpm-calculator/">Single full-song MP3 BPM</a>
                <a href="/bpm-key-detector/">Single BPM &amp; Key</a>
              </nav>
            </div>

            <BatchTool />
            <OwnerTesting />
          </Container>
        </section>

        <section
          id="dj-tagging-presets"
          className={`ss-section ${s.workbenchSection}`}
          aria-labelledby="dj-tagging-presets-title"
        >
          <Container>
            <DjCrateTagWorkbench />
          </Container>
        </section>

        <section
          id="zero-upload-proof"
          className={`ss-section ss-band ${s.proofSection}`}
          aria-labelledby="zero-upload-proof-title"
        >
          <Container>
            <div className={s.sectionHeader}>
              <span className={s.consoleTag}>ZERO-UPLOAD AUDIT // UNRELEASED WAV &amp; MP3 SAFE</span>
              <h2 id="zero-upload-proof-title">
                How to verify your MP3 &amp; WAV files never leave your device
              </h2>
              <p className={s.sectionLead}>
                Desktop apps with silent telemetry and cloud BPM uploaders force DJs to trust a privacy checkbox. LoopBatch lets you prove zero uploads yourself in 10 seconds with DevTools Offline mode.
              </p>
            </div>

            <ol className={s.auditGrid}>
              {PRIVACY_AUDIT_STEPS.map((item) => (
                <li key={item.step} className={s.auditCard}>
                  <span className={s.auditStep}>{item.step}</span>
                  <h3>{item.title}</h3>
                  <p>{item.detail}</p>
                </li>
              ))}
            </ol>

            <div className={s.compareWrap}>
              <table className={s.compareTable} aria-label="Offline browser vs cloud uploaders vs desktop BPM apps">
                <thead>
                  <tr>
                    <th scope="col">Check</th>
                    <th scope="col" className={s.colHighlight}>
                      LoopBatch (Offline Browser)
                    </th>
                    <th scope="col">Cloud BPM Uploaders</th>
                    <th scope="col">Desktop BPM Apps</th>
                  </tr>
                </thead>
                <tbody>
                  {ARCHITECTURE_COMPARISON_ROWS.map((row) => (
                    <tr key={row.criterion}>
                      <th scope="row">{row.criterion}</th>
                      <td className={s.colHighlight}>{row.loopbatch}</td>
                      <td>{row.cloudUploader}</td>
                      <td>{row.desktopApp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Container>
        </section>

        <section
          id="pro-bridge"
          className={`ss-section ${s.bridgeSection}`}
          aria-labelledby="offline-pro-bridge-title"
        >
          <Container>
            <aside className={s.proBridgeCard}>
              <div className={s.proBridgeHead}>
                <div>
                  <span className={s.proEyebrow}>FREE 3-LOOP TRIAL → 50-LOOP PRO ($4.99 ONCE)</span>
                  <h2 id="offline-pro-bridge-title">
                    Tagging a full promo crate or sample pack? Step up to 50 loops/batch
                  </h2>
                  <p className={s.proBridgeCopy}>
                    Start with 3 WAV, MP3, or M4A loops free right above—no signup and zero uploads. When you are prepping a full DJ folder, LoopBatch Pro unlocks 50-loop batches (up to 64 MB total), editable BPM + Key + Camelot tags, and a ready-to-import <code>mapping.csv</code> manifest for a single $4.99 payment.
                  </p>
                </div>
                <div className={s.pricePill} aria-label="LoopBatch Pro one-time price">
                  <strong>$4.99</strong>
                  <span>one-time · no subscription</span>
                </div>
              </div>

              <div className={s.rackMeter} aria-label="Batch capacity comparison: 3 loops free vs 50 loops Pro">
                <div className={s.rackRow}>
                  <span className={s.rackLabel}>Free</span>
                  <span className={s.rackTrack}>
                    <span className={s.rackFillFree} />
                  </span>
                  <span className={s.rackVal}>3 loops · BPM ZIP</span>
                </div>
                <div className={`${s.rackRow} ${s.rackRowPro}`}>
                  <span className={s.rackLabel}>Pro</span>
                  <span className={s.rackTrack}>
                    <span className={s.rackFillPro} />
                  </span>
                  <span className={s.rackVal}>50 loops · 64 MB · Key + CSV</span>
                </div>
              </div>

              <div className={s.tierGrid}>
                <div className={s.tierCard}>
                  <strong>Free · $0 forever</strong>
                  <ul>
                    <li>Up to 3 WAV, MP3, or M4A loops per batch (≤ 8 MB &amp; ≤ 30s each)</li>
                    <li>100% browser-local Web Audio + WASM MP3 BPM detection</li>
                    <li>Collision-safe ZIP download, half/double BPM check, zero uploads</li>
                  </ul>
                </div>
                <div className={`${s.tierCard} ${s.tierCardPro}`}>
                  <strong>LoopBatch Pro · $4.99 one-time</strong>
                  <ul>
                    <li>Up to 50 loops &amp; 64 MB total per batch (16× Free capacity)</li>
                    <li>Editable BPM + Musical Key + Camelot codes (<code>8A_Am</code>)</li>
                    <li><code>mapping.csv</code> manifest inside every ZIP · restore anytime with Google</li>
                  </ul>
                </div>
              </div>

              <div className={s.proActions}>
                <a href="/batch/#pro" className="ss-primary">
                  Unlock 50-Loop Pro — $4.99 once
                </a>
                <a href="/batch/" className={s.secondaryBtn}>
                  Open full Batch Rename studio
                </a>
                <a href="/audio-batch-splitter/" className={s.secondaryBtn}>
                  Split 50+ file folders
                </a>
              </div>

              <p className={s.proFootnote}>
                Byte-identical audio copies · no recurring charges · <a href="/pricing/">Compare Free vs. Pro</a> ·{' '}
                <a href="/vs-mixed-in-key/">LoopBatch vs. Mixed In Key</a> ·{' '}
                <a href="/vs-openkeyscan/">LoopBatch vs. OpenKeyScan</a> ·{' '}
                <a href="/vs-tunebat/">LoopBatch vs. Tunebat</a>
              </p>
            </aside>
          </Container>
        </section>

        <Section
          id="dj-tagging-edge-cases"
          title="Five DJ file-tagging quirks to check before loading a USB"
          band
        >
          <p>
            Batch-renaming DJ loops is fast when your browser decodes locally, yet five format and metadata details still trip up unprepared crates. Review these before moving renamed ZIP files into Rekordbox, Serato, or Traktor.
          </p>
          <div className={s.edgeTableWrap}>
            <table className={s.edgeTable}>
              <thead>
                <tr>
                  <th scope="col">DJ tagging quirk</th>
                  <th scope="col">Why libraries show the wrong value</th>
                  <th scope="col">How LoopBatch handles it</th>
                </tr>
              </thead>
              <tbody>
                {DJ_TAGGING_EDGE_CASES.map(([quirk, why, fix]) => (
                  <tr key={quirk}>
                    <th scope="row">{quirk}</th>
                    <td>{why}</td>
                    <td>{fix}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        {content.faq && (
          <Section id="faq" title="Offline batch BPM analyzer FAQ">
            <Faq items={content.faq} />
            <nav aria-label="Related DJ and batch audio tools" className={s.relatedStrip}>
              <a href="/batch/">Batch Rename (3 loops free)</a>
              <a href="/batch/#pro">LoopBatch Pro ($4.99 once)</a>
              <a href="/mp3-bpm-calculator/">MP3 BPM Calculator</a>
              <a href="/bpm-key-detector/">BPM &amp; Key Detector</a>
              <a href="/audio-batch-splitter/">Audio Batch Size Planner</a>
              <a href="/sample-pack-naming-validator/">Sample Pack Naming Validator</a>
              <a href="/dj-transition-planner/">DJ Transition Planner</a>
              <a href="/vs-openkeyscan/">LoopBatch vs. OpenKeyScan</a>
              <a href="/tunebat-vs-mixed-in-key/">Tunebat vs. Mixed In Key</a>
              <a href="#tool">Back to offline batch deck</a>
            </nav>
          </Section>
        )}

        <CalculatorLinks current={route.path} />
      </main>
      <SiteFooter config={config} />
    </>
  )
}
