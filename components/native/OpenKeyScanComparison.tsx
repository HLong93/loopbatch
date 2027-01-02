import { Faq } from '../Layout'
import { SiteFooter, SiteHeader } from '../site/SiteChrome'
import { Copy } from './Copy'
import type { NativeRouteProps } from './registry'
import './comparison.css'
import styles from './OpenKeyScanComparison.module.css'

function ZeroOverwriteRack() {
  return (
    <figure className={styles.rackSpecimen} aria-label="LoopBatch vs desktop key taggers workflow overview">
      <figcaption className={styles.rackHead}>
        <strong>Desktop Taggers vs. Browser Loop Packs</strong>
        <span className={styles.rackSafeBadge}>0 source files modified</span>
      </figcaption>
      <div className={styles.rackRows}>
        <div className={styles.rackRow}>
          <div className={styles.rackRowHead}>
            <span className={styles.rackTool}>OpenKeyScan</span>
            <span className={styles.rackTag}>Free · Desktop</span>
          </div>
          <span className={styles.rackDetail}>
            Offline ID3 / Vorbis / MP4 key tagging for full-length DJ crates
          </span>
        </div>
        <div className={styles.rackRow}>
          <div className={styles.rackRowHead}>
            <span className={styles.rackTool}>KeyFinder / Mixxx</span>
            <span className={styles.rackTag}>Free · Desktop</span>
          </div>
          <span className={styles.rackDetail}>
            Mac App Store key engine, or libkeyfinder built into Mixxx 2.3+
          </span>
        </div>
        <div className={`${styles.rackRow} ${styles.rackRowAccent}`}>
          <div className={styles.rackRowHead}>
            <span className={styles.rackTool}>LoopBatch</span>
            <span className={styles.rackTag}>Free / $4.99 once</span>
          </div>
          <span className={styles.rackDetail}>
            Browser-local BPM (½×/2×) + Key/Camelot filenames, byte-identical ZIP + mapping.csv
          </span>
        </div>
      </div>
      <pre className={styles.rackManifest}>
        {`break_take_04.wav  (62 → 2× 124 BPM · untouched)\n→ break_take_04_124BPM_8A_Am.wav + mapping.csv`}
      </pre>
    </figure>
  )
}

