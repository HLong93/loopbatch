import {Copy} from './Copy'
import {Section,Faq} from '../Layout'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import type {NativeRouteProps} from './registry'
import MusicCalculator from './MusicCalculator'

const tools = [
  ['/loop-length-calculator/', 'Loop length', 'Find seconds from bars or recover the tempo of a cut.'],
  ['/bpm-to-ms/', 'BPM to milliseconds', 'Set a delay time for straight, dotted or triplet notes.'],
  ['/tempo-change-calculator/', 'Tempo change', 'Check duration and varispeed pitch before a tempo edit.'],
  ['/samples-to-ms/', 'Samples to milliseconds', 'Convert buffer sizes and timing offsets in either direction.']
]
export function CalculatorLinks({current}:{current?:string}) {
  return <Section title={current?'Related music calculators':'Music calculators'}>
    <div className="ss-grid">{tools.filter(([path])=>path!==current).map(([path,title,text])=>
      <div key={path}><strong><a href={path}>{title}</a></strong><p>{text}</p></div>)}</div>
    {current && <p><a href="/">Check a loop’s BPM</a> · <a href="/tap-tempo/">Tap the beat</a> · <a href="/batch/">Batch rename loops</a></p>}
  </Section>
}
export default function CalculatorPage({config,content,route}:NativeRouteProps) {
  return <><SiteHeader config={config} route={route}/><main id="main" className="inside">
    <Section title={content.h1} level={1} band>
      <MusicCalculator path={route.path}/><p><Copy text={content.heroText||''}/></p>
    </Section>
    <Section title={content.sections[0].title}>
      {content.sections.map(s=><p key={s.id} id={s.id}><Copy text={s.body||''}/></p>)}
      {content.faq && <Faq items={content.faq}/>}
    </Section>
    <CalculatorLinks current={route.path}/>
  </main><SiteFooter config={config}/></>
}
