export default function ProCard({moment}:{moment:'result'|'limit'|'export'}) {
 const offer={'data-shipsite-moment':moment,'data-shipsite-offer':'pro','data-shipsite-variant':'default'}
 return <aside className="ss-actions" data-shipsite-paywall="" {...offer}>
  <strong>Pro · Coming soon</strong>
  <a className="ss-secondary" href="/pricing/" data-shipsite-cta="" {...offer} data-product="pro">Compare plans</a>
 </aside>
}
