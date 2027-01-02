export class AudioIssue extends Error {
 readonly code:string
 constructor(code:string, message:string){super(message);this.code=code}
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
const DRM_EXTENSIONS = /\.(m4p|aax)$/i
const NON_PCM_AUDIO_EXTENSIONS = /\.(flac|ogg|oga|opus|aiff|aif|aifc|webm|aac|wma|alac|caf|amr|wv|ape|mka)$/i
const MP4_DRM_ATOMS = ['drms', 'enca', 'encv', 'sinf', 'schm']

function hasMagicNonPcmContainer(bytes:ArrayBuffer){
 if(bytes.byteLength<4)return false
 const head=new Uint8Array(bytes,0,Math.min(12,bytes.byteLength))
 const four=String.fromCharCode(head[0],head[1],head[2],head[3])
 if(four==='fLaC'||four==='OggS')return true
 if(four==='FORM'&&bytes.byteLength>=12){
  const formType=String.fromCharCode(head[8],head[9],head[10],head[11])
  if(formType==='AIFF'||formType==='AIFC')return true
 }
 if(head[0]===0x1a&&head[1]===0x45&&head[2]===0xdf&&head[3]===0xa3)return true
 return false
}

function hasMp4DrmAtom(bytes:ArrayBuffer){
 const slice=new Uint8Array(bytes,0,Math.min(32768,bytes.byteLength))
 let ascii=''
 for(let i=0;i<slice.length;i++)ascii+=String.fromCharCode(slice[i])
 return MP4_DRM_ATOMS.some(atom=>ascii.includes(atom))
}

function inspectWavFormat(bytes:ArrayBuffer):{isNonPcm:boolean}{
 if(bytes.byteLength<44)return {isNonPcm:false}
 const view=new DataView(bytes)
 for(let i=12;i+8<=bytes.byteLength;){
  const chunkId=view.getUint32(i)
  const size=view.getUint32(i+4,true)
  if(chunkId===0x666d7420&&i+10<=bytes.byteLength){
   const formatTag=view.getUint16(i+8,true)
   if(formatTag===1||formatTag===3)return {isNonPcm:false}
   if(formatTag===0xfffe&&i+34<=bytes.byteLength){
    const subFormat=view.getUint16(i+32,true)
    return {isNonPcm:subFormat!==1&&subFormat!==3}
   }
   return {isNonPcm:true}
  }
  if(size>bytes.byteLength-i-8)break
  i+=8+size+(size%2)
 }
 return {isNonPcm:false}
}

async function read(bytes:ArrayBuffer,format:string,wavNonPcm=false){
 // Preserve WAV sample rate for waveform, playback and beat grid.
 if(format==='wav'&&!wavNonPcm){
  try{return await fallback(bytes,true)}catch{/* try the browser for non-PCM WAV */}
 }
 try{
  const rate=format==='wav'?new DataView(bytes).getUint32(24,true):44100
  return await new OfflineAudioContext(1,1,rate>=8000&&rate<=96000?rate:44100).decodeAudioData(bytes.slice(0))
 }catch{
  if(format==='wav'&&wavNonPcm)throw new AudioIssue('non_pcm_wav','This WAV uses a non-PCM or compressed codec. Re-export locally as uncompressed 16-bit or 24-bit PCM WAV.')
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
 if(!format){
  if(DRM_EXTENSIONS.test(file.name))throw new AudioIssue('drm_protected','DRM-protected audio cannot be decoded in a browser. Export an unprotected WAV or MP3 locally.')
  if(NON_PCM_AUDIO_EXTENSIONS.test(file.name))throw new AudioIssue('non_pcm_container','This audio container is not directly supported in the browser. Convert it locally to 16-bit PCM WAV or MP3.')
  throw new AudioIssue('unsupported_format','Unsupported format. Choose WAV, MP3 or M4A. Renaming the extension will not convert audio.')
 }
 if(batch&&file.size>8000000)throw new LoopLimitError('too_large','Over 8 MB. Choose a smaller file.')
 const bytes=await file.arrayBuffer().catch(()=>{throw new AudioIssue('read_failed','Cannot read this file. Save it locally and choose it again.')})
 const tag=String.fromCharCode(...new Uint8Array(bytes,0,Math.min(12,bytes.byteLength)))
 if(bytes.byteLength<12)throw damaged()
 if(hasMagicNonPcmContainer(bytes)){
  throw new AudioIssue('non_pcm_container','Renamed non-PCM audio container detected. Convert locally to standard PCM WAV or MP3 instead of renaming the extension.')
 }
 let wavNonPcm=false
 if(format==='wav'){
  if(!tag.startsWith('RIFF')||!tag.endsWith('WAVE')||bytes.byteLength<44)throw damaged()
  wavNonPcm=inspectWavFormat(bytes).isNonPcm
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
  if(hasMp4DrmAtom(bytes))throw new AudioIssue('drm_protected','This M4A appears to be DRM-protected and cannot be decoded in a browser. Export an unprotected PCM WAV or MP3 locally.')
 }else if(!tag.startsWith('ID3') && !(tag.charCodeAt(0)===255 && (tag.charCodeAt(1)&224)===224))throw damaged()
 const audio=await read(bytes,format,wavNonPcm)
 if(!audio.length||!Number.isFinite(audio.duration))throw damaged()
 if(batch&&audio.duration>30.001)throw new LoopLimitError('too_long','Over 30 seconds. Trim the loop first.')
 return audio
}
