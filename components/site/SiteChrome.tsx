"use client";
import {AccountNav} from "./AccountNav"
import PrivacyChoices from "./PrivacyChoices"
import {useEffect} from 'react'
import {count,countProClick} from '@/lib/free-events'
import {usePathname} from "next/navigation"
import {Header,Footer} from '@/components/Layout'
import type {NativeRouteProps} from '../native/registry'
import {loopWords as t} from '@/lib/ui-strings'
type Props=Pick<NativeRouteProps,'config' > & {route?: NativeRouteProps["route"]; currentPath?: string}
function measureNavigation(event:MouseEvent){
 if(!event.isTrusted || event.defaultPrevented || !(event.target instanceof Element))return
 const cta=event.target.closest('[data-shipsite-cta][data-product="pro"]')
 if(cta&&!cta.closest('[disabled],[aria-disabled="true"]'))countProClick(cta)
 const link=event.target.closest('a')
 if(!link || link.origin!==location.origin)return
 const placement=link.closest('header')?'header':link.closest('footer')?'footer':'body'
 const page=location.pathname
 if(link.pathname==='/batch/' && (page==='/' || page==='/pricing/'))
  count('batch_open',`${page==='/'?'home':'pricing'}_${placement}`)
 if(page==='/batch/' && link.pathname==='/pricing/')count('pricing_open',`batch_${placement}`)
}
export function SiteHeader({config,currentPath}:Props){const pathname=usePathname();
 useEffect(()=>{
  document.addEventListener('click',measureNavigation)
  return ()=>document.removeEventListener('click',measureNavigation)
 },[])
 return <><a className="skip" href="#main">{t.skip}</a><Header actions={<AccountNav/>} brand={<a className="brand" href="/"><img width={40} height={40} src={config.brandLogo!} alt=""/>{t.brand}</a>} links={config.nav.map(link=><a key={link.href} href={link.href} aria-current={(currentPath??pathname)===link.href?'page':undefined}>{link.label}</a>)}/></>}
export function SiteFooter({config}:Pick<Props,'config'>){return <Footer smallprint={config.footerNote}><strong>{t.brand}</strong>{config.footerGroups!.map(group=><div key={group.title}><strong>{group.title}</strong>{group.links.map(a=><a key={a.href} href={a.href}>{a.label}</a>)}{group.links.some(a=>a.href==="/contact/")&&<a href="mailto:hello@audiobpmcalculator.com">hello@audiobpmcalculator.com</a>}</div>)}<PrivacyChoices/></Footer>}
