import {HeroTool,Section,Points,Faq} from '../Layout'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import type {NativeRouteProps} from './registry'
import {CalculatorLinks} from './CalculatorPage'
import {Copy} from './Copy'
import KeyBpmDetector from './KeyBpmDetector'
import AiDjSetFlowPanel from './AiDjSetFlowPanel'
import {keys} from '@/lib/key'

export default function KeyBpmDetectorPage({content,route,config}:NativeRouteProps){
 return <><SiteHeader config={config} route={route}/><main id="main">
 <HeroTool id="tool" title={content.h1} intro={content.heroText?<Copy text={content.heroText}/>:undefined}><KeyBpmDetector/></HeroTool>
 <Section id="ai-set-flow" band><div id="set-flow" className="asf-anchor-target"><AiDjSetFlowPanel sourcePath="/bpm-key-detector/"/></div></Section>
 {content.sections.map(s=><Section key={s.id} id={s.id} title={s.title}>
  {s.body&&<p><Copy text={s.body}/></p>}
  {s.items&&<Points items={s.items.map(({title,body})=>({title,text:<Copy text={body}/>}))}/>}
  {s.id==='guide'&&<div className="ss-flow">
   <p>Before you put a rounded tempo in a filename, check how long the loop actually takes to repeat.</p>
   <h3>Should you label it 127.5 or 128 BPM?</h3>
   <p>Suppose a four-bar loop in 4/4 lasts 7.5294 seconds from the first downbeat to the downbeat of bar five. That is 16 beats. Leave out any reverb tail after the boundary.</p>
   <div className="ss-scroll"><table><thead><tr><th>Check</th><th>Calculation</th></tr></thead><tbody>
   <tr><th scope="row">Measured tempo</th><td>16 × 60 ÷ 7.5294 ≈ 127.5 BPM</td></tr>
   <tr><th scope="row">Four bars at 128 BPM</th><td>960 ÷ 128 = 7.5 seconds</td></tr>
   </tbody></table></div>
   <p>The unstretched loop runs 29.4 ms longer than the 128 BPM grid on each repeat. Keep 127.5 in the name. <a href="/loop-length-calculator/#four-bar-example">Edit the four-bar example in Tempo from length</a> to check your own timing.</p>
   <h3>Which key belongs in the name?</h3>
   <p>Even when the chromagram suggests C major, listen for where the bass and melody resolve. C major and A minor share notes. If the bass and melody settle on A minor, choose 8A. If they resolve to C major, choose 8B. If neither sounds like home, leave the key and code out.</p>
   <p>For Loop.wav at 127.5 BPM in A minor, the preview puts the Camelot code before the short key. If you sort by key first, swap them manually.</p>
   <dl><dt>Detector preview</dt><dd>Loop_127.5BPM_8A_Am.wav</dd><dt>Manual alternative</dt><dd>Loop_127.5BPM_Am_8A.wav</dd></dl>
   <p>Click Copy filename to grab the text, or click Download to save a byte-identical copy under the new name. Your original file and embedded ID3 tags stay untouched.</p>
   <p>Comparing browser analyzers? Read <a href="/vs-tunebat/">LoopBatch vs Tunebat</a> for an honest workflow breakdown, or rename up to 3 loops free in <a href="/batch/">Batch Rename</a>.</p>
  </div>}
  {s.id==='batch-pack'&&<div className="ss-cluster" style={{justifyContent:'center'}}>
   <a className="ss-primary" style={{marginInline:0}} href="/batch/#pro">Batch 50 loops · $4.99 once</a>
   <a className="ss-secondary" href="/batch/">Try 3 loops free in Batch Rename</a>
   <a className="ss-secondary" href="/pricing/">Compare Free vs Pro</a>
  </div>}
 </Section>)}
 <Section title="Camelot codes by key"><div className="ss-scroll"><table><thead><tr><th>Minor</th><th>Code</th><th>Relative major</th><th>Code</th></tr></thead><tbody>
 {keys.filter(k=>k.m).sort((a,b)=>parseInt(a.camelot)-parseInt(b.camelot)).map(k=><tr key={k.camelot}><td>{k.key}</td><td>{k.camelot}</td><td>{k.relative}</td><td>{k.relativeCamelot}</td></tr>)}
 </tbody></table></div></Section>
 <CalculatorLinks current={route.path}/>
 <Section title="Frequently asked questions">{content.faq&&<Faq items={content.faq}/>}<a href="#tool">Back to the detector</a></Section>
 </main><SiteFooter config={config}/></>
}
