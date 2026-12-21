import {track} from './shipsite-events'

type EventName = 'tap_start'|'tap_result'|'demo_start'|'demo_complete'|'demo_export'|'file_selected'|'task_start'|'task_complete'|'task_error'|'batch_confirm'|'batch_limit'|'export'|'export_error'|'batch_open'|'pricing_open'
export function count(name:EventName, source:string, fields:Record<string,string>={}) {
  try {
    track(name,{source,...fields})
  } catch { /* Measurement must not interrupt local work. */ }
}
