import './batch-pricing.css'

export default function ProCard({moment,variant='default'}:{variant?:string,moment:'result'|'limit'|'export'}) {
 const offer={'data-shipsite-moment':moment,'data-shipsite-offer':'pro','data-shipsite-variant':variant}
 return <aside className="bp-procard" data-shipsite-paywall="" {...offer}>
  <div className="bp-procard-copy">
   <div className="bp-procard-head">
    <strong>LoopBatch Pro</strong>
    <span className="bp-procard-price">$4.99 once</span>
   </div>
   <span>Unlock 50-loop batches with editable Key &amp; Camelot tags, custom templates, collision-safe ZIP, and mapping.csv. Browser-local, no subscription.</span>
  </div>
  <a className="ss-secondary" href="/pricing/" data-shipsite-cta="" {...offer} data-product="pro">Compare Free vs Pro</a>
 </aside>
}
