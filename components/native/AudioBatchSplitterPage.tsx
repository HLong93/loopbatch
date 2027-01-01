import { Faq } from '../Layout'
import { SiteFooter, SiteHeader } from '../site/SiteChrome'
import { Copy } from './Copy'
import AudioBatchSplitterTool from './AudioBatchSplitterTool'
import type { NativeRouteProps } from './registry'
import styles from './AudioBatchSplitter.module.css'

export default function AudioBatchSplitterPage({ config, content, route }: NativeRouteProps) {
  const primaryCta = content.ctas?.find((c) => c.primary) ?? content.ctas?.[0]
  const secondaryCta = content.ctas?.find((c) => !c.primary && c !== primaryCta) ?? content.ctas?.[1]

  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className={styles.page}>
        <article className={styles.article}>
          <header className={styles.hero}>
            <span className={styles.heroKicker}>Local batch planner · Zero uploads</span>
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
              <a href="#planner">Interactive planner</a>
              <a href="#how-it-works">How splitting works</a>
              <a href="#limits">Free vs Pro limits</a>
              <a href="#honesty">What it does not do</a>
              <a href="#faq">FAQ</a>
            </nav>
          </header>

          <section id="planner" className={styles.section} aria-labelledby="planner-title">
            <h2 id="planner-title">Plan your sample pack before batch renaming</h2>
            <p>
              Drop local audio files, add custom sizes manually, or switch between synthetic sample packs below. Every
              file stays in your original order and is checked strictly against LoopBatch’s real per-file and per-batch
              limits.
            </p>
            <AudioBatchSplitterTool />
          </section>

          {content.sections.map(({ id, title, body, table, items }) => (
            <section key={id} id={id} className={styles.section} aria-labelledby={`${id}-title`}>
              <h2 id={`${id}-title`}>{title}</h2>
              {body && (
                <p>
                  <Copy text={body} />
                </p>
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

              {items && (
                <div className={styles.cardGrid}>
                  {items.map((item) => (
                    <div key={item.title} className={styles.infoCard}>
                      <h3>{item.title}</h3>
                      <p>
                        <Copy text={item.body} />
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}

          {content.faq && (
            <section id="faq" className={styles.section} aria-labelledby="faq-title">
              <h2 id="faq-title">Frequently asked questions</h2>
              <Faq items={content.faq} />
            </section>
          )}

          <nav className={styles.relatedNav} aria-label="Related batch and sample pack tools">
            <span className={styles.relatedLabel}>Next steps &amp; related tools:</span>
            <div className={styles.relatedLinks}>
              <a className={styles.chipLink} href="/batch/">Batch Rename (3 free)</a>
              <a className={styles.chipLink} href="/pricing/">Free vs Pro ($4.99 once)</a>
              <a className={styles.chipLink} href="/sample-pack-validator/">Sample Pack Validator</a>
              <a className={styles.chipLink} href="/audio-file-size-calculator/">Audio File Size Calculator</a>
              <a className={styles.chipLink} href="/bpm-key-detector/">BPM &amp; Key Detector</a>
            </div>
          </nav>
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  )
}
