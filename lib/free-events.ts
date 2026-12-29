import {track} from './shipsite-events'

type EventName = 'tap_start'|'tap_result'|'demo_start'|'demo_complete'|'demo_export'|'file_selected'|'task_start'|'task_complete'|'task_error'|'batch_confirm'|'batch_limit'|'export'|'export_error'|'batch_open'|'analyzer_open'|'pricing_open'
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
