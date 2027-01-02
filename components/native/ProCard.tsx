import './batch-pricing.css'

const COPY_BY_STATE = {
 key_detector_result: {
  body: 'One loop tagged free. Have 20 to 50 more in that folder? Batch-tag BPM, Key, and Camelot locally into one collision-safe ZIP plus mapping.csv. Pay once, zero uploads.',
  cta: 'Batch 50 loops · $4.99 once',
  href: '/batch/#pro',
 },
 limit: {
  body: 'Free batches stop at 3 loops with BPM tags only. Step up to 50 loops and 64 MB per batch with editable Key and Camelot tags, custom templates, and mapping.csv. Pay once, no subscription.',
  cta: 'See 50-loop Pro · $4.99 once',
  href: '/pricing/',
 },
 export: {
  body: 'Free ZIP downloaded. Ready to tag 50 loops at once with editable Key, Camelot codes, and mapping.csv? Pay $4.99 once, browser-local, no subscription.',
  cta: 'See 50-loop Pro · $4.99 once',
  href: '/pricing/',
 },
 default: {
  body: 'One loop checked free. Renaming a full sample pack? Batch up to 50 loops locally with BPM, Key, Camelot tags, collision-safe ZIP, and mapping.csv. No subscription.',
  cta: 'Batch 50 loops · $4.99 once',
  href: '/batch/#pro',
 },
} as const

export default function ProCard({moment,variant='default'}:{variant?:string,moment:'result'|'limit'|'export'}) {
 const offer={'data-shipsite-moment':moment,'data-shipsite-offer':'pro','data-shipsite-variant':variant}
 const copy = variant==='key_detector_result'
  ? COPY_BY_STATE.key_detector_result
  : moment==='limit'
   ? COPY_BY_STATE.limit
   : moment==='export'
    ? COPY_BY_STATE.export
    : COPY_BY_STATE.default
 return <aside className="bp-procard" data-shipsite-paywall="" {...offer}>
  <div className="bp-procard-copy">
   <div className="bp-procard-head">
    <strong>LoopBatch Pro</strong>
    <span className="bp-procard-price">$4.99 once</span>
   </div>
   <span>{copy.body}</span>
  </div>
  <a className="ss-secondary" href={copy.href} data-shipsite-cta="" {...offer} data-product="pro">{copy.cta}</a>
 </aside>
}
