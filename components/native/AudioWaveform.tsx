'use client'
import {useEffect,useMemo,useRef,useState} from 'react'

export type WaveformBuffer={getChannelData(i:number):Float32Array;sampleRate:number;duration:number}
type Props={buffer?:WaveformBuffer|null;file?:File;bpm:number;active?:boolean;compact?:boolean}
const clock=(seconds:number)=>{
 const ticks=Math.floor(seconds*10)
 return `${String(Math.floor(ticks/600)).padStart(2,'0')}:${String(Math.floor(ticks/10)%60).padStart(2,'0')}.${ticks%10}`
}
function peaks(buffer:WaveformBuffer){
 const pcm=buffer.getChannelData(0),step=pcm.length/192
 return Array.from({length:192},(_,i)=>{
  const start=Math.floor(i*step),end=Math.floor((i+1)*step)
  let lo=pcm[start],hi=lo
  for(let j=start+1;j<end;j++){lo=Math.min(lo,pcm[j]);hi=Math.max(hi,pcm[j])}
  return {lo,hi}
 })
}

export default function AudioWaveform({buffer,file,bpm,active=true,compact}:Props){
 const canvas=useRef<HTMLCanvasElement>(null),led=useRef<HTMLSpanElement>(null),time=useRef<HTMLSpanElement>(null),vu=useRef<HTMLSpanElement>(null)
 const controls=useRef<{toggle():void;update(rate:number,click:boolean):void}|null>(null)
 const [playing,play]=useState(false),[click,metronome]=useState(false),[error,fail]=useState(false)
 const bins=useMemo(()=>buffer?peaks(buffer):null,[buffer])
 const height=!buffer?64:compact?96:112,duration=buffer?.duration||0
 useEffect(()=>{
  const el=canvas.current!,g=el.getContext('2d')!
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let width=0,frame=0,timer=0,position=0,origin=0,hover=-1,period=0,enabled=false,next=0
  let context:AudioContext|undefined,source:AudioBufferSourceNode|undefined,meter:AnalyserNode|undefined
  const levels=new Float32Array(1024)
  function draw(){
   cancelAnimationFrame(frame)
   if(document.hidden||!width)return
   const mid=height/2,gradient=g.createLinearGradient(0,0,width,0)
   gradient.addColorStop(0,'#fbbf24');gradient.addColorStop(1,'#ff5a1f')
   g.fillStyle='#050608';g.fillRect(0,0,width,height)
   if(!bins){
    const t=reduced.matches?0:performance.now()/1000
    g.strokeStyle=gradient;g.lineWidth=2;g.beginPath()
    for(let x=0;x<=width;x++){
     const p=x/width*Math.PI,y=Math.sin(p*14-t*2)+.35*Math.sin(p*30+t)
     g.lineTo(x,mid+y*Math.sin(p)*(15+5*Math.cos(t*1.6)))
    }
    g.stroke()
    if(!reduced.matches&&active)frame=requestAnimationFrame(draw)
    return
   }
   if(context&&source)position=(context.currentTime-origin)%duration
   g.fillStyle='#ffffff20'
   for(const db of [-3,-6,-12,-24])for(const sign of [-1,1])g.fillRect(0,mid+sign*mid*10**(db/20),width,1)
   const dx=width/bins.length
   g.fillStyle=gradient
   bins.forEach(({lo,hi},i)=>g.fillRect(i*dx,mid-hi*mid,dx*.72,Math.max(1,(hi-lo)*mid)))
   if(period){
    const gap=period*width/duration
    // Thin dense grids to whole bars when beats would overlap.
    const stride=gap<2?4*Math.ceil(2/(4*gap)):1
    for(let i=0;i*gap<width;i+=stride){
     g.fillStyle=i%4?'#ffffff42':'#fbbf24cc';g.fillRect(i*gap,0,i%4?1:1.5,height)
    }
   }
   g.fillStyle='#fff';g.fillRect(position/duration*width,0,2,height)
   if(hover>=0){
    const x=hover*width,left=Math.max(0,Math.min(x+4,width-62))
    g.fillStyle='#ffffffaa';g.fillRect(x,0,1,height);g.fillRect(x-6,mid,12,1)
    g.fillStyle='#050608';g.fillRect(left,0,62,18);g.fillStyle='#fff';g.font='12px monospace';g.fillText(clock(hover*duration),left+4,13)
   }
   const value=clock(position)
   if(el.getAttribute('aria-valuetext')!==value){
    el.setAttribute('aria-valuenow',String(position));el.setAttribute('aria-valuetext',value)
    time.current!.textContent=`${value} / ${clock(duration)}`
   }
   led.current!.classList.toggle('is-beat',!!source&&period>0&&position%period<Math.min(.1,period/2))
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
    const beat=Math.ceil((elapsed-loop*duration)/period-1e-6)
    const wrap=beat*period>=duration-1e-6
    const at=origin+(wrap?(loop+1)*duration:loop*duration+beat*period)
    if(at>=now+.05)break
    const tone=context.createOscillator(),gain=context.createGain()
    tone.type='triangle';tone.frequency.value=wrap||beat%4===0?1050:760
    gain.gain.setValueAtTime(.2,at);gain.gain.exponentialRampToValueAtTime(.001,at+.035)
    tone.connect(gain).connect(context.destination);tone.start(at);tone.stop(at+.04)
    next=at+.00001
   }
  }
  function stop(){
   clearInterval(timer);cancelAnimationFrame(frame)
   if(context&&source)position=(context.currentTime-origin)%duration
   source?.stop();source?.disconnect();meter?.disconnect();void context?.close()
   source=undefined;context=undefined;meter=undefined;play(false)
  }
  function start(audio:AudioBuffer,ctx:AudioContext){
   source=ctx.createBufferSource();source.buffer=audio;source.loop=true
   meter=ctx.createAnalyser();meter.fftSize=levels.length
   source.connect(meter).connect(ctx.destination)
   next=ctx.currentTime+.01;origin=next-position;source.start(next,position)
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
    clearInterval(timer);source.stop();source.disconnect();meter?.disconnect();start(audio,context)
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
  function move(e:MouseEvent){hover=e.offsetX/width;draw()}
  function leave(){hover=-1;draw()}
  function jump(e:MouseEvent){el.focus();seek(e.offsetX/width*duration)}
  function visibility(){if(document.hidden)stop();else resize()}
  controls.current={toggle,update(rate,on){period=rate>0&&rate<=6000?60/rate:0;enabled=on;next=context?.currentTime||0;draw()}}
  fail(false);resize()
  const observer=new ResizeObserver(resize);observer.observe(el)
  document.addEventListener('visibilitychange',visibility);reduced.addEventListener('change',draw)
  if(buffer){el.addEventListener('keydown',key);el.addEventListener('mousemove',move);el.addEventListener('mouseleave',leave);el.addEventListener('click',jump)}
  return ()=>{
   controls.current=null;observer.disconnect();stop()
   document.removeEventListener('visibilitychange',visibility);reduced.removeEventListener('change',draw)
   el.removeEventListener('keydown',key);el.removeEventListener('mousemove',move);el.removeEventListener('mouseleave',leave);el.removeEventListener('click',jump)
  }
 },[active,bins,buffer,duration,file,height])
 useEffect(()=>controls.current?.update(bpm,click),[active,bpm,buffer,click,file,height])
 return <div className={`wf-panel${compact?' is-compact':''}${buffer?'':' is-standby oled-wave'}`}>
  <canvas className="wf-canvas" ref={canvas} style={{height}} {...(buffer?{role:'slider',tabIndex:0,'aria-label':'Loop position. Space to play or pause, arrows to seek','aria-valuemin':0,'aria-valuemax':duration,'aria-valuenow':0}:{'aria-hidden':true})}/>
  {buffer&&<div className="wf-transport">
   <button type="button" className="wf-btn" disabled={!active} onClick={()=>controls.current?.toggle()}>{playing?'Pause':'Play'}</button>
   <button type="button" className="wf-btn" aria-pressed={click} title="Metronome during playback" onClick={()=>metronome(!click)}>Click</button>
   <span className="wf-led" ref={led}/><span className="wf-time" ref={time}>00:00.0 / {clock(duration)}</span>
   <span className="wf-vu"><span className="wf-vu-fill" ref={vu}/></span>
   {error&&<span role="alert">Playback unavailable.</span>}
  </div>}
 </div>
}
