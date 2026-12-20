import {readFileSync} from "node:fs"; import ts from "typescript"; const {tempo}=await import("data:text/javascript;base64,"+Buffer.from(ts.transpile(readFileSync("lib/tempo.ts","utf8"),{target:9,module:99})).toString("base64"))
for(const bpm of [91,120,137]){
 const x=new Float32Array(44100*16)
 for(let n=0;n*60/bpm<16;n++) for(let j=0;j<4000;j++) x[Math.round(n*60/bpm*44100)+j]=Math.sin(j*.015)*Math.exp(-j/800)
 const value=tempo({sampleRate:44100,getChannelData:()=>x}).bpm
 const ok=Math.abs(value-bpm)<=1
 console.log('MEASURE '+JSON.stringify({name:`Regular beat at ${bpm}`,value,unit:'BPM',ok,detail:'Within 1 BPM'}));if(!ok)process.exitCode=1
}
