import config from '../lib/site-config.json' with {type:'json'}

// This standalone account document has no session-consent UI. Fail closed
// outside anonymous mode; never link a count to an account or payment ref.
const aggregate=config.runtimePrivacy?.analytics==='aggregate' && config.runtimePrivacy.requiresConsent===false

export function render({site,landing,prices,client,nonce,route,challengeHash,sku}){
  const privacy=route==='privacy'
  const title=privacy?'Purchase privacy':sku?'Confirm your purchase':'Your purchases'
  const app=site==='audiobpmcalculator.com'?'LoopBatch':'Site Purchase Access'
  const logoSvg=`<svg class="brand-mark" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 3h5v13h7.4v5H3V3z" fill="#F5F6F8"/><rect x="17.2" y="16" width="5" height="5" rx="1.2" fill="#F25C1F"/></svg>`
  const consoleSvg=`<svg class="console-svg" viewBox="0 0 600 320" fill="none" role="presentation" aria-hidden="true">
  <defs>
    <linearGradient id="lb-screen" x1="0" y1="16" x2="0" y2="304" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#07080B"/>
      <stop offset="52%" stop-color="#040507"/>
      <stop offset="100%" stop-color="#06070A"/>
    </linearGradient>
    <radialGradient id="lb-bloom" cx="378" cy="160" r="210" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FF6C24" stop-opacity=".22"/>
      <stop offset="45%" stop-color="#C83B12" stop-opacity=".08"/>
      <stop offset="100%" stop-color="#040507" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="lb-wave-hot" x1="0" y1="64" x2="0" y2="256" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#AE2A0D"/>
      <stop offset="18%" stop-color="#F25C1F"/>
      <stop offset="40%" stop-color="#FFA52E"/>
      <stop offset="50%" stop-color="#FFE496"/>
      <stop offset="60%" stop-color="#FFA52E"/>
      <stop offset="82%" stop-color="#F25C1F"/>
      <stop offset="100%" stop-color="#AE2A0D"/>
    </linearGradient>
    <linearGradient id="lb-wave-dim" x1="0" y1="64" x2="0" y2="256" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#4A1D12"/>
      <stop offset="22%" stop-color="#8A391C"/>
      <stop offset="43%" stop-color="#BA602B"/>
      <stop offset="50%" stop-color="#D98B48"/>
      <stop offset="57%" stop-color="#BA602B"/>
      <stop offset="78%" stop-color="#8A391C"/>
      <stop offset="100%" stop-color="#4A1D12"/>
    </linearGradient>
    <linearGradient id="lb-env-hot" x1="0" y1="90" x2="0" y2="230" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#F25C1F" stop-opacity=".04"/>
      <stop offset="50%" stop-color="#FFAF3A" stop-opacity=".24"/>
      <stop offset="100%" stop-color="#F25C1F" stop-opacity=".04"/>
    </linearGradient>
    <linearGradient id="lb-env-dim" x1="0" y1="90" x2="0" y2="230" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#A64820" stop-opacity=".02"/>
      <stop offset="50%" stop-color="#C97336" stop-opacity=".1"/>
      <stop offset="100%" stop-color="#A64820" stop-opacity=".02"/>
    </linearGradient>
    <linearGradient id="lb-sweep" x1="296" y1="0" x2="380" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FF6B24" stop-opacity="0"/>
      <stop offset="75%" stop-color="#FF6B24" stop-opacity=".06"/>
      <stop offset="100%" stop-color="#FF8742" stop-opacity=".19"/>
    </linearGradient>
    <linearGradient id="lb-head" x1="0" y1="30" x2="0" y2="278" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFF0C4"/>
      <stop offset="18%" stop-color="#FF833D"/>
      <stop offset="50%" stop-color="#FFAD54"/>
      <stop offset="85%" stop-color="#F25C1F"/>
      <stop offset="100%" stop-color="#FF8B4C"/>
    </linearGradient>
    <linearGradient id="lb-sheen" x1="0" y1="16" x2="0" y2="112" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity=".045"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="lb-played"><rect x="24" y="44" width="356" height="232"/></clipPath>
    <clipPath id="lb-queued"><rect x="380" y="44" width="196" height="232"/></clipPath>
    <path id="lb-env" d="M32 155 L42 126 L57 146 L72 141 L87 148 L102 114 L117 139 L132 141 L147 152 L167 119 L187 146 L202 128 L217 144 L237 104 L257 140 L267 130 L282 149 L302 111 L322 141 L337 118 L352 128 L377 88 L397 128 L412 121 L432 144 L437 118 L457 144 L467 131 L482 146 L502 114 L522 142 L542 150 L567 157 L567 163 L542 170 L522 178 L502 204 L482 174 L467 188 L457 175 L437 200 L432 175 L412 197 L397 190 L377 230 L352 190 L337 200 L322 178 L302 207 L282 170 L267 188 L257 179 L237 214 L217 175 L202 190 L187 173 L167 199 L147 167 L132 178 L117 180 L102 204 L87 171 L72 178 L57 173 L42 192 L32 165 Z"/>
    <path id="lb-bars" d="M32 150V169M37 144V174M42 112V204M47 122V196M52 132V186M57 140V182M62 146V173M67 141V178M72 134V184M77 142V177M82 148V171M87 144V175M92 136V183M97 126V191M102 96V220M107 108V209M112 123V195M117 133V185M122 138V180M127 129V189M132 135V184M137 143V176M142 147V172M147 149V170M152 145V174M157 139V179M162 132V186M167 102V215M172 115V202M177 127V191M182 137V182M187 142V177M192 135V184M197 124V194M202 116V201M207 122V196M212 132V187M217 139V180M222 131V187M227 118V199M232 104V213M237 86V230M242 99V218M247 114V204M252 126V192M257 134V185M262 125V193M267 119V198M272 131V188M277 141V178M282 146V173M287 142V177M292 133V185M297 121V196M302 94V222M307 106V211M312 119V199M317 129V190M322 135V184M327 126V192M332 112V205M337 102V215M342 111V207M347 122V196M352 116V202M357 103V214M362 90V227M367 80V236M372 72V244M377 67V249M382 76V240M387 89V228M392 104V214M397 116V202M402 125V193M407 117V201M412 107V210M417 113V205M422 126V192M427 136V183M432 140V179M437 102V215M442 113V205M447 124V194M452 134V185M457 140V179M462 132V186M467 121V197M472 127V191M477 137V182M482 142V177M487 135V184M492 122V196M497 108V209M502 96V220M507 109V208M512 121V197M517 131V188M522 138V181M527 133V186M532 139V180M537 144V175M542 147V172M547 149V170M552 151V168M557 153V167M562 154V165M567 156V164"/>
    <path id="lb-core" d="M32 156V164M37 154V166M42 141V178M47 145V175M52 149V171M57 152V168M62 155V165M67 153V167M72 150V170M77 153V167M82 155V165M87 154V166M92 151V169M97 147V173M102 135V184M107 140V180M112 146V174M117 150V170M122 152V168M127 148V172M132 150V170M137 154V166M142 155V165M147 156V164M152 154V166M157 152V168M162 149V171M167 137V182M172 142V177M177 147V173M182 151V169M187 153V167M192 150V170M197 146V174M202 143V177M207 145V175M212 149V171M217 152V168M222 149V171M227 144V176M232 138V181M237 131V188M242 136V183M247 142V178M252 147V173M257 150V170M262 146V174M267 144V176M272 149V171M277 153V167M282 155V165M287 153V167M292 149V171M297 145V175M302 134V185M307 139V181M312 144V176M317 148V172M322 150V170M327 147V173M332 141V179M337 137V182M342 141V179M347 145V175M352 143V177M357 138V182M362 132V187M367 128V191M372 125V194M377 123V196M382 127V192M387 132V187M392 138V182M397 143V177M402 146V174M407 143V177M412 139V181M417 141V179M422 147V173M427 151V169M432 152V168M437 137V182M442 142V178M447 146V174M452 150V170M457 152V168M462 149V171M467 145V175M472 147V173M477 151V169M482 153V167M487 150V170M492 145V175M497 140V180M502 135V184M507 140V180M512 145V175M517 149V171M522 152V168M527 150V170M532 152V168M537 154V166M542 155V165M547 156V164M552 157V163M557 157V163M562 158V162M567 158V162"/>
  </defs>

  <rect x="16" y="16" width="568" height="288" rx="10" fill="url(#lb-screen)" stroke="#1E212B" stroke-width="1"/>
  <rect x="17" y="17" width="566" height="27" rx="9" fill="#090A0E"/>
  <ellipse cx="378" cy="160" rx="205" ry="102" fill="url(#lb-bloom)"/>

  <line x1="17" y1="44" x2="583" y2="44" stroke="#1C1F29" stroke-width="1"/>
  <line x1="17" y1="276" x2="583" y2="276" stroke="#1A1D26" stroke-width="1"/>

  <line x1="28" y1="43.5" x2="572" y2="43.5" stroke="#222530" stroke-width="1.5"/>
  <line x1="28" y1="43.5" x2="380" y2="43.5" stroke="#F25C1F" stroke-width="1.5" stroke-opacity=".9"/>

  <g stroke="#141720" stroke-width="1">
    <line x1="28" y1="68" x2="572" y2="68"/>
    <line x1="28" y1="114" x2="572" y2="114"/>
    <line x1="28" y1="206" x2="572" y2="206"/>
    <line x1="28" y1="252" x2="572" y2="252"/>
  </g>
  <line x1="28" y1="160" x2="572" y2="160" stroke="#252936" stroke-width="1"/>

  <g stroke="#151822" stroke-width="1">
    <line x1="164" y1="44" x2="164" y2="276"/>
    <line x1="300" y1="44" x2="300" y2="276"/>
    <line x1="436" y1="44" x2="436" y2="276"/>
  </g>
  <g stroke="#11141C" stroke-width="1" stroke-dasharray="2 5">
    <line x1="96" y1="44" x2="96" y2="276"/>
    <line x1="232" y1="44" x2="232" y2="276"/>
    <line x1="368" y1="44" x2="368" y2="276"/>
    <line x1="504" y1="44" x2="504" y2="276"/>
  </g>

  <g stroke="#4B5161" stroke-width="1">
    <path d="M28 33v11M164 33v11M300 33v11M436 33v11M572 33v11"/>
  </g>
  <g stroke="#2B2F3C" stroke-width="1">
    <path d="M62 37v7M96 36v8M130 37v7M198 37v7M232 36v8M266 37v7M334 37v7M368 36v8M402 37v7M470 37v7M504 36v8M538 37v7"/>
  </g>
  <g stroke="#1E212B" stroke-width="1">
    <path d="M45 40v4M79 40v4M113 40v4M147 40v4M181 40v4M215 40v4M249 40v4M283 40v4M317 40v4M351 40v4M385 40v4M419 40v4M453 40v4M487 40v4M521 40v4M555 40v4"/>
  </g>
  <g fill="#6B7282" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="9" letter-spacing=".06em">
    <text x="33" y="32">01</text>
    <text x="169" y="32">02</text>
    <text x="305" y="32">03</text>
    <text x="441" y="32">04</text>
  </g>

  <g stroke="#2C303D" stroke-width="1">
    <path d="M576 68h5M578 91h3M576 114h5M578 137h3M575 160h6M578 183h3M576 206h5M578 229h3M576 252h5"/>
  </g>

  <g stroke="#232734" stroke-width="1">
    <path d="M28 276v10M62 276v5M96 276v7M130 276v5M164 276v10M198 276v5M232 276v7M266 276v5M300 276v10M334 276v5M368 276v7M402 276v5M436 276v10M470 276v5M504 276v7M538 276v5M572 276v10"/>
  </g>
  <line x1="28" y1="292" x2="572" y2="292" stroke="#181A22" stroke-width="1"/>
  <line x1="28" y1="292" x2="380" y2="292" stroke="#F25C1F" stroke-width="1.2" stroke-opacity=".5"/>

  <rect x="296" y="44" width="84" height="232" fill="url(#lb-sweep)"/>

  <g clip-path="url(#lb-played)">
    <use href="#lb-env" fill="url(#lb-env-hot)"/>
    <use href="#lb-bars" stroke="url(#lb-wave-hot)" stroke-width="2.5" stroke-linecap="round"/>
    <use href="#lb-core" stroke="#FFE7A6" stroke-opacity=".52" stroke-width="1.3" stroke-linecap="round"/>
  </g>

  <g clip-path="url(#lb-queued)">
    <use href="#lb-env" fill="url(#lb-env-dim)"/>
    <use href="#lb-bars" stroke="url(#lb-wave-dim)" stroke-width="2.5" stroke-linecap="round"/>
    <use href="#lb-core" stroke="#E0944D" stroke-opacity=".24" stroke-width="1.2" stroke-linecap="round"/>
  </g>

  <g stroke="#F25C1F" stroke-width="1.4" stroke-linecap="square" stroke-opacity=".7">
    <path d="M27 64v-11h11"/>
    <path d="M573 64v-11h-11"/>
    <path d="M27 256v11h11"/>
    <path d="M573 256v11h-11"/>
  </g>

  <rect x="377" y="44" width="6" height="232" fill="#FF6B24" fill-opacity=".2"/>
  <line x1="380" y1="33" x2="380" y2="276" stroke="url(#lb-head)" stroke-width="1.6"/>
  <path d="M374.5 24.5h11v7.5l-5.5 6.5-5.5-6.5v-7.5z" fill="#F25C1F" stroke="#FFB882" stroke-width=".75"/>
  <line x1="377" y1="27.5" x2="383" y2="27.5" stroke="#FFE3C4" stroke-width="1" stroke-linecap="round"/>
  <circle cx="380" cy="160" r="6" fill="#FF6D24" fill-opacity=".24"/>
  <circle cx="380" cy="160" r="2.6" fill="#FFF3D1"/>
  <path d="M380 272.5l3.5 3.5-3.5 3.5-3.5-3.5z" fill="#FF814C"/>

  <rect x="17" y="17" width="566" height="96" rx="9" fill="url(#lb-sheen)"/>
</svg>`
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="account-version" content="3"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | ${site}</title>
<style>
*,*::before,*::after{box-sizing:border-box}
:root{
  --bg:#09090B;
  --chassis:#111216;
  --chassis-hi:#171920;
  --screen:#050507;
  --fg:#F5F6F8;
  --muted:#959BA8;
  --dim:#676E7D;
  --accent:#F25C1F;
  --accent-hi:#FF7E42;
  --amber:#F7A928;
  --line:rgba(255,255,255,.085);
  --line-warm:rgba(242,92,31,.32);
  --sans:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
  --mono:ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,monospace;
}
[hidden]{display:none!important}
html{color-scheme:dark;background:var(--bg)}
body{
  margin:0;
  min-height:100vh;
  min-height:100svh;
  display:flex;
  flex-direction:column;
  color:var(--fg);
  font:400 15px/1.6 var(--sans);
  -webkit-font-smoothing:antialiased;
  background:
    radial-gradient(62% 48% at 32% 46%,rgba(242,92,31,.11),transparent 70%),
    radial-gradient(45% 42% at 78% 18%,rgba(247,169,40,.055),transparent 68%),
    radial-gradient(circle at 1px 1px,rgba(255,255,255,.032) 1px,transparent 0) 0 0/22px 22px,
    var(--bg);
}

.topbar{
  width:100%;
  border-bottom:1px solid var(--line);
  background:rgba(9,9,11,.78);
  backdrop-filter:blur(10px);
}
.topbar-in{
  max-width:1080px;
  margin:0 auto;
  padding:0 clamp(18px,4vw,40px);
  height:62px;
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:16px;
}
.brand{
  display:inline-flex;
  align-items:center;
  gap:10px;
  color:var(--fg);
  font:700 17px/1 var(--sans);
  letter-spacing:-.025em;
  text-decoration:none;
}
.brand-mark{display:block;flex:none}
.site-meta{
  display:inline-flex;
  align-items:center;
  gap:8px;
  font:500 12px/1 var(--mono);
  letter-spacing:.03em;
  color:var(--dim);
  white-space:nowrap;
  overflow:hidden;
  text-overflow:ellipsis;
}
.site-meta::before{
  content:"";
  width:6px;
  height:6px;
  border-radius:50%;
  flex:none;
  background:var(--accent);
  box-shadow:0 0 8px rgba(242,92,31,.75);
}

.stage{
  flex:1 0 auto;
  width:100%;
  max-width:1080px;
  margin:0 auto;
  padding:clamp(28px,5.5vw,68px) clamp(18px,4vw,40px);
  display:grid;
  align-content:center;
}
.stage--auth{
  grid-template-columns:minmax(0,1.22fr) minmax(300px,400px);
  gap:clamp(32px,5vw,76px);
  align-items:center;
}
.stage--privacy{
  max-width:740px;
  align-content:start;
  padding-top:clamp(32px,6vw,64px);
}

.hero{min-width:0}
.console-chassis{
  position:relative;
  margin:0;
  padding:12px 12px 14px;
  border-radius:16px;
  background:linear-gradient(180deg,var(--chassis-hi) 0%,var(--chassis) 18%,#0C0D11 100%);
  border:1px solid #242731;
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.075),
    inset 0 -1px 0 rgba(0,0,0,.6),
    0 34px 90px rgba(0,0,0,.72),
    0 0 64px rgba(242,92,31,.09);
}
.console-chassis::after{
  content:"";
  position:absolute;
  left:26px;
  right:26px;
  bottom:-1px;
  height:1px;
  background:linear-gradient(90deg,transparent,rgba(242,92,31,.55),transparent);
}
.console-strip{
  display:flex;
  align-items:center;
  justify-content:space-between;
  padding:2px 6px 10px;
}
.console-leds{
  display:flex;
  align-items:center;
  gap:7px;
}
.led-dot{
  width:6px;
  height:6px;
  border-radius:50%;
  background:var(--accent);
  box-shadow:0 0 9px rgba(242,92,31,.9);
}
.led-rail{
  width:42px;
  height:2px;
  border-radius:2px;
  background:linear-gradient(90deg,rgba(242,92,31,.65),rgba(255,255,255,.08));
}
.chassis-rivets{
  display:flex;
  align-items:center;
  gap:6px;
}
.chassis-rivets i{
  display:block;
  width:5px;
  height:5px;
  border-radius:50%;
  background:#1D202A;
  box-shadow:inset 0 1px 1px rgba(0,0,0,.8),0 1px 0 rgba(255,255,255,.05);
}
.console-svg{
  display:block;
  width:100%;
  height:auto;
  border-radius:10px;
}

.auth-panel{
  min-width:0;
  display:flex;
  flex-direction:column;
  align-items:flex-start;
  overflow-wrap:anywhere;
}
.accent-rule{
  width:28px;
  height:2px;
  border-radius:2px;
  background:var(--accent);
  margin-bottom:20px;
  box-shadow:0 0 12px rgba(242,92,31,.55);
}
h1{
  margin:0;
  color:var(--fg);
  font:700 clamp(27px,3.2vw,36px)/1.12 var(--sans);
  letter-spacing:-.035em;
}
p{
  margin:14px 0 0;
  color:var(--muted);
  font-size:15px;
  line-height:1.6;
}
p:empty,#google:empty{display:none}
.sku-line{
  width:100%;
  margin:16px 0 0;
  padding:10px 14px;
  border-radius:8px;
  border:1px solid var(--line-warm);
  border-left:2px solid var(--accent);
  background:rgba(242,92,31,.07);
  color:var(--fg);
  font:600 13.5px/1.45 var(--mono);
  font-variant-numeric:tabular-nums;
}
#intro{
  margin-top:14px;
  max-width:38ch;
  color:var(--muted);
}
#msg{
  width:100%;
  margin:22px 0 0;
  padding:11px 14px;
  border-radius:8px;
  border:1px solid var(--line);
  background:rgba(17,18,22,.82);
  color:var(--fg);
  font-size:14px;
  line-height:1.55;
  font-variant-numeric:tabular-nums;
}
#google{
  margin-top:24px;
  display:inline-flex;
  align-items:center;
  justify-content:center;
  width:fit-content;
  max-width:100%;
  background:transparent;
  color-scheme:light;
  line-height:0;
}
button{
  appearance:none;
  cursor:pointer;
  width:100%;
  min-height:44px;
  margin-top:10px;
  padding:11px 18px;
  font:600 14px/1.2 var(--sans);
  letter-spacing:-.01em;
  border-radius:8px;
  border:1px solid #2A2E3B;
  background:var(--chassis);
  color:var(--fg);
  transition:border-color .15s ease,background-color .15s ease,transform .12s ease,opacity .15s ease;
}
#pay,#pay[hidden]+#out{margin-top:18px}
button:hover:not(:disabled){
  border-color:var(--accent-hi);
  background:var(--chassis-hi);
}
button:active:not(:disabled){transform:translateY(.5px)}
button:disabled{opacity:.55;cursor:not-allowed}
#pay{
  background:var(--accent);
  border-color:var(--accent);
  color:#0B0B0D;
  font-weight:700;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 10px 28px rgba(242,92,31,.26);
}
#pay:hover:not(:disabled){
  background:#FF6E30;
  border-color:#FF6E30;
}
a{
  color:var(--accent-hi);
  text-underline-offset:4px;
}
a:focus-visible,button:focus-visible{
  outline:2px solid var(--accent-hi);
  outline-offset:3px;
}

