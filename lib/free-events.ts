import {automated,mayReport,track} from './shipsite-events'

// The kit owns cta_click. Keep this more specific count off vendor bridges.
export function countProClick(button:Element){
  try {
    if(!mayReport())return
    const wall=button.closest('[data-shipsite-paywall][data-shipsite-offer="pro"]')
    if(!wall)return
    const moment=wall.getAttribute('data-shipsite-moment')
    if(!moment||!['page','limit','result','export'].includes(moment))return
    const variant=wall.getAttribute('data-shipsite-variant')==='key_detector_result'?'key_detector_result':'default'
    const operation=button.hasAttribute('data-shipsite-checkout')?'unlock':location.pathname==='/pricing/'?'open_batch':'compare'
    const props={offer_id:'pro',plan_id:'pro',moment,variant,operation,...(automated()?{probe:1}:{})}
    void fetch('/api/_site/events',{method:'POST',keepalive:true,credentials:'omit',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'paywall_cta_click',path:location.pathname,props})}).catch(()=>{})
  } catch { /* A blocked measurement must never block navigation. */ }
}

type EventName = 'tap_start'|'tap_result'|'demo_start'|'demo_complete'|'demo_export'|'file_selected'|'task_start'|'task_complete'|'task_error'|'batch_confirm'|'batch_limit'|'export'|'export_error'|'batch_open'|'pricing_open'
export function count(name:EventName, source:string, fields:Record<string,string|boolean>={}) {
  try {
    const task=name==='demo_start'?'task_start':name==='demo_complete'?'task_complete':null
    const props={source,...fields}
    track(name,props)
    if(task && (source==='home_sample'||source==='batch_sample'||source==='key_detector_sample')) {
      track(task,{...props,sample:true,demo:true})
    }
  } catch { /* Measurement must not interrupt local work. */ }
}
