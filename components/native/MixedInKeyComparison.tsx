import { Faq } from '../Layout'
import { SiteFooter, SiteHeader } from '../site/SiteChrome'
import { Copy } from './Copy'
import type { NativeRouteProps } from './registry'
import './comparison.css'

// An illustrative handoff, not a claim about detection accuracy.
function ExampleSheet() {
  return <figure className="example-sheet">
    <figcaption>LoopBatch Pro <span>Example ZIP + CSV output</span></figcaption>
    <div className="example-sheet-wave">
      <svg viewBox="0 0 320 52" aria-hidden="true">
        {[46,32,18,12,8,5,4,3,21,11,7,4,9,5,3,2,38,26,12,7,17,8,5,3,25,15,7,5,4,3,5,4,48,28,19,12,7,5,4,3,20,14,8,4,12,6,4,3,41,27,15,8,16,9,7,4,28,12,7,6,4,3,2,3].map((height, i) =>
          <rect key={i} x={i * 5 + 1} y={26 - height / 2} width="3" height={height} rx="1" fill={i % 16 < 3 ? '#ff5a1f' : i % 8 < 2 ? '#fbbf24' : '#64748b'} />)}
      </svg>
    </div>
    <table>
      <thead><tr><th scope="col">Renamed copy</th><th scope="col">BPM</th><th scope="col">Key / Camelot</th></tr></thead>
      <tbody>
        <tr><td>Break_120BPM_8A_Am.wav</td><td>120</td><td>8A · Am</td></tr>
        <tr><td>Keys_07_92BPM_4A_Fm.wav</td><td>92</td><td>4A · Fm</td></tr>
        <tr><td>Bass_14_124BPM_11A_F#m.wav</td><td>124</td><td>11A · F#m</td></tr>
      </tbody>
    </table>
  </figure>
}

export default function MixedInKeyComparison({ config, content, route }: NativeRouteProps) {
  const [batch, pricing] = content.ctas
  return <>
    <SiteHeader config={config} route={route} />
    <main id="main" className="comparison">
      <article>
        <div className="comparison-intro">
          <div>
            <h1>{content.h1}</h1>
            <p>{content.heroText}</p>
            <div className="comparison-actions">
              <a className="ss-primary" href={batch.href}>{batch.label}</a>
              <a className="comparison-price" href={pricing.href}>{pricing.label}</a>
            </div>
          </div>
          <ExampleSheet />
        </div>
        {content.sections.map(({ id, title, body, table, items }) => <section key={id} id={id} aria-labelledby={`${id}-title`}>
          <h2 id={`${id}-title`}>{title}</h2>
          <p><Copy text={body} /></p>
          {id === 'faq' && <>
            <Faq items={content.faq ?? []} />
            <div className="comparison-faq-cta">
              <a className="ss-primary" href={batch.href}>{batch.label}</a>
              <a className="comparison-price" href="/vs-openkeyscan/">Compare vs OpenKeyScan &amp; KeyFinder</a>
              <a className="comparison-price" href="/vs-tunebat/">Compare LoopBatch vs Tunebat</a>
              <a className="comparison-price" href="/tunebat-vs-mixed-in-key/">Tunebat vs Mixed In Key Guide</a>
            </div>
          </>}
          {table && <div className="workflow-table-wrap"><table className="workflow-table" aria-labelledby={`${id}-title`}>
            <thead><tr>{table.columns.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{table.rows.map(({ cells: [label, ...values] }) => <tr key={label}>
              <th scope="row">{label}</th>
              {values.map((text, i) => <td key={table.columns[i + 1]} data-label={table.columns[i + 1]}><Copy text={text} /></td>)}
            </tr>)}</tbody>
          </table></div>}
          {items && <div className="workflow-examples">{items.map(item => <div key={item.title} className="workflow-card">
            <h3>{item.title}</h3><p><Copy text={item.body} /></p>
          </div>)}</div>}
        </section>)}
      </article>
    </main>
    <SiteFooter config={config} />
  </>
}
