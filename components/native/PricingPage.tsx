import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import type {NativeRouteProps} from './registry'
import {Section,Faq} from '../Layout'
import {Copy} from './Copy'
import {CheckIcon,OnceIcon,PricingPro,RestoreIcon,ShieldLocalIcon} from './ProOffer'
import PricingSamplePreview from './PricingSamplePreview'
import PricingExitSurvey from './PricingExitSurvey'
import './batch-pricing.css'

const csvPreviewRows = [
  {original: 'Break.wav', exported: 'Break_120BPM_8A_Am.wav', bpm: '120', key: 'Am', camelot: '8A'},
  {original: 'Keys_07.wav', exported: 'Keys_07_92BPM_4A_Fm.wav', bpm: '92', key: 'Fm', camelot: '4A'},
  {original: 'Bass_14.wav', exported: 'Bass_14_124BPM_11A_F#m.wav', bpm: '124', key: 'F#m', camelot: '11A'},
]

function TrustLedger() {
  return <div className="bp-trust-ledger" aria-label="LoopBatch trust and billing terms">
    <div className="bp-trust-item">
      <div className="bp-trust-head"><ShieldLocalIcon /><span>Zero audio uploads</span></div>
      <p>Audio decoding, BPM and key checks, and ZIP packing run inside your browser tab. Unreleased WAV, MP3, and M4A loops never leave your drive.</p>
    </div>
    <div className="bp-trust-item">
      <div className="bp-trust-head"><OnceIcon /><span>$4.99 once, no subscription</span></div>
      <p>Pay $4.99 USD one time—not per pack, not per month. Run as many 50-loop batches as you want with no renewal and nothing to cancel.</p>
    </div>
    <div className="bp-trust-item">
      <div className="bp-trust-head"><RestoreIcon /><span>Restore with Google</span></div>
      <p>Google sign-in ties Pro to your account during Waffo checkout. Switch browsers or computers later and sign back in to restore access.</p>
    </div>
  </div>
}

function ArtifactComparison() {
  return <div className="bp-artifact-diff" aria-label="Side-by-side ZIP output comparison">
    <div className="bp-artifact-col">
      <div className="bp-artifact-head">
        <strong>Free export</strong>
        <span>LoopBatch.zip (max 3 loops)</span>
      </div>
      <ul className="bp-file-list">
        <li><span>Break_<span className="bp-tok-bpm">120BPM</span>.wav</span></li>
        <li><span>Keys_07_<span className="bp-tok-bpm">92BPM</span>.wav</span></li>
        <li><span>Bass_14_<span className="bp-tok-bpm">124BPM</span>.wav</span></li>
        <li className="bp-file-muted">BPM suffix only. No Key, Camelot, or CSV manifest.</li>
      </ul>
    </div>
    <div className="bp-artifact-col">
      <div className="bp-artifact-head">
        <strong>Pro export ($4.99 once)</strong>
        <span>LoopBatch-Pro.zip (up to 50 loops + CSV)</span>
      </div>
      <ul className="bp-file-list">
        <li><span>Break_<span className="bp-tok-bpm">120BPM</span>_<span className="bp-tok-key">8A</span>_<span className="bp-tok-key">Am</span>.wav</span></li>
        <li><span>Keys_07_<span className="bp-tok-bpm">92BPM</span>_<span className="bp-tok-key">4A</span>_<span className="bp-tok-key">Fm</span>.wav</span></li>
        <li><span>Bass_14_<span className="bp-tok-bpm">124BPM</span>_<span className="bp-tok-key">11A</span>_<span className="bp-tok-key">F#m</span>.wav</span></li>
        <li className="bp-file-muted">+ up to 47 more tagged loops in the same 50-loop ZIP</li>
      </ul>
      <div className="bp-csv-box">
        <div className="bp-csv-title">
          <code>mapping.csv</code>
          <span>Included inside the same ZIP</span>
        </div>
        <table className="bp-csv-table" aria-label="Sample mapping.csv contents">
          <thead>
            <tr>
              <th scope="col">Original</th>
              <th scope="col">Exported</th>
              <th scope="col">BPM</th>
              <th scope="col">Key</th>
              <th scope="col">Camelot</th>
            </tr>
          </thead>
          <tbody>
            {csvPreviewRows.map(row => <tr key={row.original}>
              <td>{row.original}</td>
              <td>{row.exported}</td>
              <td>{row.bpm}</td>
              <td>{row.key}</td>
              <td>{row.camelot}</td>
            </tr>)}
          </tbody>
        </table>
        <ul className="bp-csv-mobile" aria-label="Sample mapping.csv rows">
          {csvPreviewRows.map(row => <li key={row.original}>
            <span className="bp-csv-mobile-name">{row.original} → {row.exported}</span>
            <div className="bp-csv-mobile-meta">
              <span>BPM<strong>{row.bpm}</strong></span>
              <span>Key<strong>{row.key}</strong></span>
              <span>Camelot<strong>{row.camelot}</strong></span>
            </div>
          </li>)}
        </ul>
        <PricingSamplePreview/>
      </div>
    </div>
  </div>
}

