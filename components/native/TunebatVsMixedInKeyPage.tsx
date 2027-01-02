import { Faq } from '../Layout'
import { SiteFooter, SiteHeader } from '../site/SiteChrome'
import { Copy } from './Copy'
import type { NativeRouteProps } from './registry'
import styles from './TunebatVsMixedInKey.module.css'

function ThreeWayRack() {
  return (
    <figure className={styles.rackSpecimen}>
      <div className={styles.rackHead}>
        <strong>3-Way Job Router</strong>
        <span className={styles.rackBadge}>100% browser-local ZIP</span>
      </div>
      <div className={styles.rackRows}>
        <div className={styles.rackRow}>
          <div className={styles.rackRowHead}>
            <span className={styles.rackTool}>Tunebat</span>
            <span className={styles.rackPrice}>Free / $7.99 mo</span>
          </div>
          <span className={styles.rackDetail}>Released-song lookups &amp; single-track web analysis</span>
        </div>
        <div className={styles.rackRow}>
          <div className={styles.rackRowHead}>
            <span className={styles.rackTool}>Mixed In Key</span>
            <span className={styles.rackPrice}>Paid desktop</span>
          </div>
          <span className={styles.rackDetail}>Full DJ library cue points, Energy Levels &amp; Rekordbox sync</span>
        </div>
        <div className={`${styles.rackRow} ${styles.rackRowHighlight}`}>
          <div className={styles.rackRowHead}>
            <span className={styles.rackTool}>LoopBatch</span>
            <span className={styles.rackPrice}>Free / $4.99 once</span>
          </div>
          <span className={styles.rackDetail}>
            Zero-upload batch BPM/Key fixes, collision-safe ZIP + mapping.csv
          </span>
        </div>
      </div>
      <pre className={styles.rackManifest}>
        {`Chord_A.wav  (64 → ×2 128 BPM)\n→ Chord_A_128BPM_11A_F#m.wav + mapping.csv`}
      </pre>
    </figure>
  )
}

export default function TunebatVsMixedInKeyPage({ config, content, route }: NativeRouteProps) {
  const primaryCta = content.ctas?.find((c) => c.primary) ?? content.ctas?.[0]
  const secondaryCta = content.ctas?.find((c) => !c.primary && c !== primaryCta) ?? content.ctas?.[1]

  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className={styles.page}>
        <article className={styles.article}>
          <header className={styles.hero}>
            <div className={styles.heroCopy}>
              <span className={styles.heroKicker}>Independent 3-way workflow guide by LoopBatch</span>
              <h1>{content.h1}</h1>
              <p className={styles.heroLead}>{content.heroText}</p>
              <div className={styles.heroActions}>
                {primaryCta && (
                  <a className="ss-primary" href={primaryCta.href}>
                    {primaryCta.label}
                  </a>
                )}
                {secondaryCta && (
                  <a className={styles.ctaSecondary} href={secondaryCta.href}>
                    {secondaryCta.label}
                  </a>
                )}
              </div>
              <p className={styles.microTrust}>
                100% browser-local — your audio never uploads. Core calculators &amp; 3 loops/batch free; Pro $4.99 once
                for up to 50 loops/batch.
              </p>
            </div>
            <ThreeWayRack />
          </header>

          {content.sections.map(({ id, title, body, table, items, steps }) => (
            <section key={id} id={id} className={styles.section} aria-labelledby={`${id}-title`}>
              <h2 id={`${id}-title`}>{title}</h2>
              <p className={id === 'faq' ? styles.disclosure : undefined}>
                <Copy text={body} />
              </p>

              {id === 'jobs' && items && (
                <div className={styles.jobsGrid}>
                  {items.map((item, idx) => (
                    <div key={item.title} className={`${styles.jobCard} ${idx === 2 ? styles.jobCardAccent : ''}`}>
                      <h3>{item.title}</h3>
                      <p>
                        <Copy text={item.body} />
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {table && (
                <div className={styles.tableWrap}>
                  <table className={styles.table} aria-labelledby={`${id}-title`}>
                    <thead>
                      <tr>
                        {table.columns.map((col) => (
                          <th key={col} scope="col">
                            {col}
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

              {steps && (
                <ol className={styles.stepsList}>
                  {steps.map((step, idx) => (
                    <li key={step.title} className={styles.stepCard}>
                      <span className={styles.stepNumber}>{`STEP 0${idx + 1}`}</span>
                      <h3>{step.title}</h3>
                      <p>
                        <Copy text={step.body} />
                      </p>
                    </li>
                  ))}
                </ol>
              )}

              {id === 'which-to-pick' && items && (
                <div className={styles.decisionGrid}>
                  {items.map((item, idx) => (
                    <div
                      key={item.title}
                      className={`${styles.decisionCard} ${idx === 2 ? styles.decisionHighlight : ''}`}
                    >
                      <h3>{item.title}</h3>
                      <ul className={styles.decisionList}>
                        {item.body
                          .split('\n')
                          .map((line) => line.trim())
                          .filter(Boolean)
                          .map((line) => (
                            <li key={line}>
                              <Copy text={line} />
                            </li>
                          ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}

              {id === 'faq' && (
                <>
                  <Faq items={content.faq ?? []} />
                  <div className={styles.closingBand}>
                    <div>
                      <h3>Test Three Loops Free — Upgrade Only When You’re Shipping a Full Pack</h3>
                      <p>
                        Zero audio uploads. Zero subscriptions. Verify tempos, fix half-time readings, and export a
                        clean ZIP right in your browser.
                      </p>
                    </div>
                    <div className={styles.closingActions}>
                      <a className="ss-primary" href="/batch/">
                        Try Free Batch Rename (3 Loops)
                      </a>
                      <a className={styles.ctaSecondary} href="/pricing/">
                        See LoopBatch Pro ($4.99 Once)
                      </a>
                    </div>
                  </div>
                  <nav className={styles.relatedNav} aria-label="Related LoopBatch guides">
                    <a href="/vs-tunebat/">LoopBatch vs Tunebat</a>
                    <a href="/vs-mixed-in-key/">LoopBatch vs Mixed In Key</a>
                    <a href="/vs-openkeyscan/">LoopBatch vs OpenKeyScan</a>
                    <a href="/bpm-key-detector/">BPM &amp; Key Detector</a>
                    <a href="/tempo-change-calculator/">Tempo Change Calculator</a>
                    <a href="/sample-pack-validator/">Sample Pack Validator</a>
                    <a href="/pricing/">Pricing ($4.99 once)</a>
                  </nav>
                </>
              )}
            </section>
          ))}
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  )
}