.privacy-card{
  width:100%;
  margin-top:24px;
  padding:clamp(22px,4vw,36px);
  border-radius:14px;
  background:linear-gradient(180deg,var(--chassis-hi),var(--chassis) 24%);
  border:1px solid #232630;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 24px 70px rgba(0,0,0,.55);
}
.privacy-card p:first-child{margin-top:0}
.privacy-card p{color:#C8CDD8}
.back-link{
  display:inline-flex;
  align-items:center;
  margin-top:22px;
  padding:10px 16px;
  border-radius:8px;
  border:1px solid var(--line-warm);
  background:rgba(242,92,31,.08);
  color:var(--accent-hi);
  font:600 14px/1.2 var(--sans);
  text-decoration:none;
  transition:border-color .15s ease,background-color .15s ease;
}
.back-link:hover{
  border-color:var(--accent-hi);
  background:rgba(242,92,31,.15);
}

footer{
  width:100%;
  border-top:1px solid var(--line);
  margin-top:auto;
}
.footer-in{
  max-width:1080px;
  margin:0 auto;
  padding:18px clamp(18px,4vw,40px) max(18px,env(safe-area-inset-bottom));
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:16px;
  font-size:13px;
}
footer a{
  text-decoration:none;
  font-weight:500;
  padding:6px 0;
}
footer a:hover{text-decoration:underline}
footer a:last-child{color:var(--muted)}
footer a:last-child:hover{color:var(--fg)}

@media(max-width:860px){
  .stage--auth{
    grid-template-columns:1fr;
    gap:clamp(26px,4svh,38px);
    padding-top:24px;
    padding-bottom:40px;
  }
  .console-chassis{padding:9px 9px 11px;border-radius:14px}
  .console-strip{padding:1px 4px 8px}
  .accent-rule{margin-bottom:16px}
}
@media(max-width:460px){
  .topbar-in{height:54px}
  .site-meta{display:none}
  .stage--auth{
    gap:clamp(22px,3.8svh,34px);
    padding-top:18px;
    padding-bottom:28px;
  }
  #google{margin-top:22px}
}
@media(prefers-reduced-motion:reduce){
  button,.back-link{transition:none}
}
</style>
<header class="topbar"><div class="topbar-in"><div class="brand">${logoSvg}<span>LoopBatch</span></div><div class="site-meta">${site}</div></div></header>
<main class="stage ${privacy?'stage--privacy':'stage--auth'}">
${privacy?`<div class="auth-panel"><div class="accent-rule"></div><h1 id="heading">${title}</h1><div class="privacy-card"><p>${app} provides Google sign-in for paid purchases on ${app==='LoopBatch'?site:'ArcanaPair, MapYourStars, BulkTechStack and CouchLobby'}. Free tools require no account.</p>
<p>Google receives a sign-in request when you visit the account page. We verify your Google ID token and use a separate identifier for each site to associate orders and restore paid access. We do not store the token, your full email or profile picture. A secure first-party cookie and a masked account label identify your session for up to 30 days. Sign out to end it.</p>
<p>We keep order references, the site-specific account identifier and payment status for access, refunds and accounting. Waffo processes payment separately. We do not send Google credentials to Waffo or use them for ads. Files and chart details stay on your device.</p>
<p>Contact <a href="mailto:qq1411919280@gmail.com">purchase support</a> for access or deletion requests. Records required for accounting or disputes may be retained.</p><a class="back-link" href="/api/pay/account">Back to account</a></div></div>`:`<section class="hero" aria-hidden="true"><figure class="console-chassis"><div class="console-strip"><div class="console-leds"><span class="led-dot"></span><span class="led-rail"></span></div><div class="chassis-rivets"><i></i><i></i></div></div>${consoleSvg}</figure></section>
<section class="auth-panel"><div class="accent-rule"></div><h1 id="heading">${title}</h1>
<p class="sku-line">${sku?sku.replaceAll('_',' ')+' · $'+(prices[sku]/100).toFixed(2)+' USD before tax':''}</p>
<p id="intro">Use the same Google account to buy and restore paid LoopBatch access. Free BPM tools need no account.</p>
<p id="msg" role="status">Checking your account…</p><div id="google"></div>
<button id="pay" hidden>Continue to Waffo</button><button id="out" hidden>Sign out</button>
<script nonce="${nonce}">
const sku=${JSON.stringify(sku)}, el=id=>document.getElementById(id)
const say=text=>el('msg').textContent=text
const seenAuthReasons=new Set()
const seenMicroscopeAuth=new Set()
const CHECKOUT_ERROR_REASONS=new Set(['already_owned','account_changed','not_ready','invalid_checkout','temporarily_unavailable','invalid_redirect','receipt_unconfirmed'])
async function call(path,data,headers={}){
  const r=await fetch('/api/pay/'+path,{cache:'no-store',headers:{'Content-Type':'application/json',...headers},method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(25000)})
  if(!r.ok){
    let code=''
    try{const errBody=await r.json();if(typeof errBody?.error==='string')code=errBody.error}catch{}
    const err=Error('request failed')
    err.code=code
    throw err
  }
  return r.json()
}
function reportAccountEvent(name,reason){
  // Checkout creation is recorded server-side in /api/pay/checkout after Waffo
  // returns a verified session. This page only reports auth_required and
  // checkout_error reason enums, honoring DNT/GPC without account/order PII.
  try{
    if(!${aggregate} || sku!=='pro' || navigator.globalPrivacyControl || navigator.msDoNotTrack==='1' ||
       window.doNotTrack==='1' || ['1','yes'].includes(navigator.doNotTrack))return
    if(name==='auth_required'){
      if(seenAuthReasons.has(reason))return
      seenAuthReasons.add(reason)
    }
    const props={surface:'account_checkout',moment:'page',offer_id:'pro',plan_id:'pro',variant:'lb_pro_anchor_v1',reason,...(navigator.webdriver?{probe:1}:{})}
    void fetch('/api/_site/events',{method:'POST',keepalive:true,credentials:'omit',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({name,path:'/api/pay/account',props})}).catch(()=>{})
  }catch{ /* Checkout and sign-in must work even when analytics is blocked. */ }
}
function reportMicroscope(name,extra={}){
  // First-party /api/events microscope funnel (HLO-1438): zero PII, DNT/GPC aware,
  // never aliases event names and never touches /api/_site/events contracts.
  try{
    if(!${aggregate} || sku!=='pro' || navigator.globalPrivacyControl || navigator.msDoNotTrack==='1' ||
       window.doNotTrack==='1' || ['1','yes'].includes(navigator.doNotTrack))return
    if(name==='auth_wall_hit'){
      const reason=typeof extra.reason==='string'?extra.reason:''
      if(reason){
        if(seenMicroscopeAuth.has(reason))return
        seenMicroscopeAuth.add(reason)
      }
    }
    const props={sku:'pro',surface:'account_checkout',...extra,...(navigator.webdriver?{probe:1}:{})}
    void fetch('/api/events',{method:'POST',keepalive:true,credentials:'omit',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({name,path:'/api/pay/account',props})}).catch(()=>{})
  }catch{ /* Measurement must never interrupt sign-in or Waffo redirect. */ }
}
async function start(){
  const p=await call('plan')
  if(!p.account){
    el('heading').textContent=sku?'Sign in to continue':'Sign in with Google'
    say('Loading Google sign-in…')
    reportAccountEvent('auth_required','sign_in_prompt')
    reportMicroscope('auth_wall_hit',{reason:'sign_in_prompt'})
    const back=el('back')
    if(back)back.onclick=()=>reportAccountEvent('auth_required','sign_in_cancelled')
    const script=document.createElement('script')
    script.src='https://accounts.google.com/gsi/client'
    script.onerror=()=>{reportAccountEvent('auth_required','google_script_error');say('Google could not load. Check your connection and reload.')}
    script.onload=()=>{
      google.accounts.id.initialize({client_id:'${client}',nonce:'${challengeHash}',auto_select:false,callback:async ({credential})=>{
        try{await call('login',{credential,challenge:'${challengeHash}'});if(!(await call('plan')).account)throw Error();location.reload()}
        catch{reportAccountEvent('auth_required','sign_in_failed');say('Sign-in failed. Allow cookies and reload to try again.')}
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
  let submitting=false
  el('pay').onclick=async()=>{
    if(submitting)return
    submitting=true
    el('pay').disabled=true
    try{
      sessionStorage.removeItem('loopbatch.waffo.ref.v1')
      const {redirect,ref}=await call('checkout',{sku,confirmation:p.account.confirmation})
      const target=new URL(redirect)
      if(target.protocol !== 'https:' || target.port || target.username || target.password ||
         !['waffo.ai', 'waffo.com'].some(domain =>
           target.hostname === domain || target.hostname.endsWith('.' + domain)) ||
         !/^[a-f0-9-]{36}$/.test(ref)){
        const err=Error('invalid_redirect')
        err.code='invalid_redirect'
        throw err
      }
      if((await call('plan',null,{'X-Checkout-Ref':ref})).receiptStatus!=='pending'){
        const err=Error('receipt_unconfirmed')
        err.code='receipt_unconfirmed'
        throw err
      }
      sessionStorage.setItem('loopbatch.waffo.ref.v1',ref)
      reportMicroscope('waffo_redirect',{provider:'waffo'})
      location.assign(target.href)
    }catch(err){
      const code=typeof err?.code==='string'?err.code:''
      if(code==='sign_in_required'){
        reportAccountEvent('auth_required','session_expired')
        reportMicroscope('auth_wall_hit',{reason:'session_expired'})
      }
      else reportAccountEvent('checkout_error',CHECKOUT_ERROR_REASONS.has(code)?code:'network_error')
      say('Could not start checkout. Reload to check your account and purchases.')
    }
  }
}
window.onpageshow=e=>{if(e.persisted)location.reload()}
start().catch(()=>say('Account unavailable. Reload to retry.'))
</script></section>`}
</main>
<footer><div class="footer-in"><a id="back" href="${landing}">Return to site</a><a href="/api/pay/privacy">Privacy</a></div></footer></html>`
}