export default function PricingPage({config,content,route}:NativeRouteProps){
  return <>
    <SiteHeader config={config} route={route}/>
    <main id="main" className="inside Pricing">
      <Section title={content.h1} level={1} band>
        <p><Copy text={content.heroText||''}/></p>
      </Section>
      {content.sections.map((s)=><Section id={s.id} key={s.id} title={s.title}>
        {s.body&&<p><Copy text={s.body}/></p>}
        {s.items&&<>
          <div className="bp-console">
            <article className="bp-bay bp-bay-free">
              <div className="bp-bay-head">
                <h3>{s.items[0]?.title || 'Free for up to 3 loops'}</h3>
                <span className="bp-bay-tag">BPM only</span>
              </div>
              <div className="bp-price-row">
                <span className="bp-price-num">$0</span>
                <span className="bp-price-terms">forever, no account needed</span>
              </div>
              <div className="bp-bay-meter">
                <div className="bp-bay-meter-head">
                  <span className="bp-bay-meter-count"><strong>3</strong><span>loops per batch</span></span>
                  <span className="bp-bay-tag">Reset anytime</span>
                </div>
                <span className="bp-meter-track" aria-hidden="true"><span className="bp-meter-fill is-free" /></span>
              </div>
              <div className="bp-specimen" aria-label="Example Free filename output">
                <span className="bp-specimen-label">Free output inside LoopBatch.zip</span>
                <code className="bp-specimen-file">Break_<span className="bp-tok-bpm">120BPM</span>.wav</code>
                <span className="bp-specimen-meta">Original bytes renamed with BPM only. No <code>mapping.csv</code>.</span>
              </div>
              <ul className="bp-features">
                <li><CheckIcon /><span>Rename up to <strong>3 loops per batch</strong> (WAV, MP3, M4A)</span></li>
                <li><CheckIcon /><span>BPM estimate with half-time, double-time, and manual edits</span></li>
                <li><CheckIcon /><span>Automatic numeric suffixes prevent duplicate collisions</span></li>
                <li><CheckIcon /><span>Byte-identical ZIP export processed locally in your browser</span></li>
              </ul>
              <div className="bp-bay-action">
                <a className="ss-secondary bp-cta" href="/batch/">{content.ctas?.[0].label}</a>
                <p className="bp-action-note">Need key detection for a single loop? Try the free <a href="/bpm-key-detector/">BPM &amp; Key Detector</a>.</p>
              </div>
            </article>
            <PricingPro title={s.items[1]?.title || 'Pro for sample packs'}/>
          </div>
          <TrustLedger/>
        </>}
        {s.id==='comparison'&&<ArtifactComparison/>}
        {s.table&&<div className="bp-spec-wrap"><table className="bp-spec-table"><caption>{s.table.caption}</caption><thead><tr>{s.table.columns.map(c=><th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{s.table.rows.map((r,k)=><tr key={k}><th scope="row">{r.cells[0]}</th>{r.cells.slice(1).map((c,j)=><td key={j}>{c}</td>)}</tr>)}</tbody></table></div>}
        {s.id==='faq'&&content.faq&&<Faq items={content.faq}/>}
      </Section>)}
      <PricingExitSurvey surface="pricing_page" path="/pricing/" source="pricing_exit_bubble"/>
    </main>
    <SiteFooter config={config}/>
  </>
}
