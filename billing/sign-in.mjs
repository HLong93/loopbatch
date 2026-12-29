export function render({site,landing,prices,client,nonce,route,challengeHash,sku}){
  const privacy=route==='privacy'
  const title=privacy?'Purchase privacy':sku?'Confirm your purchase':'Your purchases'
  const app=site==='audiobpmcalculator.com'?'LoopBatch':'Site Purchase Access'
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | ${site}</title>
<style>
*{box-sizing:border-box}
:root{--bg:#09090B;--surface:#141417;--a:#FF814C;--fg:#F4F4F6;--r:12px;--b:6px;--line:color-mix(in srgb,var(--a) 24%,transparent)}
body{margin:0;min-height:100vh;min-height:100svh;display:grid;place-items:center;padding:24px 10px;color:var(--fg);background:radial-gradient(ellipse at 50% 25%,var(--line),transparent 65%),var(--bg);font:15px/1.6 system-ui,sans-serif}
body:before{content:"";position:fixed;inset:0;pointer-events:none;background:repeating-linear-gradient(90deg,var(--a) 0 2px,transparent 2px 5px);opacity:.32;mask-image:radial-gradient(ellipse,#000,transparent 85%)}
main{position:relative;width:min(412px,100%);min-width:0;padding:clamp(18px,6vw,36px);background:linear-gradient(140deg,color-mix(in srgb,var(--a) 6%,var(--surface)),var(--surface) 48%);border:1px solid var(--line);border-radius:var(--r);box-shadow:0 28px 90px #0007;overflow-wrap:anywhere}
.brand{display:flex;align-items:center;gap:10px;color:var(--a);font:700 19px system-ui,sans-serif;letter-spacing:-.03em;margin-bottom:36px}
h1{font:600 clamp(26px,6vw,32px)/1.14 system-ui,sans-serif;letter-spacing:-.035em;margin:0}
p{color:color-mix(in srgb,var(--fg) 78%,transparent);margin:14px 0}
p:empty,#google:empty{display:none}
#msg{font-size:14px;font-variant-numeric:tabular-nums;color:var(--fg);margin:22px 0 12px}
#google{display:grid;justify-items:center;background:white;border-radius:var(--b);padding:6px 0;max-width:100%}
a{color:var(--a);text-underline-offset:4px}
button{cursor:pointer;padding:11px 16px;font:600 14px system-ui;border:1px solid var(--line);border-radius:var(--b);background:transparent;color:inherit;margin:8px 0}
#pay{background:var(--a);color:var(--bg);width:100%}
button:hover{border-color:var(--a)}button:disabled{opacity:.6}
footer{border-top:1px solid var(--line);margin-top:28px;padding-top:18px;font-size:13px;display:flex;justify-content:space-between}
footer a{text-decoration:none}footer a:hover{text-decoration:underline}
footer a:last-child{color:var(--fg);opacity:.76}
body:before{inset:25% 0;opacity:.1;mask-image:radial-gradient(ellipse,black,transparent 70%)}.brand:after{content:"";margin-left:auto;width:44px;height:12px;background:repeating-linear-gradient(90deg,var(--a) 0 2px,transparent 2px 5px)}</style>
<main><div class="brand"><svg width="28" height="28" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10v4m4-9v14m5-17v20m5-16v12m4-9v6"/></svg>LoopBatch</div><h1 id="heading">${title}</h1>
${privacy?`<p>${app} provides Google sign-in for paid purchases on ${app==='LoopBatch'?site:'ArcanaPair, MapYourStars, BulkTechStack and CouchLobby'}. Free tools require no account.</p>
<p>Google receives a sign-in request when you visit the account page. We verify your Google ID token and use a separate identifier for each site to associate orders and restore paid access. We do not store the token, your full email or profile picture. A secure first-party cookie and a masked account label identify your session for up to 30 days. Sign out to end it.</p>
<p>We keep order references, the site-specific account identifier and payment status for access, refunds and accounting. Waffo processes payment separately. We do not send Google credentials to Waffo or use them for ads. Files and chart details stay on your device.</p>
<p>Contact <a href="mailto:qq1411919280@gmail.com">purchase support</a> for access or deletion requests. Records required for accounting or disputes may be retained.</p><a href="/api/pay/account">Back to account</a>`:`
<p>${sku?sku.replaceAll('_',' ')+' · $'+(prices[sku]/100).toFixed(2)+' USD before tax':''}</p>
<p id="intro">Use the Google account you purchased with to restore access. Free features need no sign-in.</p>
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
    el('heading').textContent=sku?'Sign in to continue':'Sign in with Google'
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
      say('')
    }
    document.head.append(script)
    return
  }
  el('google').hidden=true
  el('intro').hidden=true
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
<footer><a href="${landing}">Return to site</a> <a href="/api/pay/privacy">Privacy</a></footer></main></html>`
}
