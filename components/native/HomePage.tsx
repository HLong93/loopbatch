import {languageSwitcherLinks} from '@/lib/site-config'
import {LanguageSwitcher,LocaleHint} from '../site/LanguageSwitcher'
import {CalculatorLinks} from './CalculatorPage'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {HeroTool,Section,Points,Faq} from '../Layout'
import type {NativeRouteProps} from './registry'
import {Copy} from './Copy'
import {loopWords as t} from '@/lib/ui-strings'
import Analyzer,{TimingComparison} from './Analyzer'
import EmailReportCard from './EmailReportCard'

export default function HomePage({content,route,config}:NativeRouteProps){
 const links=languageSwitcherLinks(route.path)
 const primaryCta=content.ctas?.find(c=>c.primary)??content.ctas?.[0]
 const secondaryCta=content.ctas?.find(c=>!c.primary&&c!==primaryCta)??content.ctas?.[1]
 return <>
  <LocaleHint links={links}/>
  <SiteHeader config={config} route={route}/>
  <main id="main">
   <HeroTool id="tool" title={content.h1} intro={content.heroText?<Copy text={content.heroText}/>:undefined}>
    <Analyzer choose={primaryCta?.label}/>
    <p style={{margin:'10px auto 0',maxWidth:'64ch',textAlign:'center',fontSize:'0.88rem',lineHeight:1.45,color:'#cbd5e1'}}>
     Checking a full-length MP3 track? Open the dedicated{' '}
     <a href="/mp3-bpm-calculator/" style={{color:'var(--accent-ink)',fontWeight:650,textUnderlineOffset:'3px'}}>MP3 BPM Calculator</a>{' '}
     for VBR decoding and half/double-time checks.
    </p>
    <nav aria-label="Related tempo tools" className="ss-quick-links">
     <a href="/mp3-bpm-calculator/">MP3 BPM calculator</a>
     <a href="/batch-bpm-analyzer-offline/">Offline DJ batch BPM</a>
     <a href="/bpm-key-detector/">Detect key &amp; BPM</a>
     <a href="/batch/">Batch rename 3 loops free</a>
     <a href="/tap-tempo/">Tap tempo</a>
     {secondaryCta&&<a href={secondaryCta.href}>{secondaryCta.label}</a>}
     <a href="/vs-tunebat/">LoopBatch vs Tunebat</a>
     <a href="/vs-openkeyscan/">LoopBatch vs OpenKeyScan</a>
    </nav>
   </HeroTool>
   <section className="ss-section email-report-band" aria-label="Email batch checklist">
    <div className="ss-container"><EmailReportCard sourcePath="/"/></div>
   </section>
   <CalculatorLinks/>
   {content.sections.map(s=>(
    <Section key={s.id} id={s.id==="tool"?"original":s.id} title={s.title}>
     {s.body&&<p><Copy text={s.body}/></p>}
     {s.items&&<Points items={s.items.map(({title,body})=>({title,text:<Copy text={body}/>}))}/>}
     {s.steps&&<Points ordered items={s.steps.map(({title,body})=>({title,text:<Copy text={body}/>}))}/>}
     {s.id==='late-stop'&&<TimingComparison beats={16}/>}
     {s.id==='longer-count'&&<TimingComparison beats={64}/>}
     {s.id==='faq'&&content.faq&&<Faq items={content.faq}/>}
     {s.id==='return'&&<a className="ss-primary" href={primaryCta?.href??'#tool'}>{primaryCta?.label??t.again}</a>}
    </Section>
   ))}
  </main>
  <SiteFooter config={config}><LanguageSwitcher links={links}/></SiteFooter>
 </>
}
