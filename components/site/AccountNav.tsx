'use client'
import {useRef, useState} from 'react'
import {useBilling} from '@/lib/billing'
import './account-nav.css'

export function AccountNav() {
  const {account,grants,credits} = useBilling()
  const panel = useRef<HTMLDialogElement>(null)
  const [error,setError] = useState(false)
  const [busy,setBusy] = useState(false)
  async function signOut(){
    setBusy(true)
    try {
      const response = await fetch('/api/pay/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
      if (!response.ok) throw Error()
      location.reload()
    } catch {
      setBusy(false)
      setError(true)
    }
  }
  const icon = <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="7.5" r="3.75"/><path d="M4.5 20.5v-1.75a7.5 7.5 0 0 1 15 0v1.75"/></svg>
  if (!account) return <a className="purchase-nav" href="/api/pay/account" title="Sign in with Google">{icon}Sign in</a>
  const summary = grants.map(s=>s==='csv'?credits+' CSV batches left':s==='pro'?'LoopBatch Pro':s.replace('_birthday',' + Birthday').replace(/^./,c=>c.toUpperCase())+' report').join(', ')
  return <>
    <button type="button" className="purchase-nav" aria-haspopup="dialog" onClick={()=>panel.current?.showModal()}>{icon}Account</button>
    <dialog className="purchase-panel" ref={panel} aria-label="Your account" onClick={e=>{if(e.target===panel.current)panel.current.close()}}>
      <div className="pp-shell">
        <div className="pp-bar">
          <div className="pp-brand" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M3 3h5v13h7.4v5H3V3z" fill="currentColor"/><rect x="17.2" y="16" width="5" height="5" rx="1.2" fill="#F25C1F"/></svg>
            <svg className="pp-trace" width="58" height="14" viewBox="0 0 58 14" fill="none"><path d="M2 7h54" stroke="currentColor" strokeOpacity=".16" strokeWidth="1"/><path d="M6 5v4M10 4v6M14 2v10M18 4.5v5M22 5.5v3M26 3v8M30 1.5v11M34 3.5v7M38 5v4" stroke="#F25C1F" strokeWidth="1.5" strokeLinecap="round"/><path d="M42 4v6M46 5v4M50 5.5v3M54 6v2" stroke="currentColor" strokeOpacity=".32" strokeWidth="1.5" strokeLinecap="round"/><path d="M39 1v12" stroke="#FFB878" strokeWidth="1"/></svg>
          </div>
          <button type="button" className="pp-close" aria-label="Close account" onClick={()=>panel.current?.close()}><svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><path d="M4.5 4.5l9 9M13.5 4.5l-9 9"/></svg></button>
        </div>
        <div className="pp-head">
          <strong>Your account</strong>
          <p className="pp-label">{account.label}</p>
        </div>
        <div className="pp-bay">
          <h3>Purchases</h3>
          <p className="pp-summary">{summary || 'No active purchases'}</p>
        </div>
        <div className="pp-actions">
          <a className="pp-restore" href="/api/pay/account"><span>Restore purchases</span><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5"/></svg></a>
          <button type="button" className="pp-signout" disabled={busy} onClick={signOut}>Sign out</button>
        </div>
        {error && <p className="pp-error" role="alert">Could not sign out. Try again.</p>}
      </div>
    </dialog>
  </>
}
