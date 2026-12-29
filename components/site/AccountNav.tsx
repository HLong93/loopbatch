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
  const icon = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 7 0 0 1 16 0v2"/></svg>
  if (!account) return <a className="purchase-nav" href="/api/pay/account" title="Sign in with Google">{icon}Sign in</a>
  const summary = grants.map(s=>s==='csv'?credits+' CSV batches left':s==='pro'?'LoopBatch Pro':s.replace('_birthday',' + Birthday').replace(/^./,c=>c.toUpperCase())+' report').join(', ')
  return <>
    <button type="button" className="purchase-nav" aria-haspopup="dialog" onClick={()=>panel.current?.showModal()}>{icon}Account</button>
    <dialog className="purchase-panel" ref={panel} aria-label="Your account" onClick={e=>{if(e.target===panel.current)panel.current.close()}}>
      <div>
        <button type="button" aria-label="Close account" onClick={()=>panel.current?.close()}><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M4 4l10 10M14 4L4 14"/></svg></button>
        <strong>Your account</strong>
        <p>{account.label}</p>
        <h3>Purchases</h3>
        <p>{summary || 'No active purchases'}</p>
        <a href="/api/pay/account">Restore purchases</a>
        <button type="button" disabled={busy} onClick={signOut}>Sign out</button>
        {error && <p role="alert">Could not sign out. Try again.</p>}
      </div>
    </dialog>
  </>
}
