import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import type {NativeRouteProps} from './registry'
import {Section,Points,Faq} from '../Layout'
import {Copy} from './Copy'
import {support as t} from '@/lib/ui-strings'
import Message from './Message'
export default function ContactPage({config,content,route}:NativeRouteProps){return <><SiteHeader config={config} route={route}/><main id="main" className="inside Contact">
<Section title={content.h1} level={1} band aside={<Message/>}><p><Copy text={content.heroText||''}/></p><p><a href="mailto:hello@audiobpmcalculator.com">hello@audiobpmcalculator.com</a></p></Section>
{content.sections.map((s,i)=><Section id={s.id} key={s.id} title={s.title} >
{s.body&&<p><Copy text={s.body}/></p>}
{s.items&&<Points items={s.items.map(({title,body})=>({title,text:<Copy text={body}/>}))}/>}{s.steps&&<Points items={s.steps.map(({title,body})=>({title,text:<Copy text={body}/>}))} ordered/>}
{i===content.sections.length-1&&<p><a href="/">{t.tool}</a></p>}
</Section>)}
</main><SiteFooter config={config}/></>}