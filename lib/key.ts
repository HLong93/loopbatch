const major=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88]
const minor=[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17]
function describe(root:number,m:boolean){
 const note=(m?'C C# D Eb E F F# G G# A Bb B':'C Db D Eb E F F# G Ab A Bb B').split(' ')[root]
 const wheel=((root+(m?3:0))*7+7)%12+1
 return {key:note+(m?' minor':' major'),shortKey:note+(m?'m':''),camelot:wheel+(m?'A':'B')}
}
export const keys=Array.from({length:24},(_,i)=>{
 const root=i%12,m=i>=12,relative=describe((root+(m?3:9))%12,!m)
 return {...describe(root,m),relative:relative.key,relativeCamelot:relative.camelot,root,m}
})
function fft(re:Float64Array,im:Float64Array){
 const n=re.length
 im.fill(0)
 for(let i=1,j=0;i<n;i++){
  let bit=n>>1
  while(j&bit){j^=bit;bit>>=1}
  j^=bit
  if(i<j)[re[i],re[j]]=[re[j],re[i]]
 }
 for(let half=1;half<n;half*=2){
  for(let k=0;k<half;k++){
   const c=Math.cos(Math.PI*k/half),s=-Math.sin(Math.PI*k/half)
   for(let i=k;i<n;i+=2*half){
    const j=i+half,a=c*re[j]-s*im[j],b=c*im[j]+s*re[j]
    re[j]=re[i]-a;im[j]=im[i]-b;re[i]+=a;im[i]+=b
   }
  }
 }
}
function unit(v:number[]){
 const mean=v.reduce((a,b)=>a+b,0)/12,d=v.map(x=>x-mean),length=Math.hypot(...d)
 return d.map(x=>x/(length||1))
}
export function detectKey(buf:{sampleRate:number;getChannelData(channel:number):Float32Array;numberOfChannels?:number}){
 const rate=buf.sampleRate,n=rate>=44100?8192:4096,hop=n/2
 const data=Array.from({length:buf.numberOfChannels||1},(_,i)=>buf.getChannelData(i))
 const hops=Math.floor((Math.min(data[0].length,rate*60)-n)/hop),frames=Math.min(120,hops+1)
 const re=new Float64Array(n),im=new Float64Array(n),chroma:number[]=Array(12).fill(0)
 const hann=Float64Array.from(re,(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(n-1)))
 for(let frame=0;frame<frames;frame++){
  const start=hop*Math.round(frame*hops/Math.max(1,frames-1))
  let power=0
  for(let i=0;i<n;i++){
   let x=0
   for(const channel of data)x+=channel[start+i]/data.length
   power+=x*x;re[i]=x*hann[i]
  }
  if(power/n<1e-8)continue
  fft(re,im)
  for(let bin=Math.ceil(65*n/rate);bin<=2000*n/rate&&bin<n/2;bin++){
   const pitch=Math.round(69+12*Math.log2(bin*rate/n/440))%12
   chroma[pitch]+=Math.sqrt(Math.hypot(re[bin],im[bin]))
  }
 }
 const v=unit(chroma)
 const [first,next]=keys.map(item=>{
  const profile=unit(item.m?minor:major)
  return {item,r:profile.reduce((sum,p,i)=>sum+p*v[(i+item.root)%12],0)}
 }).sort((a,b)=>b.r-a.r)
 const confidence=first.r
 const level:'high'|'medium'|'low'|'none'=!confidence?'none':confidence>=.72&&confidence-next.r>=.08?'high':confidence>=.5?'medium':'low'
 const {key,shortKey,camelot,relative,relativeCamelot}=first.item
 return level==='none'?{key:'Unknown',shortKey:'',camelot:'',relative:'',relativeCamelot:'',alt:'',confidence,level}:
 {key,shortKey,camelot,relative,relativeCamelot,alt:next.item.key,confidence,level}
}
export function formatTaggedName(name:string,bpm:number,camelot:string,shortKey:string){
 const ext=name.match(/\.(wav|mp3|m4a)$/i)?.[0].toLowerCase()||''
 let stem=Array.from(name.slice(0,name.length-ext.length).normalize('NFC').replace(/[\x00-\x1f\x7f-\x9f<>:"/\\|?*\u202a-\u202e\u2066-\u2069]/g,'_').replace(/^[. ]+|[. ]+$/g,'')).slice(0,55).join('')||'loop'
 if(/^(con|prn|aux|nul|com\d|lpt\d)\./i.test(stem))stem='_'+stem
 return [stem,bpm>0&&Number.isFinite(bpm)?`${bpm}BPM`:'',camelot,shortKey].filter(Boolean).join('_')+ext
}
