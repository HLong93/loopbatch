export function render({site,landing,prices,client,nonce,route,challengeHash,sku}){
  const privacy=route==='privacy'
  const title=privacy?'Purchase privacy':sku?'Confirm your purchase':'Your purchases'
  const app=site==='audiobpmcalculator.com'?'LoopBatch':'Site Purchase Access'
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | ${site}</title>
<style>body{font:16px/1.55 system-ui;background:#f3f6fb;color:#192d43;margin:0;padding:6vh 14px}main{max-width:420px;margin:auto;padding:clamp(18px,5vw,38px);border-radius:20px;background:white;box-shadow:0 14px 48px #20394f12}small{letter-spacing:.07em;color:#436180}h1{font-size:28px;line-height:1.2}button,a{color:#18549c}button{cursor:pointer;background:white;border:1px solid #bccddd;border-radius:10px;font:inherit;padding:10px 14px;margin:6px 0}#pay{background:#174a85;color:white;width:100%}button:disabled{opacity:.6}footer{margin-top:24px;font-size:14px}#msg{color:#764024}#google{min-height:42px}</style>
<main><small>${site} · ${app}</small><h1>${title}</h1>
${privacy?`<p>${app} provides Google sign-in for paid purchases on ${app==='LoopBatch'?site:'ArcanaPair, MapYourStars, BulkTechStack and CouchLobby'}. Free tools require no account.</p>
<p>Google receives a sign-in request when you visit the account page. We verify your Google ID token and use a separate identifier for each site to associate orders and restore paid access. We do not store the token, your full email or profile picture. A secure first-party cookie and a masked account label identify your session for up to 30 days. Sign out to end it.</p>
<p>We keep order references, the site-specific account identifier and payment status for access, refunds and accounting. Waffo processes payment separately. We do not send Google credentials to Waffo or use them for ads. Files and chart details stay on your device.</p>
<p>Contact <a href="mailto:qq1411919280@gmail.com">purchase support</a> for access or deletion requests. Records required for accounting or disputes may be retained.</p><a href="/api/pay/account">Back to account</a>`:`
<p>${sku?sku.replaceAll('_',' ')+' · $'+(prices[sku]/100).toFixed(2)+' USD before tax':''}</p>
<p>Sign in with Google to link your purchase or restore access on another device. Free features stay available without signing in.</p>
<p id="msg" role="status">Checking your account…</p><div id="google"></div>
<button id="pay" hidden>Continue to Waffo</button><button id="out" hidden>Sign out</button>
<script nonce="${nonce}">
const sku=${JSON.stringify(sku)}, el=id=>document.getElementById(id)
const say=text=>el('msg').textContent=text
async function call(path,data,headers={}){
  const r=await fetch('/api/pay/'+path,{cache:'no-store',headers:{'Content-Type':'application/json',...headers},method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(25000)})
  if(!r.ok)throw Error('request failed')
  return r.json()
}
async function start(){
  const p=await call('plan')
  if(!p.account){
    say('Loading Google sign-in…')
    const script=document.createElement('script')
    script.src='https://accounts.google.com/gsi/client'
    script.onerror=()=>say('Google could not load. Check your connection and reload.')
    script.onload=()=>{
      google.accounts.id.initialize({client_id:'${client}',nonce:'${challengeHash}',auto_select:false,callback:async ({credential})=>{
        try{await call('login',{credential});if(!(await call('plan')).account)throw Error();location.reload()}
        catch{say('Sign-in failed. Allow cookies and reload to try again.')}
      }})
      google.accounts.id.renderButton(el('google'),{theme:'outline',size:'large',text:'continue_with'})
      say('Use the same Google account for future visits.')
    }
    document.head.append(script)
    return
  }
  el('google').hidden=true
  el('out').hidden=false
  el('out').onclick=async()=>{try{await call('logout',{});location.replace('/api/pay/account')}catch{say('Could not sign out. Please retry.')}}
  const owned=sku!=='csv'&&(p.access||p.grants).includes(sku)
  say('Signed in as '+p.account.label+'. '+(p.credits?'Batches left: '+p.credits:p.grants.length?'Active: '+p.grants.join(', '):'No active purchases.')+(owned?' You already have access. Return to the site.':''))
  if(!sku||owned||!p.products.includes(sku))return
  el('pay').hidden=false
  el('pay').onclick=async()=>{
    el('pay').disabled=true
    try{
      sessionStorage.removeItem('loopbatch.waffo.ref.v1')
      const {redirect,ref}=await call('checkout',{sku,confirmation:p.account.confirmation})
      const target=new URL(redirect)
      if(target.origin!=='https://pancake.waffo.ai'||target.username||target.password||!/^[a-f0-9-]{36}$/.test(ref))throw Error()
      if((await call('plan',null,{'X-Checkout-Ref':ref})).receiptStatus!=='pending')throw Error()
      sessionStorage.setItem('loopbatch.waffo.ref.v1',ref)
      location.assign(target.href)
    }catch{say('Could not start checkout. Reload to check your account and purchases.')}
  }
}
window.onpageshow=e=>{if(e.persisted)location.reload()}
start().catch(()=>say('Account unavailable. Reload to retry.'))
</script>`}
<footer><a href="${landing}">Return to site</a> · <a href="/api/pay/privacy">Privacy</a></footer></main></html>`
}
