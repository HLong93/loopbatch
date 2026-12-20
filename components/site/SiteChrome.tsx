import {Header,Footer} from '@/components/Layout'
import {AccountArea} from '@/components/AccountArea'
import type {NativeRouteProps} from '../native/registry'
import {loopWords as t} from '@/lib/ui-strings'
type Props=Pick<NativeRouteProps,'config'|'route'>
export function SiteHeader({config,route}:Props){return <><a className="skip" href="#main">{t.skip}</a><Header brand={<a className="brand" href="/"><img width={40} height={40} src={config.brandLogo!} alt=""/>{t.brand}</a>} links={config.nav.map(link=><a key={link.href} href={link.href} aria-current={route.path===link.href?'page':undefined}>{link.label}</a>)} actions={<AccountArea/>}/></>}
export function SiteFooter({config}:Pick<Props,'config'>){return <Footer smallprint={config.footerNote}><strong>{t.brand}</strong>{config.footerGroups!.map(group=><div key={group.title}><strong>{group.title}</strong>{group.links.map(a=><a key={a.href} href={a.href}>{a.label}</a>)}</div>)}</Footer>}
