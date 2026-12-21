"use client";
import {usePathname} from "next/navigation"
import {Header,Footer} from '@/components/Layout'
import type {NativeRouteProps} from '../native/registry'
import {loopWords as t} from '@/lib/ui-strings'
type Props=Pick<NativeRouteProps,'config' > & {route?: NativeRouteProps["route"]; currentPath?: string}
export function SiteHeader({config,currentPath}:Props){const pathname=usePathname();return <><a className="skip" href="#main">{t.skip}</a><Header brand={<a className="brand" href="/"><img width={40} height={40} src={config.brandLogo!} alt=""/>{t.brand}</a>} links={config.nav.map(link=><a key={link.href} href={link.href} aria-current={(currentPath??pathname)===link.href?'page':undefined}>{link.label}</a>)}/></>}
export function SiteFooter({config}:Pick<Props,'config'>){return <Footer smallprint={config.footerNote}><strong>{t.brand}</strong>{config.footerGroups!.map(group=><div key={group.title}><strong>{group.title}</strong>{group.links.map(a=><a key={a.href} href={a.href}>{a.label}</a>)}{group.links.some(a=>a.href==="/contact/")&&<a href="mailto:hello@audiobpmcalculator.com">hello@audiobpmcalculator.com</a>}</div>)}</Footer>}
