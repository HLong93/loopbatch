import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import type {NativeRouteProps} from './registry'
import {Section,Points,Faq} from '../Layout'
import {Copy} from './Copy'
import {support as t} from '@/lib/ui-strings'

export default function CookiesPage({config,content,route}:NativeRouteProps){return <><SiteHeader config={config} route={route}/><main id="main" className="inside Cookies">
<Section title={content.h1} level={1} band ><p><Copy text={content.heroText||''}/></p></Section>
{content.sections.map((s,i)=><Section id={s.id} key={s.id} title={s.title} >
{s.body&&<p><Copy text={s.body}/></p>}
{s.items&&<Points items={s.items}/>}{s.steps&&<Points items={s.steps} ordered/>}
{i===content.sections.length-1&&<p><a href="/">{t.tool}</a> <a href="/contact/">{t.contact}</a></p>}
</Section>)}
</main><SiteFooter config={config}/></>}