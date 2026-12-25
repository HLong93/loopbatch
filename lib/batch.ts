import {count} from './free-events'
import {zipSync} from 'fflate'
import {tempo} from './tempo'

export function preview(file: File, bpm: number, used: Set<string>) {
  const ext = file.name.slice(-4).toLowerCase()
  let stem = Array.from(file.name.slice(0,-4).normalize('NFC').replace(/[\x00-\x1f\x7f-\x9f<>:"/\\|?*\u202a-\u202e\u2066-\u2069]/g,'_').replace(/^[. ]+|[. ]+$/g,'')).slice(0,55).join('') || 'loop'
  if (/^(con|prn|aux|nul|com\d|lpt\d)\./i.test(stem)) stem = '_' + stem
  for (let n=1;;n++) {
    const name = `${stem}_${bpm}BPM${n===1?'':'_'+n}${ext}`
    const key = name.normalize('NFKC').toUpperCase().toLowerCase()
    if (!used.has(key)) { used.add(key); return name }
  }
}

export class LoopLimitError extends Error {}
export async function inspect(file: File) {
  if (!/\.(mp3|wav)$/i.test(file.name)) throw Error('Choose a WAV or MP3 file.')
  if (file.size > 8000000) throw new LoopLimitError('Over 8 MB. Choose a smaller file.')
  if (!file.size) throw Error('Empty file. Choose another recording.')
  const bytes = await file.arrayBuffer()
  const header = new Uint8Array(bytes,0,Math.min(12,bytes.byteLength))
  const tag = String.fromCharCode(...header)
  if (/\.wav$/i.test(file.name) ? !(tag.startsWith('RIFF') && tag.endsWith('WAVE')) : !(tag.startsWith('ID3') || (header[0]===255 && (header[1]&230)===226))) throw Error('Invalid audio header. Check the file format.')
  const context = new OfflineAudioContext(1,1,22050)
  const buffer = await context.decodeAudioData(bytes)
  if (!buffer.length || !Number.isFinite(buffer.duration)) throw Error('No readable audio.')
  if (buffer.duration > 30) throw new LoopLimitError('Over 30 seconds. Trim the loop first.')
  const samples = buffer.getChannelData(0)
  if (!samples.some(x=>Math.abs(x)>0.0001)) return {bpm:0, strong:false}
  return tempo(buffer)
}

export async function download(entries:{file:File,name:string}[], example=false) {
  const files:Record<string,Uint8Array> = {}
  for (const {file,name} of entries) files[name] = new Uint8Array(await file.arrayBuffer())
  const zip = zipSync(files,{level:0})
  startZip(new Blob([new Uint8Array(zip)],{type:'application/zip'}),example?'batch_sample':'batch')
}

let zipSequence = 0
export function startZip(blob:Blob, source:'batch'|'batch_sample'|'batch_pro') {
  if (!blob.size) throw Error('Empty archive')
  // Stay detached: SiteEvents observes document clicks before cancellation is known.
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  try {
    link.href = url
    link.download = source==='batch_pro'?'LoopBatch-Pro.zip':'LoopBatch.zip'
    const dispatch:{event?:MouseEvent} = {}
    link.addEventListener('click', event => { dispatch.event = event }, {once:true})
    link.click()
    if (!dispatch.event || dispatch.event.defaultPrevented) throw Error('Download not initiated')
    // Distinguish rapid retries in the tracker's one-second repeat filter.
    count('export',source,{format:'zip',moment:'export',attempt_id:`zip_${++zipSequence}`,...(source==='batch_sample'?{sample:true,demo:true}:{})})
  } finally {
    setTimeout(()=>URL.revokeObjectURL(url),60000)
  }
}

// Eight kick hits, with alternating snare accents and closed hats.
function mulberry32(seed:number) {
  return () => {
    let x=seed=(seed+0x6D2B79F5)|0
    x=Math.imul(x^(x>>>15),x|1)
    x^=x+Math.imul(x^(x>>>7),x|61)
    return ((x^(x>>>14))>>>0)/4294967296
  }
}
export function testLoop(bpm:number, name:string) {
  const random=mulberry32(bpm)
  const rate=22050, beat=Math.round(rate*60/bpm), count=beat*8
  const bytes=new ArrayBuffer(44+2*count), wav=new DataView(bytes)
  wav.setUint32(0,0x52494646); wav.setUint32(4,bytes.byteLength-8,true)
  wav.setUint32(8,0x57415645); wav.setUint32(12,0x666d7420)
  wav.setUint32(16,16,true); wav.setUint16(20,1,true); wav.setUint16(22,1,true)
  wav.setUint32(24,rate,true); wav.setUint32(28,2*rate,true)
  wav.setUint16(32,2,true); wav.setUint16(34,16,true)
  wav.setUint32(36,0x64617461); wav.setUint32(40,2*count,true)
  for(let i=0;i<count;i++) {
    const t=i%beat/rate, hat=(2*i%beat)/(2*rate), noise=random()*2-1
    const kick=Math.sin(340*t+15*(1-Math.exp(-60*t)))*Math.exp(-18*t)
    const snare=Math.floor(i/beat)%2*noise*Math.exp(-25*t)
    wav.setInt16(44+i*2,19000*kick+9000*snare+3800*noise*Math.exp(-110*hat),true)
  }
  return new File([bytes],name,{type:'audio/wav'})
}
