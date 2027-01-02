'use client'
import {useEffect,useState,useRef} from 'react'
import {privacySignal} from '@/lib/shipsite-events'
import config from '@/lib/site-config.json'

type Tags={ga4?:string;clarity?:string;plausible?:{src:string;domain:string}}
const tags:Tags=(config as {analyticsTags?:Tags}).analyticsTags||{}
const ids={ga4:/^G-[A-Z0-9]+$/.test(tags.ga4||'')?tags.ga4:'',clarity:/^[a-z0-9]+$/i.test(tags.clarity||'')?tags.clarity:''}
type Provider=keyof typeof ids
const providers=(Object.keys(ids) as Provider[]).filter(p=>ids[p])
const key=(p:Provider)=>'loopbatch.privacy.v1.'+p
const duration=180*86400000
const off={ga4:false,clarity:false}
type Choice=typeof off
type Queue=((...args:unknown[])=>void)&{q?:IArguments[]}
type Browser=Window & {__shipsiteOwner?:boolean;__shipsiteTest?:boolean;gtag?:Queue;clarity?:Queue;dataLayer?:unknown[]}
function live(){
 const w=window as Browser
 const nav=navigator as Navigator & {globalPrivacyControl?:boolean}
 try{if(sessionStorage.getItem('lb-session-recovery') || sessionStorage.getItem('lb-return'))return false}catch{return false}
 return process.env.NEXT_PUBLIC_BUILD_ENV==='production' && location.origin===process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/,'') && !/\.(shipsite-preview\.dev)$/.test(location.hostname) && window.top===window && !nav.webdriver && !/bot\b|headless|crawler|spider|lighthouse|playwright/i.test(nav.userAgent) && !w.__shipsiteOwner && !w.__shipsiteTest && !privacySignal() && !/^(1|yes)$/i.test(nav.doNotTrack||'')
}
const publicPaths=new Set([
 '/', '/batch/', '/tap-tempo/', '/pricing/', '/loop-length-calculator/', '/bpm-to-ms/',
 '/tempo-change-calculator/', '/metronome/', '/swing-calculator/', '/half-time-double-time/',
 '/sample-name-generator/', '/samples-to-ms/', '/bpm-key-detector/', '/mp3-bpm-calculator/', '/batch-bpm-analyzer-offline/', '/sample-pack-validator/', '/audio-batch-splitter/',
 '/guides/ableton-original-clip-bpm/', '/guides/ableton-auto-detect-bpm/', '/ableton-find-bpm-of-clip/', '/vs-mixed-in-key/', '/vs-openkeyscan/', '/vs-tunebat/', '/tunebat-vs-mixed-in-key/', '/help/', '/for-beatmakers/',
 '/invoice/', '/methodology/', '/es/', '/de/', '/fr/', '/ja/', '/pt/',
])
function clarityTagUrl(){
 try{
  const tpl=document.getElementById('analytics-clarity-tag') as HTMLTemplateElement|null
  const src=tpl?.content?.querySelector('script[src]')?.getAttribute('src')
  if(src && /^https:\/\/www\.clarity\.ms\/tag\/[a-z0-9]+$/i.test(src))return src
 }catch{}
 return ids.clarity?'https://www.clarity.ms/tag/'+ids.clarity:''
}
function eligible(){return live() && publicPaths.has(location.pathname) && location.href===location.origin+location.pathname && !document.querySelector('form:not([data-email-report]),[data-shipsite-checkout]')}
function read(p:Provider){
 try{
 const record=JSON.parse(localStorage.getItem(key(p))||'null')
 if(record?.id===ids[p] && typeof record.allow==='boolean' && Number.isSafeInteger(record.until) && record.until>Date.now() && record.until<=Date.now()+duration)return record as {allow:boolean;until:number}
 }catch{}
}
async function clearCookies(p:Provider){
 try{
 const pattern=p==='ga4'?/^(_ga(?:_[\w-]+)?|_gid|_gat(?:_[\w-]+)?)$/:/^_cl(ck|sk)$/
 const host=location.hostname
 if(window.cookieStore){
  for(const item of await window.cookieStore.getAll()){
  if(!item.name || !pattern.test(item.name) || running[p])continue
  for(const domain of [null,host,host.replace(/^www\./,'')]){
  await window.cookieStore.delete({name:item.name,domain,path:'/'})
  }
  }
 }
 for(const part of document.cookie.split(';')){
  const name=part.split('=')[0]?.trim()
  if(!name || !pattern.test(name) || running[p])continue
  const expire=`${name}=; Max-Age=0; Path=/; Secure; SameSite=Lax`
  document.cookie=expire
  document.cookie=`${expire}; Domain=${host}`
 }
 }catch{/* Browser policy may block storage entirely. */}
}
function script(src:string){
 const node=document.createElement('script');node.async=true;node.referrerPolicy='no-referrer';node.src=src;document.head.append(node);return node
}
const running:Choice={...off}
const loaded:Partial<Record<Provider,HTMLScriptElement>>={}
const ads={ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'}
function google(){(window as Browser).dataLayer?.push(arguments)}
let stopped:Queue|undefined
function setProvider(p:Provider,allow:boolean){
 if(allow===running[p])return
 const w=window as Browser
 running[p]=allow
 if(p==='ga4'){
 Reflect.set(window,'ga-disable-'+ids.ga4,!allow)
 const send:Queue=google
 if(allow){
 const page_location=location.origin+location.pathname
 let page_referrer='';try{page_referrer=new URL(document.referrer).origin}catch{}
 const page={page_location,page_referrer}
 w.dataLayer ||= []
 // The generated event bridge calls this function. Never forward its props.
 w.gtag=(kind,name)=>{if(kind==='event' && typeof name==='string' && /^[a-z][a-z0-9_]{0,39}$/.test(name) && name!=='page_view' && running.ga4 && eligible() && read('ga4')?.allow)send('event',name,page)}
 send('consent',loaded.ga4?'update':'default',{...ads,analytics_storage:'granted'})
 if(!loaded.ga4){
 send('js',new Date())
 send('config',ids.ga4,{...page,allow_google_signals:false,allow_ad_personalization_signals:false,allow_enhanced_conversions:false,allow_user_provided_data:false,form_interactions:false,cookie_expires:duration/1000,cookie_update:false})
 loaded.ga4=script('/metrics/')
 loaded.ga4.onerror=()=>window.setTimeout(()=>{
 if(running.ga4 && eligible() && read('ga4')?.allow)loaded.ga4=script('/metrics/')
 },1800)
 }
 }else{
 send('consent','update',{...ads,analytics_storage:'denied'});delete w.gtag
 }
 }else{
 if(allow){
 const resume=stopped
 stopped=undefined
 if(resume)w.clarity=resume
 else{
 const queue:Queue=function(){(queue.q ||= []).push(arguments)};w.clarity=queue
 }
 w.clarity('consentv2',{ad_Storage:'denied',analytics_Storage:'granted'})
 const src=clarityTagUrl()
 if(resume)w.clarity?.('start')
 else if(src)loaded.clarity=script(src)
 }else{
 // A consent denial restarts Clarity cookieless. Only stop, then hide the SDK's replacement queue.
 const previous=w.clarity
 w.clarity?.('stop')
 if(previous?.q)previous.q.length=0
 stopped=w.clarity!==previous?w.clarity:undefined
 delete w.clarity
 try{sessionStorage.removeItem('_cltk')}catch{}
 }
 }
 if(!allow){
 loaded[p]?.remove();clearCookies(p)
 if(p==='ga4' && w.dataLayer?.push===Array.prototype.push)w.dataLayer.length=0
 }
}
let plausible=false
let storageFailed=false
export default function PrivacyChoices(){
 const [visible,show]=useState(false),[open,toggle]=useState(false),[choice,select]=useState(off),[error,fail]=useState(false)
 const button=useRef<HTMLButtonElement>(null)
 const sync=useRef(()=>{})
 useEffect(()=>{
 if(live() && tags.plausible?.domain && tags.plausible.src && new URL(tags.plausible.src,location.origin).protocol==="https:" && !plausible){
 const node=document.createElement('script');node.src=tags.plausible.src;node.dataset.domain=tags.plausible.domain;node.defer=true;document.head.append(node);plausible=true
 }
 if(!providers.length)return
 let timer:number,previous=''
 const refresh=()=>{
 const ok=eligible();const next={...off};let missing=false,delay=30000
 for(const p of providers){const saved=read(p);if(!saved)missing=true;else delay=Math.min(delay,saved.until-Date.now()+1);next[p]=!!saved?.allow;setProvider(p,ok && !storageFailed && next[p])}
 const state=JSON.stringify([ok,next,missing]);if(state!==previous){previous=state;show(ok);select(next);toggle(ok && missing)}
 clearTimeout(timer);timer=window.setTimeout(refresh,Math.max(1,delay))
 }
 sync.current=refresh;refresh()
 const guard=()=>queueMicrotask(refresh)
 const navigation=Reflect.get(window,'navigation') as EventTarget|undefined
 navigation?.addEventListener('currententrychange',guard)
 const events=['storage','focus','pageshow','hashchange','popstate']
 events.forEach(e=>window.addEventListener(e,refresh));document.addEventListener('visibilitychange',refresh)
 return ()=>{navigation?.removeEventListener('currententrychange',guard);clearTimeout(timer);events.forEach(e=>window.removeEventListener(e,refresh));document.removeEventListener('visibilitychange',refresh)}
 },[])
 function save(values:Choice){
 if(!eligible())return sync.current()
 let failed=false
 for(const p of providers){
 try{localStorage.setItem(key(p),JSON.stringify({id:ids[p],allow:values[p],until:Date.now()+duration}));if(read(p)?.allow!==values[p])throw Error()}
 catch{failed=true;try{localStorage.removeItem(key(p))}catch{};setProvider(p,false)}
 if(!values[p])clearCookies(p)
 }
 storageFailed=failed;sync.current();toggle(false);fail(failed);button.current?.focus()
 }
 if(!visible)return null
 return <div data-clarity-mask="true">
 <button type="button" ref={button} aria-expanded={open} onClick={()=>{sync.current();select({ga4:!!read('ga4')?.allow,clarity:!!read('clarity')?.allow});toggle(true)}}>Privacy choices</button>
 {error&&<p role="status">Could not save preferences. Check your browser storage settings.</p>}
 {open&&<fieldset><legend>Optional analytics</legend>
 <p>Help improve LoopBatch. Your tools work either way. <a href="/privacy/">Privacy</a> · <a href="/cookies/">Cookies</a></p>
 {providers.map(p=><label key={p} style={{display:'block'}}><input type="checkbox" checked={choice[p]} onChange={e=>select({...choice,[p]:e.target.checked})}/> {p==='ga4'?'Google Analytics usage cookies':'Microsoft Clarity masked interaction replays and heatmaps'}</label>)}
 <div className="ss-cluster"><button type="button" onClick={()=>save({ga4:true,clarity:true})}>Accept all</button><button type="button" onClick={()=>save(off)}>Decline all</button><button type="button" onClick={()=>save(choice)}>Save choices</button></div>
 </fieldset>}
 </div>
}
