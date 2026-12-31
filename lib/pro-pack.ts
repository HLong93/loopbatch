import {zipSync} from 'fflate'

export const FREE_MAX_LOOPS = 3
export const PRO_MAX_LOOPS = 50
export const PRO_MAX_FILE_BYTES = 8_000_000
export const PRO_MAX_TOTAL_BYTES = 64_000_000
export const PRO_ALLOWED_EXT = /\.(wav|mp3|m4a)$/i

export type PackFileLike = Pick<File, 'name' | 'size'>
export type Take = {file:File,bpm:string,key?:string,camelot?:string,note:string,ready:boolean}
export function checkPack(files: readonly PackFileLike[], strict=true) {
 if(!files.length || files.length>PRO_MAX_LOOPS)throw Error('Choose 1 to 50 loops.')
 if(strict&&files.some(f=>!f.size || f.size>PRO_MAX_FILE_BYTES || !PRO_ALLOWED_EXT.test(f.name)))throw Error('Choose nonempty WAV, MP3 or M4A files up to 8 MB each.')
 if(files.reduce((n,f)=>n+f.size,0)>PRO_MAX_TOTAL_BYTES)throw Error('Keep the whole batch under 64 MB.')
}
export function names(rows:Take[],pattern:string){
 const used=new Set<string>()
 return rows.map(({file,bpm,key,camelot},i)=>{
  const tokens:Record<string,string>={name:file.name.slice(0,-4),bpm,key:key||'',camelot:camelot||'',index:String(i+1).padStart(2,'0')}
  const text=pattern.slice(0,120).replace(/\{(name|bpm|index|key|camelot)\}/g,(_,k)=>tokens[k]).normalize('NFKC').replace(/[^\p{L}\p{M}\p{N} _#-]/gu,'_').replace(/_+/g,'_').replace(/^[_ ]+|[_ ]+$/g,'')
  let base=Array.from(text).slice(0,54).join('').replace(/_+/g,'_').replace(/^[_ ]+|[_ ]+$/g,'')||'loop'
  if(/^(con|aux|prn|nul|com\d|lpt\d)$/i.test(base))base='_'+base
  for(let n=1;;n++){
   const name=base+(n===1?'':'_'+n)+file.name.slice(-4).toLowerCase(),key=name.toUpperCase().toLowerCase()
   if(!used.has(key)){used.add(key);return name}
  }
 })
}
function quote(value:string){
 const safe=/^[\s\p{Cf}\p{Cc}]*[=+@\-\t\r\n]/u.test(value.normalize('NFKC'))?"'"+value:value
 return '"'+safe.replaceAll('"','""')+'"'
}
export function valid(row:Take){return row.ready && /^\d{1,4}(\.\d{1,3})?$/.test(row.bpm)&&Number(row.bpm)>0}
export async function archive(rows:Take[],pattern:string){
 checkPack(rows.map(r=>r.file))
 if(!rows.every(valid))throw Error('Review BPM first.')
 const paths=names(rows,pattern),entries:Record<string,Uint8Array>={},csv=['Original,Exported,BPM,Key,Camelot']
 for(const [i,row] of rows.entries()){
  entries[paths[i]]=new Uint8Array(await row.file.arrayBuffer())
  csv.push([quote(row.file.name),quote(paths[i]),row.bpm,quote(row.key||''),quote(row.camelot||'')].join(','))
 }
 entries['mapping.csv']=new TextEncoder().encode('\ufeff'+csv.join('\r\n')+'\r\n')
 return new Blob([new Uint8Array(zipSync(entries,{level:0}))],{type:'application/zip'})
}
