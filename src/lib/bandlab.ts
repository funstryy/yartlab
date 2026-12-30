import { unzip, strFromU8, type Unzipped } from "fflate";
import { parseMidi } from "midi-file";
import type { MidiNote, TimelineClip } from "./projects-store";

type Region = Partial<TimelineClip> & {sampleId:string; startPosition?:number; endPosition?:number; sampleOffset?:number};
type Lane = {name?:string; regions:Region[]; volume?:number; pan?:number; muted?:boolean; solo?:boolean};
type Song = {name:string; dir:string; bpm?:number; metronome?:{bpm?:number;signature?:{notesCount:number;noteValue:number}}; tracks:Lane[]};
const media = /\.(wav|flac|mp3|ogg|aac|m4a|mp4|webm|mid|midi)$/i;
export async function readSongs(file:File) {
  if(file.size>256*1024*1024) throw Error("Choose a ZIP under 256 MB.");
  const bytes=new Uint8Array(await file.arrayBuffer());
  let total=0, count=0, exceeded=false;
  const files=await new Promise<Unzipped>((resolve,reject)=>unzip(bytes,{filter(entry){
    if(/__MACOSX|\/\._/.test(entry.name)||!media.test(entry.name)&&!entry.name.endsWith(".json")) return false;
    total+=entry.originalSize;
    if(total>384*1024*1024||++count>1024) return !(exceeded=true);
    return true;
  }},(err,result)=>err?reject(Error("Unable to read this ZIP.")):resolve(result)));
  if(exceeded) throw Error("This archive is too large to unpack in the studio.");
  const paths=Object.keys(files);
  const index=files["witane.json"]?JSON.parse(strFromU8(files["witane.json"])).songs:[];
  const songs:Song[]=paths.filter(p=>/(^|\/)(song|bandlab|project)\.json$/i.test(p)).map(p=>{
    const dir=p.slice(0,p.lastIndexOf("/")+1);
    const data=JSON.parse(strFromU8(files[p]));
    const rev=data.revision??data;
    const info=index?.find((s:{dir:string})=>s.dir+"/"===dir);
    return {...rev,dir,name:String(info?.name||data.name||rev.name||file.name.replace(/\.zip$/i,"")),tracks:rev.tracks??[]};
  });
  if(!songs.length) songs.push({dir:"",name:file.name.replace(/\.zip$/i,""),tracks:paths.filter(p=>media.test(p)).map(p=>({name:p.split("/").pop()!.replace(/\.[^.]+$/,""),regions:[{sampleId:p}]}))});
  return {songs,files};
}

export function midiNotes(data:Uint8Array,quarters:number):MidiNote[]{
  const midi=parseMidi(data);
  if(!midi.header.ticksPerBeat) throw Error("Timecode MIDI is unsupported.");
  const scale=16/(quarters*midi.header.ticksPerBeat);
  const notes:MidiNote[]=[];
  for(const track of midi.tracks){
    let ticks=0;
    const playing=new Map<number,MidiNote>();
    for(const event of track){
      ticks+=event.deltaTime;
      if(event.type!=="noteOn"&&event.type!=="noteOff") continue;
      const key=event.channel*128+event.noteNumber;
      const step=Math.round(ticks*scale);
      if(event.type==="noteOn"&&event.velocity){
        const note={midi:event.noteNumber,step,velocity:event.velocity/127,durationSteps:1};
        notes.push(note); playing.set(key,note);
      }else{
        const note=playing.get(key);
        if(note) note.durationSteps=Math.max(1,step-note.step);
        playing.delete(key);
      }
    }
  }
  return notes;
}
