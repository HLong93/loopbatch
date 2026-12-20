import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import type {NativeRouteProps} from './registry'
import {Section,Points,Faq} from '../Layout'
import {Copy} from './Copy'
import {loopWords as t} from '@/lib/ui-strings'

export default function PricingPage({config,content,route}:NativeRouteProps){return <><SiteHeader config={config} route={route}/><main id="main" className="inside Pricing">
<Section title={content.h1} level={1} band ><p><Copy text={content.heroText||''}/></p></Section>
{content.sections.map((s,i)=><Section id={s.id} key={s.id} title={s.title} >
{s.body&&<p><Copy text={s.body}/></p>}
{s.items&&<div className="tiers">{s.items.map((item,j)=><article key={item.title}><h3>{item.title}</h3><p>{item.body}</p>{j===0?<a className="ss-secondary" href="/">{content.ctas?.[0].label}</a>:<strong>{t.paused}</strong>}</article>)}</div>}
{s.table&&<div className="ss-scroll"><table><caption>{s.table.caption}</caption><thead><tr>{s.table.columns.map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{s.table.rows.map((r,k)=><tr key={k}>{r.cells.map((c,j)=><td key={j}>{c}</td>)}</tr>)}</tbody></table></div>}
{s.id==='faq'&&content.faq&&<Faq items={content.faq}/>}
</Section>)}
</main><SiteFooter config={config}/></>}