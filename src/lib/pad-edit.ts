export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numCh = buffer.numberOfChannels;
  const length = buffer.length * numCh * 2;
  const ab = new ArrayBuffer(44 + length);
  const view = new DataView(ab);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + length, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * numCh * 2, true);
  view.setUint16(32, numCh * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, length, true);
  let pos = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let ch = 0; ch < numCh; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(pos, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      pos += 2;
    }
  }
  return new Blob([ab], { type: "audio/wav" });
}

export function editBuffer(input:AudioBuffer, op:string, start=0, end=1) {
  const channels=Array.from({length:input.numberOfChannels},(_,i)=>input.getChannelData(i));
  let from=Math.floor(start*input.length);
  let to=Math.floor(end*input.length);
  let peak=0;
  if(op==="Auto" || op==="Normalize"){
    for(const ch of channels) for(const v of ch) peak=Math.max(peak,Math.abs(v));
    if(!peak) throw Error("The sample is silent.");
    if(op==="Auto"){
      const quiet=(i:number)=>channels.every(ch=>Math.abs(ch[i])<peak*.015);
      while(from<to && quiet(from)) from++;
      while(to>from && quiet(to-1)) to--;
    }
  }
  if(to<=from) throw Error("Choose a larger range.");
  const output=new AudioBuffer({numberOfChannels:channels.length,length:to-from,sampleRate:input.sampleRate});
  channels.forEach((ch,i)=>{
    const target=output.getChannelData(i);
    target.set(ch.subarray(from,to));
    if(op==="Reverse") target.reverse();
    if(op==="Normalize") for(let j=0;j<target.length;j++) target[j]*=.99/peak;
  });
  return output;
}
