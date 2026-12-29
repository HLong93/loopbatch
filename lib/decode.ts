export class AudioIssue extends Error {
 constructor(readonly code:string, message:string){super(message)}
}
export class LoopLimitError extends AudioIssue {}
export function issue(e:unknown){
 return e instanceof AudioIssue ? e : new AudioIssue('analysis_failed','Analysis failed. Try a shorter clip or export a PCM WAV.')
}
function damaged(){
 return new AudioIssue('invalid_audio','Invalid or damaged audio. Export a fresh WAV, MP3 or M4A from the original recording.')
}
async function fallback(bytes:ArrayBuffer,wave:boolean){
 let data:{channelData:Float32Array[],sampleRate:number}
 if(wave) data=await require('wav-decoder').decode(bytes)
 else {
  const {MPEGDecoder}=await import('mpg123-decoder')
  const decoder=new MPEGDecoder()
  try{await decoder.ready;data=decoder.decode(new Uint8Array(bytes))}finally{decoder.free()}
 }
 const {channelData,sampleRate}=data
 if(!channelData[0]?.length||!sampleRate)throw damaged()
 const result=new AudioBuffer({length:channelData[0].length,numberOfChannels:channelData.length,sampleRate})
 channelData.forEach((samples,i)=>result.getChannelData(i).set(samples))
 return result
}
async function read(bytes:ArrayBuffer,format:string){
 // Preserve WAV sample rate for waveform, playback and beat grid.
 if(format==='wav'){
  try{return await fallback(bytes,true)}catch{/* try the browser for non-PCM WAV */}
 }
 try{
  const rate=format==='wav'?new DataView(bytes).getUint32(24,true):44100
  return await new OfflineAudioContext(1,1,rate>=8000&&rate<=96000?rate:44100).decodeAudioData(bytes.slice(0))
 }catch{
  if(format==='m4a')throw new AudioIssue('m4a_decode','This browser could not decode this M4A. Try an unprotected AAC file in Safari or Chrome, or export PCM WAV.')
  if(format==='mp3'){
   try{return await fallback(bytes,false)}catch(e){
    if(/chunk|module|wasm|webassembly|fetch|loading script/i.test(String(e)))
     throw new AudioIssue('decoder_load','The MP3 decoder could not load. Check your connection and retry.')
   }
  }
  throw new AudioIssue(format+'_decode','Audio could not be decoded. Check that it plays, then export a fresh PCM WAV.')
 }
}
export async function readAudio(file:File,batch=false){
 const format=file.name.match(/\.(wav|mp3|m4a)$/i)?.[1].toLowerCase()
 if(!file.size)throw new AudioIssue('empty_file','Empty file. Choose a recording that contains audio.')
 if(!format)throw new AudioIssue('unsupported_format','Unsupported format. Choose WAV, MP3 or M4A. Renaming the extension will not convert audio.')
 if(batch&&file.size>8000000)throw new LoopLimitError('too_large','Over 8 MB. Choose a smaller file.')
 const bytes=await file.arrayBuffer().catch(()=>{throw new AudioIssue('read_failed','Cannot read this file. Save it locally and choose it again.')})
 const tag=String.fromCharCode(...new Uint8Array(bytes,0,Math.min(12,bytes.byteLength)))
 if(bytes.byteLength<12)throw damaged()
 if(format==='wav'){
  if(!tag.startsWith('RIFF')||!tag.endsWith('WAVE')||bytes.byteLength<44)throw damaged()
  const view=new DataView(bytes)
  for(let i=12;i+8<=bytes.byteLength;){
   const size=view.getUint32(i+4,true)
   if(view.getUint32(i)===0x64617461){
    if(!size)throw new AudioIssue('empty_audio','WAV contains no audio samples. Export the recording again.')
    if(size!==0xffffffff&&size>bytes.byteLength-i-8)throw damaged()
    break
   }
   i+=8+size+(size%2)
  }
 }else if(format==='m4a'){
  if(!['ftyp','moov','free','mdat','wide'].includes(tag.slice(4,8)))throw damaged()
 }else if(!tag.startsWith('ID3') && !(tag.charCodeAt(0)===255 && (tag.charCodeAt(1)&224)===224))throw damaged()
 const audio=await read(bytes,format)
 if(!audio.length||!Number.isFinite(audio.duration))throw damaged()
 if(batch&&audio.duration>30.001)throw new LoopLimitError('too_long','Over 30 seconds. Trim the loop first.')
 return audio
}
