import { getTopCalcProFunnelConfig } from '@/lib/top-calc-pro-funnel'
import EmailReportCard from './EmailReportCard'
import './top-calc-pro-funnel.css'

export default function TopCalcProFunnel({ path }: { path: string }) {
  const config = getTopCalcProFunnelConfig(path)
  if (!config) return null

  return (
    <div className="tpf-band" data-top-calc-pro-funnel={config.path}>
      <aside className="tpf-pro-card" aria-label="LoopBatch Pro batch workflow">
        <span className="tpf-eyebrow">{config.eyebrow}</span>
        <h2 className="tpf-title">{config.heading}</h2>
        <p className="tpf-copy">{config.scenarioCopy}</p>
        <div className="tpf-specimen" aria-label="Pro batch ZIP and CSV output example">
          <span className="tpf-specimen-label">Example Pro output inside LoopBatch-Pro.zip</span>
          <code className="tpf-specimen-code">
            {config.specimenFile}
            <span className="tpf-tok-bpm">{config.specimenBpmToken}</span>
            <span className="tpf-tok-key">{config.specimenKeyToken}</span>
            {config.specimenExt}
          </code>
          <span className="tpf-specimen-meta">
            Includes <code className="tpf-tok-csv">mapping.csv</code> (Original, Exported, BPM, Key, Camelot) · 100% browser-local
          </span>
        </div>
        <div className="tpf-actions">
          <a href={config.proHref} className="ss-primary tpf-cta" data-top-calc-pro-cta="true">
            {config.proCtaLabel}
          </a>
          <a href={config.freeBatchHref} className="ss-secondary tpf-secondary">
            {config.freeBatchLabel}
          </a>
        </div>
        <p className="tpf-pricing-note">{config.pricingTruthLine}</p>
      </aside>
      <div className="tpf-email-wrap">
        <EmailReportCard sourcePath={config.path} cheatSheetMode />
      </div>
    </div>
  )
}
