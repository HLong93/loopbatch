import {Copy} from "./Copy"
import {Section, Faq} from '../Layout'
import {SiteHeader, SiteFooter} from '../site/SiteChrome'
import {CalculatorLinks} from './CalculatorPage'
import type {NativeRouteProps} from './registry'

const examples = [
  ['4 bars · 4/4', 16, '7.7419', '124.0'],
  ['4 bars · 4/4', 16, '6.8571', '140.0'],
  ['4 bars · 4/4', 16, '7.5000', '128.0'],
  ['4 bars · 4/4', 16, '13.7143', '70.0'],
  ['8 bars · 4/4', 32, '13.7143', '140.0'],
  ['4 bars · 3/4', 12, '6.0000', '120.0'],
  ['4 bars · 4/4 + tail', 16, '8.2419', '116.5'],
]

export default function AbletonClipBpmPage({config, content, route}: NativeRouteProps) {
  return <>
    <SiteHeader config={config} route={route}/>
    <main id="main" className="inside">
      <Section id="top" title={content.h1} level={1} band>
        <p><Copy text={content.heroText}/></p>
        <div className="ss-cluster">
          <a className="ss-primary" href="/#tool">Calculate BPM from beats and seconds</a>
          <a href="#measure-unwarped">Measure a clip</a>
          <a href="#worked-examples">Compare loop lengths</a>
        </div>
      </Section>
      {content.sections.map(s => <Section key={s.id} id={s.id} title={s.title}>
        {s.id === 'measure-unwarped'
          ? <ol>{s.body.split('\n').map(step => <li key={step}><Copy text={step}/></li>)}</ol>
          : s.body.split('\n').map((paragraph, i) => <p key={i}><Copy text={paragraph}/></p>)}
        {s.id === 'compare-spans' && <>
          <div className="ss-scroll"><table>
            <caption>Beat-count calculator inputs and checked results</caption>
            <thead><tr><th scope="col">Bars</th><th scope="col">Beats</th><th scope="col">Seconds</th><th scope="col">Result</th></tr></thead>
            <tbody>
              <tr><th scope="row">1–5</th><td>16</td><td>8.00</td><td>120 BPM</td></tr>
              <tr><th scope="row">5–9</th><td>16</td><td>7.68</td><td>125 BPM</td></tr>
            </tbody>
          </table></div>
          <div className="ss-cluster">
            <a href="/#tool">Edit Beats and Seconds in Calculate from a beat count</a>
            <a href="/loop-length-calculator/">Verify both durations in the loop length calculator</a>
          </div>
        </>}
        {s.id === 'worked-examples' && <div className="ss-scroll"><table>
          <thead><tr><th scope="col">Loop</th><th scope="col">Beats</th><th scope="col">Seconds</th><th scope="col">BPM</th></tr></thead>
          <tbody>{examples.map(([loop, beats, seconds, bpm]) => <tr key={`${loop}-${seconds}`}>
            <th scope="row">{loop}</th><td>{beats}</td><td>{seconds}</td><td>{bpm}</td>
          </tr>)}</tbody>
        </table></div>}
        {s.id === 'browser-check-and-batch' && <ul>
          <li><a href="/">Calculate BPM from a loop or beat count</a></li>
          <li><a href="/bpm-key-detector/">Detect BPM and key for a Camelot filename</a></li>
          <li><a href="/loop-length-calculator/">Check the expected loop length</a></li>
          <li><a href="/half-time-double-time/">Compare half-time and double-time tempos</a></li>
          <li><a href="/batch/">Rename loops and download a ZIP</a></li>
        </ul>}
      </Section>)}
      <CalculatorLinks current={route.path}/>
      <Section id="faq" title="Ableton clip tempo FAQ">
        {content.faq && <Faq items={content.faq}/>}
        <a href="#top">Back to top</a>
      </Section>
    </main>
    <SiteFooter config={config}/>
  </>
}
