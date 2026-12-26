'use client'
import {useEffect,useMemo,useRef,useState} from 'react'
export type WaveformBuffer={getChannelData(i:number):Float32Array;sampleRate:number;duration:number;numberOfChannels?:number}
type Props={buffer?:WaveformBuffer|null;file?:File;bpm:number;active?:boolean;compact?:boolean
 previewBpm?:number|null;previewActive?:boolean;enableHotkeys?:boolean;onScaleShortcut?:(index:0|1|2)=>void}
const clamp=(x:number,min:number,max:number)=>Math.min(max,Math.max(min,x))
type LoopMode='full'|'2b'|'4b'
function modified(e:KeyboardEvent){return e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.isComposing}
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
export default function AudioWaveform({buffer,file,bpm,active=true,compact,previewBpm,previewActive,enableHotkeys,onScaleShortcut}:Props){
 const canvas=useRef<HTMLCanvasElement>(null),led=useRef<HTMLSpanElement>(null),time=useRef<HTMLSpanElement>(null)
 const meterBtn=useRef<HTMLButtonElement>(null)
 const fillL=useRef<HTMLSpanElement>(null),fillR=useRef<HTMLSpanElement>(null)
 const holdL=useRef<HTMLSpanElement>(null),holdR=useRef<HTMLSpanElement>(null)
 function clearClip(){meterBtn.current?.classList.remove('is-clipped')}
 const controls=useRef<{toggle():void;update(rate:number,click:boolean,phase:number,speed:number,mode:LoopMode,bar:number):void}|null>(null)
 const [playing,play]=useState(false),[click,metronome]=useState(false),[error,fail]=useState(false)
 const analysis=useMemo(()=>buffer?analyzeWaveform(buffer):null,[buffer])
 const safeBpm=bpm>0&&bpm<=6000?bpm:0
 const info=buffer&&analysis?specs(buffer,safeBpm,analysis.globalPeak):null
 const [shift,nudge]=useState(0)
 const [loopMode,setLoopMode]=useState<LoopMode>('full'),[loopStartBar,setLoopStartBar]=useState(0)
 const [targetBpm,setTargetBpm]=useState<number|null>(null)
 useEffect(()=>{nudge(0);setLoopMode('full');setLoopStartBar(0);setTargetBpm(null);clearClip()},[buffer])
 const phaseSec=(analysis?.autoAnchorSec||0)+shift/1000
 const offsetMs=Math.round(phaseSec*1000)
 const height=!buffer?64:compact?96:112,duration=buffer?.duration||0
 const barSec=safeBpm?240/safeBpm:Infinity,totalBars=duration/barSec
 const available=(mode:LoopMode)=>mode==='full'||totalBars>=(mode==='2b'?1.5:3.5)
 const mode=available(loopMode)?loopMode:'full'
 const playbackRate=targetBpm&&safeBpm?clamp(targetBpm/safeBpm,.5,2):1
 const semi=12*Math.log2(playbackRate)
 const pace=!buffer&&previewActive&&previewBpm&&previewBpm>0?previewBpm/120:1
 const preview=!buffer&&previewActive
 useEffect(()=>{
  const el=canvas.current!,g=el.getContext('2d')!
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let width=0,frame=0,timer=0,position=0,originTime=0,originPos=0,rate=1,hover=-1,period=0,enabled=false,next=0
  let context:AudioContext|undefined,source:AudioBufferSourceNode|undefined,fftNode:AnalyserNode|undefined
  let splitter:ChannelSplitterNode|undefined,left:AnalyserNode|undefined,right:AnalyserNode|undefined
  const levels=new Float32Array(512),spectrum=new Uint8Array(256)
  const tones=new Map<OscillatorNode,GainNode>()
  const top=analysis?16:0
  let phase=0,plot=1,loopStart=0,loopEnd=duration,showLoop=false,currentMode:LoopMode='full'
  function positionAt(t:number){
   return loopStart+(originPos-loopStart+Math.max(0,t-originTime)*rate)%(loopEnd-loopStart)
  }
  function readPosition(){if(context&&source)position=positionAt(context.currentTime)}
  function channelMeter(fill:typeof fillL,hold:typeof holdL){
   let held=0,until=0
   return (node?:AnalyserNode)=>{
    let peak=0
    if(node){node.getFloatTimeDomainData(levels);for(const v of levels)peak=Math.max(peak,Math.abs(v))}
    const norm=peak>.004?clamp((20*Math.log10(peak)+48)/48,0,1):0
    if(peak>=.988)meterBtn.current?.classList.add('is-clipped')
    const now=performance.now()
    if(!node)held=until=0
    else if(norm>=held){held=norm;until=now+1100}
    else if(now>until)held=Math.max(norm,held-.015)
    if(fill.current)fill.current.style.transform=`scaleX(${norm})`
    if(hold.current)hold.current.style.left=`min(${held*100}%, calc(100% - 2px))`
   }
  }
  const meterL=channelMeter(fillL,holdL),meterR=channelMeter(fillR,holdR)
  function curtain(){
   if(!fftNode)return
   fftNode.getByteFrequencyData(spectrum)
   const gradient=g.createLinearGradient(0,height,0,top)
   gradient.addColorStop(0,'rgba(255,90,31,.24)');gradient.addColorStop(.55,'rgba(251,191,36,.09)');gradient.addColorStop(1,'rgba(251,191,36,0)')
   g.beginPath()
   for(let i=0;i<48;i++){
    const lo=Math.floor(220**(i/48)),hi=Math.ceil(220**((i+1)/48))
    let level=0
    for(let j=lo;j<=hi;j++)level=Math.max(level,spectrum[j])
    g.lineTo(plot*i/47,height-level/255*(height-top))
   }
   g.strokeStyle='rgba(255,140,90,.55)';g.stroke()
   g.lineTo(plot,height);g.lineTo(0,height);g.fillStyle=gradient;g.fill()
  }
  function draw(){
   cancelAnimationFrame(frame)
   if(document.hidden||!width)return
   const gutter=analysis?(width>=240?28:0):(width>=240?26:0)
   plot=Math.max(1,width-gutter)
   const mid=(height+top)/2,amp=Math.max(8,mid-top-4)
   g.fillStyle='#050608';g.fillRect(0,0,width,height)
   g.font='8.5px ui-monospace,monospace';g.textAlign='right'
   for(const db of [0,-6,-12]){
    const y=amp*10**(db/20)
    g.fillStyle='#ffffff24'
    for(const sign of [-1,1])g.fillRect(0,Math.round(mid+y*sign),plot,1)
    if(gutter&&(db!==-12||amp>=34)){
     g.fillStyle=db?'#9ca3af':'#cbd5e1';g.fillText(db?String(db):'0 dB',width-2,Math.max(top+8,mid-y+3))
    }
   }
   curtain()
   readPosition()
   const cursor=duration?position/duration*plot:0,dx=plot/192
   const t=reduced.matches?0:performance.now()/1000*pace
   for(let i=0;i<192;i++){
    const b=analysis?.bins[i],x=i*dx
    const swell=!b&&hover>=0?1+.55*Math.exp(-(((i/192-hover)/.08)**2)):1
    const peak=b?b.peak:swell*(.1+.78*Math.sin(i*Math.PI/192)*(.5+.5*Math.cos(i*.22+t))* (.72+.28*Math.sin(i*1.3+t)))
    const rms=b?b.rms:peak*.55
    g.fillStyle=b?(b.low>=b.mid&&b.low>=b.high?'#ff5a1f':b.high>b.mid?'#fde68a':'#fbbf24'):preview?(i%28<14?'#ff8c5a':'#fde68a'):(i%28<14?'#ff5a1f':'#fbbf24')
    const lit=!b||x<cursor
    g.globalAlpha=lit?.68:.26
    g.fillRect(x,mid-peak*amp,dx*.8,2*peak*amp)
    g.globalAlpha=lit?1:.68
    g.fillRect(x,mid-rms*amp,dx*.8,2*rms*amp)
   }
   g.globalAlpha=1
   if(!analysis){
    if(hover>=0){
     const x=hover*plot
     g.fillStyle='#ff8c5a88';g.fillRect(x,0,1,height);g.fillRect(x-6,mid,12,1)
     g.textAlign='left';g.fillStyle='#fde68a';g.fillText(`${Math.round(40*300**hover)} Hz`,clamp(x+4,0,plot-48),11)
    }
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
   if(showLoop){
    const a=loopStart*plot/duration,b=loopEnd*plot/duration
    g.fillStyle='rgba(5,6,8,.56)';g.fillRect(0,top,a,height-top);g.fillRect(b,top,plot-b,height-top)
    g.fillStyle='rgba(255,90,31,.28)';g.fillRect(a,0,b-a,top)
    g.fillStyle='#ff5a1f';g.fillRect(a,top-2,b-a,2)
    g.fillStyle='#ff8c5a';g.textAlign='left';g.fillText('A',a+1,top+11);g.textAlign='right';g.fillText('B',b-1,top+11)
   }
   if(!source&&position<=.01){g.fillStyle='#fbbf24aa';g.fillRect(1,0,1,height)}
   else{g.fillStyle='#fff';g.fillRect(cursor,0,2,height)}
   if(hover>=0){
    const x=hover*plot
    g.fillStyle='#ffffffaa';g.fillRect(x,top,1,height-top);g.fillRect(x-6,mid,12,1)
    el.title=`${clock(hover*duration)} · Shift+drag to shift grid`
   }
   el.setAttribute('aria-valuenow',position.toFixed(1))
   const value=clock(position)
   if(el.getAttribute('aria-valuetext')!==value){
    el.setAttribute('aria-valuetext',value)
    time.current!.textContent=`${value} / ${clock(duration)}`
   }
   led.current!.classList.toggle('is-beat',!!source&&period>0&&((position-phase)%period+period)%period<Math.min(.1,period/2))
   meterL(left);meterR(right)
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
    const from=Math.max(next,now),pos=positionAt(from)
    let beat=Math.ceil((pos-phase)/period-1e-7),point=phase+beat*period
    let distance=point-pos
    if(point>=loopEnd-1e-7){
     beat=Math.ceil((loopStart-phase)/period-1e-7);point=phase+beat*period
     if(point>=loopEnd-1e-7)break
     distance=loopEnd-pos+point-loopStart
    }
    const at=from+Math.max(0,distance)/rate
    if(at>=now+.05)break
    const tone=context.createOscillator(),gain=context.createGain()
    tones.set(tone,gain);tone.onended=()=>{tones.delete(tone);tone.disconnect();gain.disconnect()}
    tone.type='triangle';tone.frequency.value=beat%4===0?1050:760
    gain.gain.setValueAtTime(.2,at);gain.gain.exponentialRampToValueAtTime(.001,at+.035)
    tone.connect(gain).connect(context.destination);tone.start(at);tone.stop(at+.04)
    next=at+.00001
   }
  }
  function clearClicks(){
   for(const [tone,gain] of tones){tone.onended=null;tone.stop();tone.disconnect();gain.disconnect()}
   tones.clear()
  }
  function disconnect(){
   clearClicks();clearInterval(timer);cancelAnimationFrame(frame)
   if(source){source.onended=null;try{source.stop()}catch{}source.disconnect()}
   fftNode?.disconnect();splitter?.disconnect();left?.disconnect();right?.disconnect()
   source=fftNode=splitter=left=right=undefined
  }
  function stop(){
   readPosition();disconnect();void context?.close().catch(()=>{});context=undefined;play(false)
   meterL();meterR();led.current?.classList.remove('is-beat')
  }
  function outside(){return position<loopStart||position>=loopEnd}
  function start(audio:AudioBuffer,ctx:AudioContext){
   if(showLoop&&outside())position=loopStart
   source=ctx.createBufferSource();source.buffer=audio;source.loop=true
   source.loopStart=loopStart;source.loopEnd=loopEnd;source.playbackRate.value=rate
   fftNode=ctx.createAnalyser();fftNode.fftSize=512;fftNode.smoothingTimeConstant=.78
   source.connect(fftNode).connect(ctx.destination)
   splitter=ctx.createChannelSplitter(2);source.connect(splitter)
   left=ctx.createAnalyser();right=ctx.createAnalyser();left.fftSize=right.fftSize=512
   splitter.connect(left,0);splitter.connect(right,audio.numberOfChannels===1?0:1)
   originTime=next=ctx.currentTime+.01;originPos=position;source.start(next,position)
   schedule();timer=window.setInterval(schedule,25);draw()
  }
  async function toggle(){
   if(context){stop();draw();return}
   if(!active||!buffer||!duration||document.hidden)return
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
   if(showLoop&&outside()){showLoop=false;loopStart=0;loopEnd=duration;setLoopMode('full')}
   if(context&&source?.buffer){
    const audio=source.buffer
    disconnect();start(audio,context)
   }else draw()
  }
  function key(e:KeyboardEvent){
   if(modified(e)||e.shiftKey||!active)return
   if(e.key===' '||e.code==='Space'){e.stopPropagation();if(!e.repeat)void toggle()}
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
  function jump(e:MouseEvent){
   if(suppress||e.shiftKey)return
   el.focus()
   const seconds=e.offsetX/plot*duration,bar=period*4
   if(e.offsetY<=top&&bar&&duration/bar>=1.5){
    setLoopStartBar(Math.max(0,Math.round((seconds-phase)/bar)))
    if(currentMode==='full')setLoopMode('2b')
   }else seek(seconds)
  }
  function visibility(){if(document.hidden)stop();else resize()}
  controls.current={toggle,update(bpm,on,anchor,speed,mode,bar){
   const now=context?.currentTime||0
   if(source)position=positionAt(now)
   clearClicks();period=bpm?60/bpm:0;enabled=on;phase=anchor;rate=speed
   currentMode=mode;showLoop=mode!=='full'
   const length=(mode==='4b'?4:2)*period*4
   const lastBar=Math.max(0,Math.floor((duration-length-phase)/(4*period)+1e-7))
   loopStart=showLoop?clamp(phase+Math.min(bar,lastBar)*4*period,0,Math.max(0,duration-length)):0
   loopEnd=showLoop?Math.min(duration,loopStart+length):duration
   if(source&&context){
    source.loopStart=loopStart;source.loopEnd=loopEnd
    if(outside()&&source.buffer){
     const audio=source.buffer;disconnect();start(audio,context);return
    }
    source.playbackRate.setValueAtTime(rate,now)
    originTime=Math.max(originTime,now);originPos=position;next=originTime
   }
   schedule();draw()
  }}
  fail(false);resize()
  const observer=new ResizeObserver(resize);observer.observe(el)
  document.addEventListener('visibilitychange',visibility);reduced.addEventListener('change',draw)
  if(buffer){el.addEventListener('keydown',key);el.addEventListener('pointerdown',down);el.addEventListener('lostpointercapture',release);el.addEventListener('click',jump)}
   window.addEventListener('pagehide',stop);el.addEventListener('pointermove',move);el.addEventListener('pointerleave',leave)
  return ()=>{
   controls.current=null;observer.disconnect();stop()
   document.removeEventListener('visibilitychange',visibility);reduced.removeEventListener('change',draw)
   el.removeEventListener('keydown',key);el.removeEventListener('pointerdown',down);el.removeEventListener('lostpointercapture',release);el.removeEventListener('click',jump)
   window.removeEventListener('pagehide',stop);el.removeEventListener('pointermove',move);el.removeEventListener('pointerleave',leave)
  }
 },[active,analysis,buffer,duration,file,height,pace,preview])
 useEffect(()=>controls.current?.update(safeBpm,click,phaseSec,playbackRate,mode,loopStartBar),[active,safeBpm,phaseSec,buffer,click,file,height,pace,preview,playbackRate,mode,loopStartBar])
 useEffect(()=>{
  if(!enableHotkeys||!buffer||!active)return
  function shortcut(e:KeyboardEvent){
   const target=e.target instanceof HTMLElement?e.target:null
   if(modified(e)||target?.isContentEditable||target?.closest('input,textarea,select'))return
   const direction=e.code==='BracketLeft'||['[','{'].includes(e.key)?-1:e.code==='BracketRight'||[']','}'].includes(e.key)?1:0
   if(direction)nudge(v=>v+direction*(e.shiftKey?1:10))
   else if(e.shiftKey)return
   else if(e.code==='Space'||e.key===' '){
    if(target?.closest('button,a,summary'))return
    if(!e.repeat)controls.current?.toggle()
   }else if(e.key.toLowerCase()==='m'){if(!e.repeat)metronome(v=>!v)}
   else if(onScaleShortcut&&/^[123]$/.test(e.key))onScaleShortcut((Number(e.key)-1) as 0|1|2)
   else return
   e.preventDefault()
  }
  window.addEventListener('keydown',shortcut)
  return ()=>window.removeEventListener('keydown',shortcut)
 },[enableHotkeys,buffer,active,onScaleShortcut])
 return <div className={`wf-panel${compact?' is-compact':''}${buffer?'':' is-standby oled-wave'}`}>
  <canvas className="wf-canvas" ref={canvas} style={{height}} {...(buffer?{role:'slider',tabIndex:0,'aria-label':'Loop position. Space to play or pause, arrows to seek','aria-valuemin':0,'aria-valuemax':Math.ceil(duration*10)/10,'aria-valuenow':0}:{'aria-hidden':true})}/>
  {buffer&&info&&<><div className="wf-transport" style={{flexWrap:'wrap'}}>
   <button type="button" className="wf-btn wf-play-btn" aria-pressed={playing} disabled={!active} onClick={()=>controls.current?.toggle()}>
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="currentColor"><path d={playing?'M2 1h3v10H2zM7 1h3v10H7z':'M2 1l9 5-9 5z'}/></svg> {playing?'Pause':'Play'}</button>
   <button type="button" className="wf-btn" aria-pressed={click} title="Metronome during playback" onClick={()=>metronome(!click)}>
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M2 14L6 2h3l4 12zM7 12l7-10M3 11h9"/></svg> Click</button>
   <span className="wf-led" ref={led}/><span className="wf-time" ref={time}>00:00.0 / {clock(duration)}</span>
   <button type="button" className="wf-meter" ref={meterBtn} onClick={clearClip} title="Clear clip indicator" aria-label="Clear clip indicator">
    {(['L','R'] as const).map(ch=><span key={ch} className="wf-meter-rail"><i className="wf-meter-ch">{ch}</i>
     <span className="wf-meter-track"><span className="wf-meter-fill" ref={ch==='L'?fillL:fillR}/><span className="wf-meter-hold" ref={ch==='L'?holdL:holdR}/></span>
    </span>)}
    <span className="wf-meter-clip">CLIP</span>
   </button>
   <div className="wf-pro-bar">
   <div className="wf-nudge-group" role="group" aria-label="Beat grid offset">
    <span className="wf-grid-label">GRID</span>
    <button type="button" className="wf-nudge" aria-label="Shift grid -10 ms" onClick={()=>nudge(v=>v-10)}>◄</button>
    <span className="wf-grid-readout">{signed(shift)}</span>
    <button type="button" className="wf-nudge" aria-label="Shift grid +10 ms" onClick={()=>nudge(v=>v+10)}>►</button>
    {shift!==0&&<button type="button" className="wf-nudge-reset" aria-label="Reset beat grid to auto anchor" onClick={()=>nudge(0)}>↺</button>}
   </div>
   <div className="wf-seg" role="group" aria-label="Loop length"><span className="wf-seg-label">LOOP</span>
    {(['full','2b','4b'] as const).map(m=><button type="button" key={m} className="wf-seg-btn" disabled={!available(m)} aria-pressed={mode===m} onClick={()=>setLoopMode(m)}>{m==='full'?'Full':m.toUpperCase()}</button>)}
   </div>
   <div className="wf-seg wf-varispeed" role="group" aria-label="Playback speed in BPM"><span className="wf-seg-label">SPEED</span>
    {[null,90,120,128,140].map(v=><button type="button" key={v||0} className="wf-seg-btn" disabled={!!v&&!safeBpm} aria-pressed={targetBpm===v} onClick={()=>setTargetBpm(v)}>{v??'1×'}</button>)}
   </div>
   </div>
   {error&&<span role="alert">Playback unavailable.</span>}
  </div>
  <div className="wf-specs">
   <span>{info.msPerBeat}</span><span>{info.sampleRateKhz}</span><span>{info.channels}</span><span>{info.bars}</span><span>{info.peakDb}</span>
   {offsetMs!==0&&<span>Grid {signed(offsetMs)}</span>}
   {targetBpm&&safeBpm>0&&<span className="wf-spec-accent">{playbackRate.toFixed(2)}× ({semi>=0?'+':''}{semi.toFixed(1)}st)</span>}
  </div></>}
 </div>
}
