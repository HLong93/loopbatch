import {chromium,webkit} from 'playwright'
import path from 'node:path'
import fs from 'node:fs'
const {SHIPSITE_URL:url,SHIPSITE_BROWSER:engine,SHIPSITE_FIXTURES:manifest}=process.env
const browser=await ({chromium,webkit}[engine]).launch(),controls=[],overflow=[],consoleErrors=[],failedRequests=[],realInput=[]
function test(name,ok,detail){controls.push({name,ok,detail:String(detail)})}
function wav(){let b=Buffer.alloc(44+44100*24);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);[16,65537,44100,88200,1048578].forEach((v,i)=>b.writeUInt32LE(v,16+i*4));b.write('data',36);b.writeUInt32LE(b.length-44,40);for(let i=0;i<44100*12;i++){let j=i%22050;b.writeInt16LE(24000*Math.exp(-j/900)*Math.sin(j*.012),44+i*2)}return {name:'loop.wav',mimeType:'audio/wav',buffer:b}}
try{for(const mobile of engine==='chromium'?[false,true]:[false]){
 const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile})
 if(mobile)await p.addInitScript(()=>{delete Navigator.prototype.gpu})
 p.on('console',m=>{if(m.type()==='error'&&!/report.only/i.test(m.text()))consoleErrors.push(m.text())});p.on('pageerror',e=>consoleErrors.push(e.message))
 p.on('requestfailed',r=>{if(r.url().startsWith(url))failedRequests.push(r.url()+r.failure()?.errorText)});p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(url))failedRequests.push(r.url()+r.status())})
 async function fit(){if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))overflow.push(p.url())}
 const l=s=>p.locator(s)
 await p.goto(url,{waitUntil:'networkidle'});await fit()
 if(process.env.SHOTS)await p.screenshot({path:`.cache/home${mobile}.jpg`})
 const input='input[type=file]'
 if(engine==='chromium'){
 let m=JSON.parse(manifest.startsWith('{')?manifest:fs.readFileSync(manifest,'utf8')),id='instrumental-i-dunno',f=m.fixtures[id],start=Date.now()
 await p.setInputFiles(input,path.join(process.cwd(),m.dir,f.file));await l('.figure').waitFor({timeout:480000});let bpm=parseFloat(await l('.figure').innerText()),truth=[f.truth.bpm].flat(),ok=truth.some(x=>[.5,1,2].some(k=>Math.abs(bpm-k*x)<=2));let detail=`${bpm} BPM vs ${JSON.stringify(f.truth)}`
 if(!mobile)realInput.push({tool:'loop-tempo',fixtures:[id],ok,finished:true,seconds:(Date.now()-start)/1000,detail});test('Track',ok,detail)
 }
 await p.setInputFiles(input,wav());await p.waitForFunction(()=>document.querySelector('[data-name]')?.textContent.startsWith('loop_'))
 test('File',await l('.figure').innerText()==='120 BPM',await l('.figure').innerText());await fit()
 if(process.env.SHOTS)await p.screenshot({path:`.cache/result${mobile}.jpg`})
 if(!mobile){let bounds=await l('.reading, .choices button,[data-bpm],.reading button,input[type=file]').evaluateAll(xs=>xs.map(x=>x.getBoundingClientRect().bottom+scrollY));test('First screen',Math.max(...bounds)<=900,bounds)}
 for(const [i,n] of [[0,60],[2,240],[1,120]]){await l('.choices button').nth(i).click();test('Choice '+n,await l('[data-name]').innerText()===`loop_${n}BPM.wav`,await l('[data-name]').innerText())}
 await l('[data-bpm]').fill('122');await l('.reading button').last().click();test('Confirm',(await l('.reading').innerText()).includes('Confirmed filename')&&await l('[data-name]').innerText()==='loop_122BPM.wav',await l('[data-name]').innerText())
 await l('[data-tool] summary').click();await l('[name=beats]').fill('16');await l('[name=seconds]').fill('8');let value=await l('[data-tool-output=tempo]').innerText();test('Beat count',value.includes('120 BPM, 2 beats/s'),value);await l('[data-tool] summary').click()
 await p.setInputFiles(input,{name:'bad.wav',mimeType:'audio/wav',buffer:Buffer.from('invalid')});await l('[role=alert]').first().waitFor();await l('[data-tool-action=run]').click();await l('[role=alert]').first().waitFor();test('Retry preserves edit',await l('[data-name]').innerText()==='loop_122BPM.wav',await l('[data-name]').innerText())
 await l("[data-shipsite-example]").click();await p.waitForFunction(()=>document.querySelector("[data-name]")?.textContent.startsWith("Funkorama_"));test("Example",Math.abs(parseFloat(await l(".figure").innerText())-101)<2,await l(".figure").innerText())
 await p.waitForLoadState("networkidle");await p.waitForTimeout(3000)
 for(const route of ['batch','pricing','cookies','refund','privacy','terms','contact']){await p.goto(new URL('/'+route+'/',url).href,{waitUntil:'networkidle'});await fit();await p.waitForTimeout(1600)}
 if(!mobile){await l('[name=email]').fill('qa@example.com');await l('[name=message]').fill('Automated preview verification. No reply needed.');await l('form[data-shipsite-contact] button').click();await p.waitForFunction(()=>document.querySelector('[data-shipsite-status]')?.textContent.includes('saved'));let status=await l('[data-shipsite-status]').innerText();test('Support',status.includes('Message saved'),status)}
 await p.waitForTimeout(1600);await p.close()
}}catch(e){test('Flow',false,e.message.slice(0,450))}finally{await browser.close()}
console.log('VERIFY_LIVE '+JSON.stringify({controls,overflow,consoleErrors,failedRequests,realInput}));if(controls.some(c=>!c.ok)||overflow.length+consoleErrors.length+failedRequests.length)process.exitCode=1
