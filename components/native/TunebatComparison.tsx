import { Faq } from '../Layout'
import { SiteFooter, SiteHeader } from '../site/SiteChrome'
import { Copy } from './Copy'
import TunebatWorkflowPreview from './TunebatWorkflowPreview'
import type { NativeRouteProps } from './registry'
import styles from './TunebatComparison.module.css'

const MIGRATION_STEPS = [
  {
    step: 'STEP 01',
    title: 'Drop your short loops locally',
    body: 'Open [Batch Rename](/batch/) with 3 WAV, MP3, or M4A loops (up to 8 MB and 30s each). Everything decodes inside your browser tab with no audio upload.',
  },
  {
    step: 'STEP 02',
    title: 'Listen for half-time & double-time',
    body: 'Audition flagged takes against the click, apply ½× or 2× (or type an exact BPM), and optionally check single-loop key & Camelot in the [BPM & Key Detector](/bpm-key-detector/).',
  },
  {
    step: 'STEP 03',
    title: 'Deliver a collision-safe ZIP',
    body: 'Download byte-identical renamed copies in LoopBatch.zip. Need up to 50 loops (64 MB/batch), Key/Camelot tokens, and mapping.csv? Pro is $4.99 once. Audit big folders first with [Sample Pack Validator](/sample-pack-validator/).',
  },
] as const

export default function TunebatComparison({ config, content, route }: NativeRouteProps) {
  const primaryCta = content.ctas?.find((c) => c.primary) ?? content.ctas?.[0]
  const secondaryCta = content.ctas?.find((c) => !c.primary && c !== primaryCta) ?? content.ctas?.[1]

  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className={styles.page}>
        <article className={styles.article}>
          <header className={styles.hero}>
            <span className={styles.heroKicker}>Honest comparison · Battlecard 06 workflow guide</span>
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
            <nav className={styles.heroAnchors} aria-label="Jump to section">
              <a href="#preview">Before/After Preview</a>
              <a href="#comparison">Side-by-side table</a>
              <a href="#when-to-choose">Switch vs. stay</a>
              <a href="#migrate">3-step handoff</a>
              <a href="#faq">FAQ</a>
            </nav>
          </header>

          <section id="preview" className={styles.section} aria-labelledby="preview-title">
            <h2 id="preview-title">After you know the BPM, how do you deliver the whole pack?</h2>
            <p>
              Tunebat’s Standard analyzer already runs locally in your browser. Where producers switch is the step
              immediately after detection: fixing half-time readings across several loops, preventing duplicate filename
              collisions, and handing a collaborator a clean ZIP with matching audio bytes.
            </p>
            <TunebatWorkflowPreview />
          </section>

          {content.sections.map(({ id, title, body, table, items }) => (
            <section key={id} id={id} className={styles.section} aria-labelledby={`${id}-title`}>
              <h2 id={`${id}-title`}>{title}</h2>
              <p className={id === 'faq' ? styles.disclosure : undefined}>
                <Copy text={body} />
              </p>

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

              {items && (
                <div className={styles.decisionGrid}>
                  {items.map((item, idx) => (
                    <div
                      key={item.title}
                      className={`${styles.decisionCard} ${idx === 0 ? styles.decisionSwitch : ''}`}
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

              {id === 'migrate' && (
                <ol className={styles.stepsList}>
                  {MIGRATION_STEPS.map((item) => (
                    <li key={item.step} className={styles.stepCard}>
                      <span className={styles.stepNumber}>{item.step}</span>
                      <h3>{item.title}</h3>
                      <p>
                        <Copy text={item.body} />
                      </p>
                    </li>
                  ))}
                </ol>
              )}

              {id === 'faq' && (
                <>
                  <Faq items={content.faq ?? []} />
                  <nav className={styles.relatedNav} aria-label="Related LoopBatch links">
                    <a href="/batch/">Batch Rename (3 loops free)</a>
                    <a href="/bpm-key-detector/">BPM &amp; Key Detector</a>
                    <a href="/sample-pack-validator/">Sample Pack Validator</a>
                    <a href="/guides/ableton-auto-detect-bpm/">Ableton Auto-Detect BPM</a>
                    <a href="/vs-mixed-in-key/">LoopBatch vs Mixed In Key</a>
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
