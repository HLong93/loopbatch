export default function ProCard({moment,variant='default'}:{variant?:string,moment:'result'|'limit'|'export'}) {
 const offer={'data-shipsite-moment':moment,'data-shipsite-offer':'pro','data-shipsite-variant':variant}
 return <aside className="ss-actions" data-shipsite-paywall="" {...offer}>
  <strong>Pro · Checkout unavailable</strong>
  <span>For $4.99 once, batch-tag up to 50 loops with BPM + Key/Camelot, shared template, collision-safe ZIP &amp; CSV manifest.</span>
  <a className="ss-secondary" href="/pricing/" data-shipsite-cta="" {...offer} data-product="pro">Compare plans</a>
 </aside>
}
