import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import type {NativeRouteProps} from './registry'
import {Section,Points,Faq} from '../Layout'
import {Copy} from './Copy'
import OwnerTesting from './OwnerTesting'
import BatchTool from './BatchTool'
import AiDjSetFlowPanel from './AiDjSetFlowPanel'
import './batch-pricing.css'

export default function BatchPage({config,content,route}:NativeRouteProps){return <><SiteHeader config={config} route={route}/><main id="main" className="inside Batch">
<Section title={content.h1} level={1} band ><p><Copy text={content.heroText||''}/></p><BatchTool/><OwnerTesting/></Section>
<Section id="ai-set-flow"><div id="set-flow" className="asf-anchor-target"><AiDjSetFlowPanel sourcePath="/batch/"/></div></Section>
{content.sections.map((s,i)=><Section id={s.id} key={s.id} title={s.title} band={i===1}>
{s.body&&<p><Copy text={s.body}/></p>}
{s.items&&<Points items={s.items.map(({title,body})=>({title,text:<Copy text={body}/>}))}/>}{s.steps&&<Points items={s.steps.map(({title,body})=>({title,text:<Copy text={body}/>}))} ordered/>}
{i===content.sections.length-1&&content.faq&&<Faq items={content.faq}/>}{i===content.sections.length-1&&<nav aria-label="Related batch links" className="bp-footer-links"><a href="/">{content.ctas?.[0].label}</a><a href="/batch-bpm-analyzer-offline/">Offline DJ batch BPM tagger</a><a href="/mp3-bpm-calculator/">MP3 BPM calculator</a><a href="/audio-batch-splitter/">Audio batch size planner</a><a href="/bpm-key-detector/">Detect key &amp; BPM</a><a href="/samples-to-ms/">Samples to ms &amp; DAW latency</a><a href="/guides/ableton-auto-detect-bpm/">Ableton auto-detect BPM guide</a><a href="/ableton-find-bpm-of-clip/">Ableton find BPM of clip</a><a href="/vs-tunebat/">LoopBatch vs Tunebat</a><a href="/pricing/">Compare Free vs Pro</a></nav>}
</Section>)}
</main><SiteFooter config={config}/></>}
