import {Copy} from './Copy'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import type {NativeRouteProps} from './registry'
import {Section,Faq} from '../Layout'
import TapTempoTool from './TapTempoTool'
import {CalculatorLinks} from './CalculatorPage'

export default function TapTempoPage({config,content,route}:NativeRouteProps){
  return <><SiteHeader config={config} route={route}/><main id="main" className="inside">
    <Section title={content.h1} level={1} band>
      <TapTempoTool/>
      <p><Copy text={content.heroText||''}/></p>
    </Section>
    <Section title="Tap tempo questions">
      {content.faq && <Faq items={content.faq}/>}
      <p>Working with a delay pedal or reverb plug-in? <a href="/bpm-to-ms/">Convert your tapped BPM to milliseconds</a>.</p>
      <p>Have the audio file? <a href="/">Check one loop’s BPM</a> or <a href="/batch/">Rename up to 3 loops for free</a>.</p>
    </Section>
    <CalculatorLinks current={route.path}/>
  </main><SiteFooter config={config}/></>
}
