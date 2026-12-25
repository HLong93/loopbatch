export default function ProCard({moment,variant='default'}:{variant?:string,moment:'result'|'limit'|'export'}) {
 const offer={'data-shipsite-moment':moment,'data-shipsite-offer':'pro','data-shipsite-variant':variant}
 return <aside className="ss-actions" data-shipsite-paywall="" {...offer}>
  <strong>Pro · Coming soon</strong>
  <a className="ss-secondary" href="/pricing/" data-shipsite-cta="" {...offer} data-product="pro">Compare plans</a>
 </aside>
}
