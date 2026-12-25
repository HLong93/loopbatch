import {HeroTool,Section,Faq} from '../Layout'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import type {NativeRouteProps} from './registry'
import {CalculatorLinks} from './CalculatorPage'
import KeyBpmDetector from './KeyBpmDetector'
import {keys} from '@/lib/key'
export default function KeyBpmDetectorPage({content,route,config}:NativeRouteProps){
 return <><SiteHeader config={config} route={route}/><main id="main">
 <HeroTool id="tool" title={content.h1}><KeyBpmDetector/></HeroTool>
 {content.sections.map(s=><Section key={s.id} title={s.title}><p>{s.body}</p></Section>)}
 <Section title="Camelot codes by key"><div className="ss-scroll"><table><thead><tr><th>Minor</th><th>Code</th><th>Relative major</th><th>Code</th></tr></thead><tbody>
 {keys.filter(k=>k.m).sort((a,b)=>parseInt(a.camelot)-parseInt(b.camelot)).map(k=><tr key={k.camelot}><td>{k.key}</td><td>{k.camelot}</td><td>{k.relative}</td><td>{k.relativeCamelot}</td></tr>)}
 </tbody></table></div></Section>
 <CalculatorLinks current={route.path}/>
 <Section title="Frequently asked questions">{content.faq&&<Faq items={content.faq}/>}<a href="#tool">Back to the detector</a></Section>
 </main><SiteFooter config={config}/></>
}
