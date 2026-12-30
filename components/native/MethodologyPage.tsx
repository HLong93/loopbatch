import { Points, Section } from '../Layout'
import { SiteHeader, SiteFooter } from '../site/SiteChrome'
import { Copy } from './Copy'
import type { NativeRouteProps } from './registry'

export default function MethodologyPage({ config, content, route }: NativeRouteProps) {
  return <>
    <SiteHeader config={config} route={route} />
    <main id="main" className="inside methodology">
      <Section id="top" title={content.h1} level={1} band>
        <p>{content.heroText}</p>
        <p>By <a href="/">LoopBatch</a>{route.lastModified && <> · Updated <time dateTime={route.lastModified}>
          {new Date(route.lastModified).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}
        </time></>}</p>
        <div className="ss-cluster">
          <a href="#check-the-bars">Check an estimate</a>
          <a href="#privacy">Verify local analysis</a>
        </div>
      </Section>
      {content.sections.map(({ id, title, body, items, steps, table }) =>
        <Section key={id} id={id} title={title}>
          <p><Copy text={body} /></p>
          {items?.map(item => <p key={item.title}><Copy text={item.body} /></p>)}
          {table && <div className="ss-scroll"><table>
            <caption>{table.caption}</caption>
            <thead><tr>{table.columns.map(col => <th scope="col" key={col}>{col}</th>)}</tr></thead>
            <tbody>{table.rows.map(({ cells: [bars, ...values] }) => <tr key={bars}>
              <th scope="row">{bars}</th>{values.map((value, i) => <td key={table.columns[i + 1]}>{value}</td>)}
            </tr>)}</tbody>
          </table></div>}
          {steps && <Points ordered items={steps.map(step => ({
            title: step.title, text: <Copy text={step.body} />,
          }))} />}
        </Section>
      )}
    </main>
    <SiteFooter config={config} />
  </>
}
