import { Fragment } from 'react'
import { Faq } from '../Layout'
import { SiteFooter, SiteHeader } from '../site/SiteChrome'
import { Copy } from './Copy'
import EmailReportCard from './EmailReportCard'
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
            <span className={styles.heroKicker}>Honest comparison · Workflow guide</span>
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
              <a href="#pro-bridge">$4.99 Pro &amp; DJ Checklist</a>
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
            <Fragment key={id}>
              <section id={id} className={styles.section} aria-labelledby={`${id}-title`}>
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
                      <a href="/batch/#pro">LoopBatch Pro ($4.99 once)</a>
                      <a href="/bpm-key-detector/">BPM &amp; Key Detector</a>
                      <a href="/sample-pack-validator/">Sample Pack Validator</a>
                      <a href="/audio-batch-splitter/">Audio Batch Size Planner</a>
                      <a href="/guides/ableton-auto-detect-bpm/">Ableton Auto-Detect BPM</a>
                      <a href="/vs-mixed-in-key/">LoopBatch vs Mixed In Key</a>
                      <a href="/vs-openkeyscan/">LoopBatch vs OpenKeyScan</a>
                      <a href="/tunebat-vs-mixed-in-key/">Tunebat vs Mixed In Key</a>
                      <a href="/pricing/">Pricing ($4.99 once)</a>
                    </nav>
                  </>
                )}
              </section>

              {id === 'comparison' && (
                <section id="pro-bridge" className={styles.section} aria-labelledby="pro-bridge-title">
                  <div className={styles.conversionBridge}>
                    <aside className={styles.proBridgeCard} aria-labelledby="pro-bridge-title">
                      <span className={styles.proBridgeKicker}>
                        FREE CORE TOOLS VS $4.99 ONE-TIME PRO
                      </span>
                      <h2 id="pro-bridge-title" className={styles.proBridgeTitle}>
                        Start with 3 loops free — unlock 50-loop packs for $4.99 once
                      </h2>
                      <ul className={styles.proBridgeList}>
                        <li>
                          <strong>Free ($0 forever):</strong> Core BPM &amp; Key tools (
                          <a href="/bpm-key-detector/">BPM &amp; Key Detector</a>,{' '}
                          <a href="/tap-tempo/">Tap Tempo</a>) plus 3-loop local batch ZIP (BPM-only filenames, no
                          account).
                        </li>
                        <li>
                          <strong>LoopBatch Pro ($4.99 once, no subscription):</strong> Up to{' '}
                          <strong>50 loops &amp; 64 MB per batch</strong>, editable{' '}
                          <strong>BPM + Musical Key + Camelot</strong> templates for Rekordbox/Serato/DAW folders,
                          collision-safe byte-identical ZIP, and formula-safe <code>mapping.csv</code> manifest. 100%
                          browser-local (zero audio uploads).
                        </li>
                      </ul>
                      <div className={styles.proBridgeSpecimen} aria-label="Sample Pro output filename and CSV">
                        <span className={styles.proBridgeSpecimenLabel}>
                          Example Pro output inside LoopBatch-Pro.zip
                        </span>
                        <code className={styles.proBridgeCode}>
                          Midnight_Groove_<span className={styles.tokBpm}>124BPM</span>_
                          <span className={styles.tokKey}>8A_Am</span>.wav
                        </code>
                        <span className={styles.proBridgeSpecimenMeta}>
                          Plus <code className={styles.tokCsv}>mapping.csv</code> (Original, Exported, BPM, Key,
                          Camelot)
                        </span>
                      </div>
                      <div className={styles.proBridgeActions}>
                        <a
                          className="ss-primary"
                          href="/batch/#pro"
                          data-vs-tunebat-pro-cta="true"
                        >
                          Unlock 50-Loop Pro — $4.99 once
                        </a>
                        <a className={styles.ctaSecondary} href="/batch/">
                          Try 3 loops free first
                        </a>
                      </div>
                      <p className={styles.proBridgeFootnote}>
                        Free core tools &amp; 3-loop batch · $4.99 one-time Pro for 50 loops/batch &amp; CSV manifest
                        · <a href="/pricing/">Compare Free vs. Pro</a> ·{' '}
                        <a href="/bpm-key-detector/">Single-loop BPM &amp; Key</a>
                      </p>
                    </aside>

                    <div className={styles.emailBridgeWrap}>
                      <EmailReportCard
                        sourcePath="/vs-tunebat/"
                        cheatSheetMode
                        tag="FREE DJ BATCH WORKFLOW CHECKLIST"
                        heading="Get the DJ & Producer Batch Naming Checklist"
                        intro="Email yourself the 3-step browser-local workflow for half-time checks, Rekordbox/Serato/DAW filename templates, and 50-loop mapping.csv QA."
                        submitLabel="Email me the checklist"
                      />
                    </div>
                  </div>
                </section>
              )}
            </Fragment>
          ))}
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  )
}
