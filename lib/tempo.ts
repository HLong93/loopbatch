// Positive changes in low-band and broadband energy at 200 frames/sec.
// Compare onset envelopes at candidate beat periods and their multiples.
export function tempo(buffer:{getChannelData:(i:number)=>Float32Array,sampleRate:number,duration:number}){
 const x=buffer.getChannelData(0), step=buffer.sampleRate/200
 const env=new Float64Array(Math.ceil(x.length/step)); let bass=0, prev=0, low=0, sum=0
 for(let i=0;i<env.length;i++){
  let a=0,b=0
  for(let j=Math.floor(i*step);j<Math.min(x.length,Math.floor((i+1)*step));j++){
   bass+=(x[j]-bass)*Math.min(1,900/buffer.sampleRate);a+=x[j]*x[j];b+=bass*bass
  }
  a=Math.sqrt(a);b=Math.sqrt(b)
  const v=Math.max(0,a-prev)+2*Math.max(0,b-low)
  prev=a;low=b;env[i]=v;sum+=v
 }
 let norm=0
 for(let i=0;i<env.length;i++) {env[i]=Math.max(0,env[i]-sum/env.length);norm+=env[i]**2}
 const corr=new Float64Array(806)
 for(let lag=1;lag<corr.length && norm;lag++){
  let dot=0
  for(let i=lag;i<env.length;i++)dot+=env[i]*env[i-lag]
  corr[lag]=dot/norm
 }
 function at(t:number){let k=Math.round(t);return (corr[k-1]+2*corr[k]+corr[k+1])/4}
 let best=0, bpm=0
 for(let n=600;n<=2000;n++){
  const t=120000/n
  const score=(at(t)+.65*at(2*t)+.25*at(3*t)+.75*at(4*t))*Math.exp(-.55*Math.log(n/1150)**2)
  if(score>best){best=score;bpm=n/10}
 }
 if(Math.abs(bpm-Math.round(bpm))<.26)bpm=Math.round(bpm)
 return {bpm:best>.045?bpm:0,strong:best>.38 && buffer.duration>=3}
}
