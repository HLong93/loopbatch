'use client'
import {useEffect,useMemo,useRef,useState} from 'react'

export type WaveformBuffer={getChannelData(i:number):Float32Array;sampleRate:number;duration:number;numberOfChannels?:number}
type Props={buffer?:WaveformBuffer|null;file?:File;bpm:number;active?:boolean;compact?:boolean}
const clock=(seconds:number)=>{
 const ticks=Math.floor(seconds*10)
 return `${String(Math.floor(ticks/600)).padStart(2,'0')}:${String(Math.floor(ticks/10)%60).padStart(2,'0')}.${ticks%10}`
}
function analyzeWaveform(buffer:WaveformBuffer){
 const rate=buffer.sampleRate,channels=buffer.numberOfChannels||1
 const lp=1-Math.exp(-2*Math.PI*250/rate),hp=Math.exp(-2*Math.PI*2800/rate)
 const bins=Array.from({length:192},()=>({min:Infinity,max:-Infinity,peak:0,rms:0,low:0,mid:0,high:0,count:0}))
 let globalPeak=0,bestOnset=0,anchor=0,earlyPeak=0
 const windowSize=Math.max(1,Math.round(rate*.005))
 for(let c=0;c<channels;c++){
  const pcm=buffer.getChannelData(c)
  let low=0,high=0,last=0,prevPeak=0,blockPeak=0
  for(let i=0;i<pcm.length;i++){
   const x=pcm[i],abs=Math.abs(x),bin=bins[Math.floor(i*192/pcm.length)]
   low+=lp*(x-low);high=hp*(high+x-last);last=x
   const mid=x-low-high
   bin.low+=low*low;bin.high+=high*high;bin.mid+=mid*mid
   bin.min=Math.min(bin.min,x);bin.max=Math.max(bin.max,x)
   bin.peak=Math.max(bin.peak,abs);bin.rms+=x*x;bin.count++
   globalPeak=Math.max(globalPeak,abs)
   if(i<rate*.025)earlyPeak=Math.max(earlyPeak,abs)
   if(i<rate*1.5){
    blockPeak=Math.max(blockPeak,abs)
    if((i+1)%windowSize===0||i===pcm.length-1||i+1>=rate*1.5){
     const rise=blockPeak-prevPeak
     if(rise>bestOnset){bestOnset=rise;anchor=(i-i%windowSize)/rate}
     prevPeak=blockPeak;blockPeak=0
    }
   }
  }
 }
 for(const bin of bins){
  if(!bin.count)bin.min=bin.max=0
  bin.rms=Math.sqrt(bin.rms/(bin.count||1))
 }
 const autoAnchorSec=bestOnset > Math.max(0.02, globalPeak * 0.14) && earlyPeak<=Math.max(.02,globalPeak*.14) && anchor>=.025?anchor:0
 return {bins,globalPeak,autoAnchorSec}
}
function specs(buffer:WaveformBuffer,bpm:number,peak:number){
 return {
  sampleRateKhz:`${+(buffer.sampleRate/1000).toFixed(3)} kHz`,durationSec:`${buffer.duration.toFixed(2)} s`,
  peakDb:`${peak?(20*Math.log10(peak)).toFixed(1):'−∞'} dBFS`,
  bars:bpm?`${(buffer.duration*bpm/240).toFixed(1)} bars`:'— bars',
  msPerBeat:bpm?`${(60000/bpm).toFixed(1)} ms/beat`:'— ms/beat',
  channels:(buffer.numberOfChannels||1)>=2?'Stereo':'Mono'
 }
}
export function measureAudioSpecs(buffer:WaveformBuffer,bpm:number){
 return specs(buffer,bpm,analyzeWaveform(buffer).globalPeak)
}
const signed=(ms:number)=>`${ms>=0?'+':''}${ms} ms`