export default function OpenKeyScanComparison({ config, content, route }: NativeRouteProps) {
  const primaryCta = content.ctas?.find((c) => c.primary) ?? content.ctas?.[0]
  const secondaryCta = content.ctas?.find((c) => !c.primary && c !== primaryCta) ?? content.ctas?.[1]

  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className={`comparison ${styles.page}`}>
        <article className={styles.article}>
          <div className={styles.hero}>
            <div className={styles.heroCopy}>
              <h1>{content.h1}</h1>
              <p className={styles.heroLead}>{content.heroText}</p>
              <div className="comparison-actions">
                {primaryCta && (
                  <a className="ss-primary" href={primaryCta.href}>
                    {primaryCta.label}
                  </a>
                )}
                {secondaryCta && (
                  <a className="comparison-price" href={secondaryCta.href}>
                    {secondaryCta.label}
                  </a>
                )}
              </div>
              <p className={styles.heroTrust}>
                100% browser-local Web Audio—zero audio uploads, zero desktop install. Unused Pro unlocks include a{' '}
                <a href="/refund/">14-day refund window</a>.
              </p>
            </div>
            <ZeroOverwriteRack />
          </div>

          {content.sections.map(({ id, title, body, table, items }) => {
            const isComparison = id === 'comparison'
            const isHandoff = id === 'handoff-example'
            return (
              <section key={id} id={id} aria-labelledby={`${id}-title`}>
                <h2 id={`${id}-title`}>{title}</h2>
                <p>
                  <Copy text={body} />
                </p>

                {id === 'verdict' && (
                  <div className={styles.verdictStrip} aria-label="LoopBatch quick specifications">
                    <div className={styles.verdictCell}>
                      <strong>Free · 3 loops / batch</strong>
                      <span>BPM detection, ½×/2× auditioning &amp; single-loop BPM + Key Detector</span>
                    </div>
                    <div className={`${styles.verdictCell} ${styles.verdictCellAccent}`}>
                      <strong>Pro · $4.99 USD one-time</strong>
                      <span>50 loops / 64 MB per batch, editable Key &amp; Camelot tokens, unlimited batches</span>
                    </div>
                    <div className={styles.verdictCell}>
                      <strong>Zero-overwrite handoff</strong>
                      <span>Byte-identical renamed copies in a fresh ZIP plus formula-safe mapping.csv</span>
                    </div>
                  </div>
                )}

                {table && (
                  <div className={styles.wideTableWrap}>
                    <table
                      className={`${styles.wideTable} ${
                        isComparison ? styles.compareTable : isHandoff ? styles.handoffTable : ''
                      }`}
                      aria-labelledby={`${id}-title`}
                    >
                      <thead>
                        <tr>
                          {table.columns.map((label) => (
                            <th key={label} scope="col">
                              {label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {table.rows.map(({ cells: [label, ...values] }) => (
                          <tr key={label}>
                            <th scope="row">{label}</th>
                            {values.map((text, i) => (
                              <td key={table.columns[i + 1]} data-label={table.columns[i + 1]}>
                                <Copy text={text} />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {items && (
                  <div className={styles.splitGrid}>
                    {items.map((item, idx) => (
                      <div
                        key={item.title}
                        className={`${styles.splitCard} ${idx === 2 ? styles.splitCardAccent : ''}`}
                      >
                        <h3>{item.title}</h3>
                        <p>
                          <Copy text={item.body} />
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {id === 'faq' && (
                  <>
                    <Faq items={content.faq ?? []} />
                    <div className={styles.closingBand}>
                      <div className={styles.closingCopy}>
                        <h3>Keep your master files untouched — test 3 loops free in your browser</h3>
                        <p>
                          Audition ½×/2× tempo flips, edit Key and Camelot labels, and export clean renamed copies
                          without installing desktop software.
                        </p>
                        <p className={styles.closingRestore}>
                          Sign in with Google at checkout so you can restore Pro on any device anytime.
                        </p>
                      </div>
                      <div className={styles.closingActions}>
                        {primaryCta && (
                          <a className="ss-primary" href={primaryCta.href}>
                            {primaryCta.label}
                          </a>
                        )}
                        <a className="comparison-price" href="/pricing/">
                          Unlock 50-Loop Pro — $4.99 once
                        </a>
                        <a className="comparison-price" href="/bpm-key-detector/">
                          Check 1 loop BPM &amp; Key free
                        </a>
                      </div>
                    </div>
                    <nav className={styles.relatedNav} aria-label="Related LoopBatch comparisons and tools">
                      <a href="/vs-mixed-in-key/">LoopBatch vs Mixed In Key</a>
                      <a href="/vs-tunebat/">LoopBatch vs Tunebat</a>
                      <a href="/tunebat-vs-mixed-in-key/">Tunebat vs Mixed In Key</a>
                      <a href="/batch-bpm-analyzer-offline/">Offline Batch BPM Analyzer</a>
                      <a href="/daw-bpm-batch-rename-guide/">DAW Batch Rename Guide</a>
                      <a href="/sample-pack-validator/">Sample Pack Validator</a>
                      <a href="/camelot-wheel-key-chart/">Camelot Wheel Key Chart</a>
                      <a href="/half-time-double-time-bpm/">Half-Time &amp; Double-Time BPM</a>
                      <a href="/methodology/">Methodology</a>
                      <a href="/pricing/">Pricing ($4.99 once)</a>
                    </nav>
                  </>
                )}
              </section>
            )
          })}
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  )
}
