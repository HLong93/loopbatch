import { Faq } from '../Layout';
import { SiteFooter, SiteHeader } from '../site/SiteChrome';
import type { NativeRouteProps } from './registry';
import styles from './Beatmakers.module.css';

function PackExample() {
  return <figure className={styles.example}>
    <figcaption><span>Pro export example</span><span className={styles.exampleTag}>ZIP + CSV</span></figcaption>
    <div className={styles.oledScreen}>
      <div className={styles.source}>Keys_07.wav</div>
      <svg viewBox="0 0 400 80" width="400" height="80" aria-hidden="true">
        {[0, 100, 200, 300].map((x, beat) => <g key={x} transform={`translate(${x},0)`}>
          <path d="M0 0v80" stroke="#252c3b" />
          {[16, 32, 27, 22, 24, 15, 17, 12, 9, 6, 8, 4, 13, 22, 19, 18, 11, 13, 9, 6, 8, 5, 3, 2].map((h, i) => {
            const height = h * [1, .68, .94, .48][beat];
            return <rect key={i} x={i * 4 + 3} y={40 - height} width="2.5" height={height * 2} rx="1" fill={i < 3 ? '#fbbf24' : '#ff5a1f'} />;
          })}
        </g>)}
      </svg>
    </div>
    <div className={styles.filename}>Keys_07_<b>92BPM</b>_<b>8A</b>_<b>Am</b>.wav</div>
    <dl>
      <div><dt>Tempo</dt><dd>92 BPM</dd></div>
      <div><dt>Camelot</dt><dd>8A</dd></div>
      <div><dt>Key</dt><dd>A minor</dd></div>
    </dl>
  </figure>;
}

export default function BeatmakersPage({ config, content, route }: NativeRouteProps) {
  const [batch, pricing] = content.ctas;
  const [workflow] = content.sections;
  return <>
    <SiteHeader config={config} route={route} />
    <main id="main" className={`inside ${styles.page}`}>
      <div className={styles.lead}>
        <div>
          <h1>{content.h1}</h1>
          <p>{content.heroText}</p>
          <div className={styles.actions}>
            <a href={batch.href} className="ss-primary" data-shipsite-cta="">{batch.label}</a>
            <a href={pricing.href} className="ss-secondary">{pricing.label}</a>
          </div>
          <small>Free: up to 3 loops/batch (BPM + ZIP). Pro: $4.99 once for 50 loops, Key/Camelot &amp; CSV.</small>
        </div>
        <PackExample />
      </div>
      <section id={workflow.id}>
        <h2>{workflow.title}</h2>
        <ol className={styles.steps}>
          {workflow.steps?.map((step, index) => <li key={step.title}>
            <h3><span aria-hidden="true">{index + 1}.</span> {step.title}</h3>
            <p>{step.body}</p>
          </li>)}
        </ol>
        <p className={styles.dawNote}>Drag the copies into FL Studio or import them into Rekordbox or Serato. Keep the CSV with the pack as a reference.</p>
      </section>
      <section className={styles.faq}>
        <h2>Sample pack questions</h2>
        <Faq items={content.faq ?? []} />
        <div className={styles.actions}>
          <a className="ss-primary" href={batch.href} data-shipsite-cta="">Open Batch Rename</a>
          <a className="ss-secondary" href="/help/#batch-limits">Check batch limits</a>
        </div>
      </section>
    </main>
    <SiteFooter config={config} />
  </>;
}
