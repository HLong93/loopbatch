import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import type {NativeRouteProps} from './registry'
import {Section,Points,Faq} from '../Layout'
import {Copy} from './Copy'
import {loopWords as t} from '@/lib/ui-strings'

export default function PricingPage({config,content,route}:NativeRouteProps){return <><SiteHeader config={config} route={route}/><main id="main" className="inside Pricing">
<Section title={content.h1} level={1} band ><p><Copy text={content.heroText||''}/></p></Section>
{content.sections.map((s,i)=><Section id={s.id} key={s.id} title={s.title} >
{s.body&&<p><Copy text={s.body}/></p>}
{s.items&&<div className="tiers">{s.items.map((item,j)=><article key={item.title} className={j===1?'tier-pro':undefined} data-shipsite-paywall={j===1?'':undefined} data-shipsite-moment={j===1?'page':undefined} data-shipsite-offer={j===1?'pro':undefined} data-shipsite-variant={j===1?'default':undefined}>
<div className="tier-card-head"><h3>{item.title}</h3>{j===1 && <strong>{t.paused}</strong>}</div>
<div className="price-lockup"><span className="price-num">{j===0?'$0':'$4.99'}</span><span className="price-period">{j===0?'forever · up to 3 loops':'one-time · planned'}</span></div>
<p>{renderCopy(item.body.replace(/^(?:\*\*)?\$(?:0|4\.99 once)(?:\*\*)?\s+/,''))}</p>{j===0?<a className="ss-primary" href="/batch/">{content.ctas?.[0].label}</a>:<a href="/batch/" className="ss-secondary" data-shipsite-cta="" data-shipsite-moment="page" data-shipsite-offer="pro" data-shipsite-variant="default" data-product="pro">Check Pro availability</a>}</article>)}</div>}
{s.table&&<div className="ss-scroll"><table><caption>{s.table.caption}</caption><thead><tr>{s.table.columns.map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{s.table.rows.map((r,k)=><tr key={k}>{r.cells.map((c,j)=><td key={j}>{c}</td>)}</tr>)}</tbody></table></div>}
{s.id==='faq'&&content.faq&&<Faq items={content.faq}/>}
</Section>)}
</main><SiteFooter config={config}/></>}

function renderCopy(value: string) {
  const text = String(value ?? "");
  const chunks = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g);
  return chunks.map((chunk, index) => {
    const bold = /^\*\*([^*]+)\*\*$/.exec(chunk);
    if (bold) return <strong key={index}>{bold[1]}</strong>;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(chunk);
    if (!link) return chunk;
    const label = link[1];
    const href = link[2];
    if (href.startsWith("https://")) {
      return <a key={index} href={href} data-prose-link="" rel="nofollow noopener" target="_blank">{label}</a>;
    }
    return <a key={index} href={href} data-prose-link="">{label}</a>;
  });
}
