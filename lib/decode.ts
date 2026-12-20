export async function decode(bytes:ArrayBuffer,wave:boolean){
 try{return await new OfflineAudioContext(1,1,22050).decodeAudioData(bytes.slice(0))}catch{}
 let data:{channelData:Float32Array[],sampleRate:number}
 if(wave){data=await require('wav-decoder').decode(bytes)}else{
 const {MPEGDecoder}=await import('mpg123-decoder')
 const decoder=new MPEGDecoder();await decoder.ready
 try{data=decoder.decode(new Uint8Array(bytes))}finally{decoder.free()}
 }
 const x=data.channelData[0];if(!x?.length||!data.sampleRate)throw Error()
 return {getChannelData:()=>x,sampleRate:data.sampleRate,duration:x.length/data.sampleRate}
}