export default function AudioWaveform({buffer,file,bpm,active=true,compact}:Props){
 const canvas=useRef<HTMLCanvasElement>(null),led=useRef<HTMLSpanElement>(null),time=useRef<HTMLSpanElement>(null),vu=useRef<HTMLSpanElement>(null)
 const controls=useRef<{toggle():void;update(rate:number,click:boolean,phase:number):void}|null>(null)
 const [playing,play]=useState(false),[click,metronome]=useState(false),[error,fail]=useState(false)
 const analysis=useMemo(()=>buffer?analyzeWaveform(buffer):null,[buffer])
 const safeBpm=bpm>0&&bpm<=6000?bpm:0
 const info=buffer&&analysis?specs(buffer,safeBpm,analysis.globalPeak):null
 const [shift,nudge]=useState(0),[posLabel,label]=useState(0)
 useEffect(()=>{nudge(0);label(0)},[buffer])
 const phaseSec=(analysis?.autoAnchorSec||0)+shift/1000
 const offsetMs=Math.round(phaseSec*1000)
 const height=!buffer?64:compact?96:112,duration=buffer?.duration||0
 useEffect(()=>{
  const el=canvas.current!,g=el.getContext('2d')!
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let width=0,frame=0,timer=0,position=0,origin=0,hover=-1,period=0,enabled=false,next=0
  let context:AudioContext|undefined,source:AudioBufferSourceNode|undefined,meter:AnalyserNode|undefined
  const levels=new Float32Array(1024)
  const tones=new Set<OscillatorNode>()
  let phase=0,plot=0,started=0
  function readPosition(){
   if(context&&source)position=(Math.max(started,context.currentTime)-origin)%duration
  }
  function draw(){
   cancelAnimationFrame(frame)
   if(document.hidden||!width)return
   const gutter=analysis?(width>=250?24:0):(width>=240?22:0)
   plot=width-gutter
   const top=analysis?14:0,mid=(height+top)/2,amp=mid-top-5
   g.fillStyle='#050608';g.fillRect(0,0,width,height)
   g.font='9px monospace';g.textAlign='right'
   for(const db of [0,-6,-12]){
    const y=amp*10**(db/20)
    g.fillStyle='#ffffff24'
    for(const sign of [-1,1])g.fillRect(0,Math.round(mid+y*sign),plot,1)
    if(gutter){g.fillStyle='#aaaeb8';g.fillText(String(db),width-2,mid-y+3)}
   }
   if(gutter)g.fillText('dB',width-2,height-3)
   readPosition()
   const cursor=duration?position/duration*plot:0,dx=plot/192
   const t=reduced.matches?0:performance.now()/1000
   for(let i=0;i<192;i++){
    const b=analysis?.bins[i],x=i*dx
    const peak=b?b.peak:.1+.78*Math.sin(i*Math.PI/192)*(.5+.5*Math.cos(i*.22+t))* (.72+.28*Math.sin(i*1.3+t))
    const rms=b?b.rms:peak*.55
    g.fillStyle=b?(b.low>=b.mid&&b.low>=b.high?'#ff5a1f':b.high>b.mid?'#fde68a':'#fbbf24'):(i%28<14?'#ff5a1f':'#fbbf24')
    const lit=!b||x<cursor
    g.globalAlpha=lit?.68:.26
    g.fillRect(x,mid-peak*amp,dx*.8,2*peak*amp)
    g.globalAlpha=lit?1:.68
    g.fillRect(x,mid-rms*amp,dx*.8,2*rms*amp)
   }
   g.globalAlpha=1
   if(!analysis){
    if(!reduced.matches&&active)frame=requestAnimationFrame(draw)
    return
   }
   g.fillStyle='#191b21';g.fillRect(0,0,plot,top)
   if(period&&Number.isFinite(period)){
    const gap=period*plot/duration,stride=gap<3?4*Math.ceil(3/(4*gap)):1
    const first=Math.ceil(-phase/period/stride)*stride
    g.textAlign='left';g.font='10px monospace'
    let last=-30
    for(let i=first;;i+=stride){
     const x=(phase+i*period)*plot/duration
     if(x>=plot)break
     g.fillStyle=i%4?'#ffffff36':'#fbbf24ae';g.fillRect(x,i%4?top:0,1,height)
     if(!(i%4)&&x-last>=30&&x+8<plot){
      g.fillStyle='#fde68a';g.fillText(String(1+i/4),x+3,11);last=x
     }
    }
   }
   if(!source&&position<=.01){g.fillStyle='#fbbf24aa';g.fillRect(1,0,1,height)}
   else{g.fillStyle='#fff';g.fillRect(cursor,0,2,height)}
   if(hover>=0){
    const x=hover*plot
    g.fillStyle='#ffffffaa';g.fillRect(x,top,1,height-top);g.fillRect(x-6,mid,12,1)
    el.title=`${clock(hover*duration)} · Shift+drag to shift grid`
   }
   label(Math.round(position*10)/10)
   const value=clock(position)
   if(el.getAttribute('aria-valuetext')!==value){
    el.setAttribute('aria-valuetext',value)
    time.current!.textContent=`${value} / ${clock(duration)}`
   }
   led.current!.classList.toggle('is-beat',!!source&&period>0&&((position-phase)%period+period)%period<Math.min(.1,period/2))
   let peak=0
   if(meter){meter.getFloatTimeDomainData(levels);for(const v of levels)peak=Math.max(peak,Math.abs(v))}
   vu.current!.style.transform=`scaleX(${Math.min(1,peak)})`
   if(source)frame=requestAnimationFrame(draw)
  }
  function resize(){
   width=el.clientWidth
   const ratio=window.devicePixelRatio||1
   el.width=Math.round(width*ratio);el.height=height*ratio;g.setTransform(ratio,0,0,ratio,0,0);draw()
  }
  function schedule(){
   if(!context||!enabled||!period||!source)return
   const now=context.currentTime
   // Absolute audio times avoid interval drift. Restart the beat grid at the loop seam.
   while(next<now+.05){
    const elapsed=Math.max(next,now)-origin,loop=Math.floor(elapsed/duration)
    let beat=Math.ceil((elapsed-loop*duration-phase)/period-1e-7)
    let point=phase+beat*period,cycle=loop
    if(point>=duration-1e-7){
     beat=Math.ceil(-phase/period);point=phase+beat*period;cycle++
     if(point>=duration-1e-7)break
    }
    const at=origin+cycle*duration+point
    if(at>=now+.05)break
    const tone=context.createOscillator(),gain=context.createGain()
    tones.add(tone);tone.onended=()=>{tones.delete(tone);tone.disconnect();gain.disconnect()}
    tone.type='triangle';tone.frequency.value=beat%4===0?1050:760
    gain.gain.setValueAtTime(.2,at);gain.gain.exponentialRampToValueAtTime(.001,at+.035)
    tone.connect(gain).connect(context.destination);tone.start(at);tone.stop(at+.04)
    next=at+.00001
   }
  }
  function clearClicks(){
   for(const tone of tones)tone.disconnect()
   tones.clear()
  }
  function stop(){
   clearClicks()
   clearInterval(timer);cancelAnimationFrame(frame)
   readPosition()
   source?.stop();source?.disconnect();meter?.disconnect();void context?.close().catch(()=>{})
   source=undefined;context=undefined;meter=undefined;play(false)
  }
  function start(audio:AudioBuffer,ctx:AudioContext){
   source=ctx.createBufferSource();source.buffer=audio;source.loop=true
   meter=ctx.createAnalyser();meter.fftSize=levels.length
   source.connect(meter).connect(ctx.destination)
   started=next=ctx.currentTime+.01;origin=next-position;source.start(next,position)
   schedule();timer=window.setInterval(schedule,25);draw()
  }
  async function toggle(){
   if(context){stop();draw();return}
   if(!active||!buffer||document.hidden)return
   fail(false)
   let ctx:AudioContext|undefined
   try{
    ctx=context=new AudioContext();play(true);await ctx.resume()
    if(context!==ctx)return
    let audio:AudioBuffer
    if(buffer instanceof AudioBuffer)audio=buffer
    else if(buffer.getChannelData(0)?.length){
     const channels=(buffer as Partial<AudioBuffer>).numberOfChannels||1
     audio=ctx.createBuffer(channels,buffer.getChannelData(0).length,buffer.sampleRate)
     for(let i=0;i<channels;i++)audio.getChannelData(i).set(buffer.getChannelData(i))
    }else if(file)audio=await ctx.decodeAudioData(await file.arrayBuffer())
    else throw Error()
    if(context===ctx)start(audio,ctx)
   }catch{if(context===ctx){stop();fail(true)}}
  }
  function seek(seconds:number){
   position=Math.max(0,Math.min(duration-.00001,seconds))
   if(context&&source?.buffer){
    const audio=source.buffer
    clearClicks();clearInterval(timer);source.stop();source.disconnect();meter?.disconnect();start(audio,context)
   }else draw()
  }
  function key(e:KeyboardEvent){
   if(e.key===' ')void toggle()
   else if(e.key==='ArrowRight'||e.key==='ArrowUp')seek(position+(period||1))
   else if(e.key==='ArrowLeft'||e.key==='ArrowDown')seek(position-(period||1))
   else if(e.key==='Home')seek(0)
   else if(e.key==='End')seek(duration)
   else return
   e.preventDefault()
  }
  let drag:{x:number,ms:number}|undefined,suppress=false
  function down(e:PointerEvent){
   suppress=e.shiftKey
   if(!suppress)return
   el.focus();el.setPointerCapture(e.pointerId);el.classList.add('is-nudging')
   drag={x:e.clientX,ms:Math.round((phase-(analysis?.autoAnchorSec||0))*1000)}
  }
  function move(e:PointerEvent){
   if(drag)nudge(drag.ms+Math.round((e.clientX-drag.x)*duration*1000/plot))
   hover=Math.min(1,Math.max(0,e.offsetX/plot));draw()
  }
  function release(){drag=undefined;el.classList.remove('is-nudging')}
  function leave(){hover=-1;draw()}
  function jump(e:MouseEvent){if(!suppress&&!e.shiftKey){el.focus();seek(e.offsetX/plot*duration)}}
  function visibility(){if(document.hidden)stop();else resize()}
  controls.current={toggle,update(rate,on,anchor){
   clearClicks();period=rate?60/rate:0;enabled=on;phase=anchor
   next=Math.max(started,context?.currentTime||0);schedule();draw()
  }}
  fail(false);resize()
  const observer=new ResizeObserver(resize);observer.observe(el)
  document.addEventListener('visibilitychange',visibility);reduced.addEventListener('change',draw)
  if(buffer){el.addEventListener('keydown',key);el.addEventListener('pointerdown',down);el.addEventListener('pointermove',move);el.addEventListener('lostpointercapture',release);el.addEventListener('mouseleave',leave);el.addEventListener('click',jump)}
  return ()=>{
   controls.current=null;observer.disconnect();stop()
   document.removeEventListener('visibilitychange',visibility);reduced.removeEventListener('change',draw)
   el.removeEventListener('keydown',key);el.removeEventListener('pointerdown',down);el.removeEventListener('pointermove',move);el.removeEventListener('lostpointercapture',release);el.removeEventListener('mouseleave',leave);el.removeEventListener('click',jump)
  }
 },[active,analysis,buffer,duration,file,height])
 useEffect(()=>controls.current?.update(safeBpm,click,phaseSec),[active,safeBpm,phaseSec,buffer,click,file,height])
 return <div className={`wf-panel${compact?' is-compact':''}${buffer?'':' is-standby oled-wave'}`}>
  <canvas className="wf-canvas" ref={canvas} style={{height}} {...(buffer?{role:'slider',tabIndex:0,'aria-label':'Loop position. Space to play or pause, arrows to seek','aria-valuemin':0,'aria-valuemax':Math.ceil(duration*10)/10,'aria-valuenow':posLabel}:{'aria-hidden':true})}/>
  {buffer&&info&&<><div className="wf-transport" style={{flexWrap:'wrap'}}>
   <button type="button" className="wf-btn" disabled={!active} onClick={()=>controls.current?.toggle()}>
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="currentColor"><path d={playing?'M2 1h3v10H2zM7 1h3v10H7z':'M2 1l9 5-9 5z'}/></svg> {playing?'Pause':'Play'}</button>
   <button type="button" className="wf-btn" aria-pressed={click} title="Metronome during playback" onClick={()=>metronome(!click)}>
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M2 14L6 2h3l4 12zM7 12l7-10M3 11h9"/></svg> Click</button>
   <span className="wf-led" ref={led}/><span className="wf-time" ref={time}>00:00.0 / {clock(duration)}</span>
   <span className="wf-vu"><span className="wf-vu-fill" ref={vu}/></span>
   <div className="wf-nudge-group" role="group" aria-label="Beat grid offset">
    <span className="wf-grid-label">GRID</span>
    <button type="button" className="wf-nudge" aria-label="Shift grid -10 ms" onClick={()=>nudge(v=>v-10)}>◄</button>
    <span className="wf-grid-readout">{signed(shift)}</span>
    <button type="button" className="wf-nudge" aria-label="Shift grid +10 ms" onClick={()=>nudge(v=>v+10)}>►</button>
    {shift!==0&&<button type="button" className="wf-nudge-reset" aria-label="Reset beat grid to auto anchor" onClick={()=>nudge(0)}>↺</button>}
   </div>
   {error&&<span role="alert">Playback unavailable.</span>}
  </div>
  <div className="wf-specs">
   <span>{info.msPerBeat}</span><span>{info.sampleRateKhz}</span><span>{info.channels}</span><span>{info.bars}</span><span>{info.peakDb}</span>
   {offsetMs!==0&&<span>Grid {signed(offsetMs)}</span>}
  </div></>}
 </div>
}
