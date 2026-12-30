"use client";

import { useEffect, useRef, useState } from "react";
import { yartAudio } from "@/lib/audio-engine";
import { loadAudioBlob, saveAudioBlob } from "@/lib/audio-storage";
import type { DawTrack } from "@/lib/projects-store";

import { audioBufferToWavBlob, editBuffer } from "@/lib/pad-edit";

type Pad = NonNullable<DawTrack["samplerPads"]>[number] & {mode?:"Hold"|"Loop"|"One-shot"; pan?:number; attack?:number; release?:number; fine?:number; tone?:number; group?:number};
const keys = "1234QWERASDFZXCV";
const colors = ["#8db3ff", "#7cd8bb", "#d5a0f3", "#ffbb74"];
const defaults: Pad[] = [
  "Kick", "Snare", "Hi-hat", "Clap", "Open hat", "Percussion", "D4", "E4",
  "G4", "A4", "B4", "C5", "G2", "A2", "B3", "D5",
].map(name => ({ name, gain: 0.85, pitch: 0 }));

function waveform(buffer: AudioBuffer) {
  const samples = buffer.getChannelData(0);
  const size = Math.ceil(samples.length / 96);
  return Array.from({ length: 96 }, (_, index) => {
    let peak = 0;
    for (let i = index * size; i < (index + 1) * size && i < samples.length; i++) {
      peak = Math.max(peak, Math.abs(samples[i]));
    }
    return Math.min(peak, 1);
  });
}

export function LocalSampler({ track, onUpdateTrack }: {
  track: DawTrack;
  onUpdateTrack: (patch: Partial<DawTrack>) => void;
}) {
  const [selected, setSelected] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const samplerPanel = useRef<HTMLDivElement>(null);
  const buffers = useRef(new Map<string, AudioBuffer>());
  const [range,setRange]=useState([0,100]);
  const [count,setCount]=useState(4);
  const [recording,setRecording]=useState(false);
  const recorder=useRef<MediaRecorder|null>(null);
  const voices=useRef(new Map<number,AudioBufferSourceNode>());
  const pressed=useRef(new Set<number>());
  const pads:Pad[] = defaults.map((fallback, index) => track.samplerPads?.[index] ?? fallback);
  const current = pads[selected];
  const latest = useRef({ track, pads, onUpdateTrack });
  useEffect(() => {
    latest.current = { track, pads, onUpdateTrack };
  });

  function update(index: number, patch: Partial<Pad>) {
    if (latest.current.track.id !== track.id) return;
    const samplerPads = latest.current.pads.map((pad, i) => i === index ? { ...pad, ...patch } : pad);
    latest.current.onUpdateTrack({ samplerPads });
  }

  useEffect(()=>{
    const playing=voices.current;
    const down=pressed.current;
    return ()=>{
      for(const source of playing.values()) source.stop();
      playing.clear();
      down.clear();
      if(recorder.current){
        recorder.current.onstop=null;
        recorder.current.stream.getTracks().forEach(t=>t.stop());
        recorder.current=null;
      }
    };
  },[track.id]);

  function release(index:number){
    pressed.current.delete(index);
    if(pads[index].mode==="Hold") voices.current.get(index)?.stop();
  }

  async function readPad(pad:Pad,ctx:AudioContext){
    if(!pad.blobKey) throw Error("Import a sample first.");
    const cached=buffers.current.get(pad.blobKey);
    if(cached) return cached;
    const file=await loadAudioBlob(pad.blobKey);
    if(!file) throw Error("Missing sample.");
    const buffer=await ctx.decodeAudioData(await file.arrayBuffer());
    buffers.current.set(pad.blobKey,buffer);
    return buffer;
  }

  async function play(index: number, pad = pads[index], held=false) {
    if(index!==selected)setRange([0,100]);
    if(held) pressed.current.add(index);
    setSelected(index);
    setStatus("");
    if (track.muted || !pad.gain || !track.volume) return;
    const ctx = yartAudio.ensureContext();
    if (!ctx) return;
    try {
      await ctx.resume();
      if (latest.current.track.id !== track.id) return;
      if(pad.blobKey){
        const previous=voices.current.get(index);
        if(previous){
          previous.stop();
          voices.current.delete(index);
          if(previous.loop){setActive(null);return;}
        }
        const buffer=await readPad(pad,ctx);
        if(!samplerPanel.current || latest.current.track.id!==track.id || (held && pad.mode==="Hold" && !pressed.current.has(index))) return;
        if(pad.group) for(const [i,v] of voices.current) if(pads[i].group===pad.group)v.stop();
        let sourceBuffer=buffer;
        if(pad.tone && pad.tone<20000){
          const offline=new OfflineAudioContext(buffer.numberOfChannels,buffer.length,buffer.sampleRate);
          const low=offline.createBiquadFilter();
          low.frequency.value=pad.tone;
          const input=offline.createBufferSource();
          input.buffer=buffer; input.connect(low).connect(offline.destination); input.start();
          sourceBuffer=await offline.startRendering();
        }
        if(!samplerPanel.current || latest.current.track.id!==track.id || (held && pad.mode==="Hold" && !pressed.current.has(index))) return;
        const source=yartAudio.playAudioBufferClip(sourceBuffer,track.volume*pad.gain,Math.max(-1,Math.min(1,track.pan+(pad.pan??0))),track.fxChain,0,undefined,undefined,undefined,{
          playbackRate:2**((pad.pitch+(pad.fine??0)/100)/12),fadeInSec:(pad.attack??0)/1000,fadeOutSec:(pad.mode==="Loop"?0:pad.release??0)/1000
        });
        if(source){
          source.playbackRate.value=2**((pad.pitch+(pad.fine??0)/100)/12);
          source.loop=pad.mode==="Loop";
          voices.current.set(index,source);
          source.addEventListener("ended",()=>{
            if(voices.current.get(index)===source) {
              voices.current.delete(index);
              setActive(a=>a===index?null:a);
            }
          });
        }
      } else yartAudio.triggerSamplerPad(index, {gain: track.volume * pad.gain, pitchSemitones: pad.pitch, fxChain: track.fxChain});
      setActive(index);
      if(!pad.blobKey) window.setTimeout(() => setActive(previous => previous === index ? null : previous), 160);
    } catch {
      setStatus("Sample unavailable. Import the audio again.");
    }
  }

  useEffect(() => {
    function hit(event: KeyboardEvent) {
      if (loading || recording || !samplerPanel.current?.getClientRects().length) return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if ((event.target as HTMLElement)?.closest("input, textarea, select, [contenteditable=true]")) return;
      const index = keys.indexOf(event.key.toUpperCase());
      if (index < 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      void play(index,pads[index],true);
    }
    window.addEventListener("keydown", hit, true);
    const up=(e:KeyboardEvent)=>{const i=keys.indexOf(e.key.toUpperCase()); if(i>=0)release(i);};
    window.addEventListener("keyup",up);
    return () => {window.removeEventListener("keydown", hit, true);window.removeEventListener("keyup",up);};
  });

  async function importPad(file: File) {
    const ctx = yartAudio.ensureContext();
    if (!ctx) return;
    setLoading(true);
    setStatus("");
    try {
      await ctx.resume();
      const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
      voices.current.get(selected)?.stop();
      voices.current.delete(selected);
      const blobKey = "pad-" + crypto.randomUUID();
      if (!await saveAudioBlob(blobKey, file)) {
        setStatus("Storage unavailable. Free some browser storage and retry.");
        return;
      }
      buffers.current.set(blobKey, buffer);
      const pad = { ...current, name: file.name.replace(/\.[^.]+$/, ""), blobKey, peaks: waveform(buffer) };
      update(selected, pad);
      setRange([0,100]);
      await play(selected, {...pad, mode:"One-shot"});
    } catch {
      setStatus("Could not read this file. Try a WAV or MP3.");
    } finally {
      setLoading(false);
    }
  }

  async function record(){
    if(recorder.current){recorder.current.stop();return;}
    setLoading(true);
    let stream:MediaStream|undefined;
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!samplerPanel.current || latest.current.track.id!==track.id){stream.getTracks().forEach(t=>t.stop());return;}
      const mic=new MediaRecorder(stream);
      const parts:Blob[]=[];
      mic.ondataavailable=e=>parts.push(e.data);
      mic.onstop=()=>{
        mic.stream.getTracks().forEach(t=>t.stop());
        recorder.current=null;setRecording(false);
        void importPad(new File(parts,"Recording "+(selected+1),{type:mic.mimeType}));
      };
      mic.start();recorder.current=mic;setRecording(true);
    }catch{
      stream?.getTracks().forEach(t=>t.stop());
      setStatus("Microphone unavailable. Check browser permissions.");
    }finally{setLoading(false);}
  }

  async function edit(op:string){
    const ctx=yartAudio.ensureContext();
    if(!ctx)return;
    const slices=op==="Slice"?count:1;
    if(slices>1 && !window.confirm("Replace pads "+(selected+1)+"–"+(selected+slices)+" with equal slices?"))return;
    setLoading(true);setStatus("");
    try{
      const input=await readPad(current,ctx);
      const next=[...pads];
      for(let i=0;i<slices;i++){
        const edge=(n:number)=>(range[0]+(range[1]-range[0])*n/slices)/100;
        const buffer=editBuffer(input,op,edge(i),edge(i+1));
        const key="pad-"+crypto.randomUUID();
        if(!await saveAudioBlob(key,audioBufferToWavBlob(buffer)))throw Error("Storage unavailable.");
        buffers.current.set(key,buffer);
        voices.current.get(selected+i)?.stop();
        next[selected+i]={...current,blobKey:key,peaks:waveform(buffer),name:current.name+(slices>1?" "+(i+1):"")};
      }
      if(latest.current.track.id===track.id)latest.current.onUpdateTrack({samplerPads:next});
      setRange([0,100]);
    }catch(e){setStatus(e instanceof Error?e.message:"Edit failed.");}
    finally{setLoading(false);}
  }

  return (
    <div ref={samplerPanel} className="flex h-full flex-col gap-3 overflow-auto text-[11px] md:flex-row">
      <div className="grid min-h-48 flex-1 grid-cols-4 grid-rows-4 gap-1.5">
        {pads.map((pad, index) => {
          const color = colors[Math.floor(index / 4)];
          return (
            <button type="button" key={index} disabled={loading||recording}
              onPointerDown={e=>{if(e.button===0){e.currentTarget.setPointerCapture(e.pointerId);void play(index,pad,true);}}}
              onLostPointerCapture={()=>release(index)}
              onClick={e=>{if(e.detail===0) void play(index);}}
              aria-pressed={index === selected} title={pad.name}
              className="grid min-w-0 cursor-pointer grid-cols-[1fr_auto] items-center gap-1 rounded border px-2 text-left font-medium hover:brightness-125"
              style={{
                background: active === index ? color : 'linear-gradient(' + color + '38, ' + color + '12)',
                borderColor: selected === index ? color : color + '55',
                color: active === index ? "#12152a" : color,
              }}>
              <span className="truncate">{pad.name}</span>
              <kbd className="rounded bg-black/20 px-1">{keys[index]}</kbd>
              {pad.peaks && <svg className="col-span-2 h-3 w-full" viewBox="0 0 96 20" preserveAspectRatio="none"><path stroke="currentColor" d={pad.peaks.map((p,i)=>"M"+i+" "+(10-p*10)+"v"+(20*p)).join("")}/></svg>}
            </button>
          );
        })}
      </div>
      <section className="flex min-w-0 flex-col gap-1.5 rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] p-2 md:w-1/2">
        <div className="flex items-center justify-between gap-2">
          <strong className="truncate">Pad {selected+1} · {current.name}</strong>
          <input type="file" className="hidden" ref={fileInput} accept="audio/*" onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void importPad(file);
          }} />
          <button type="button" disabled={loading} className="wl-bevel ml-auto px-2 py-1 text-red-300" onClick={()=>void record()}>{recording?"■ Stop":"● Record"}</button>
          <button type="button" className="wl-bevel shrink-0 cursor-pointer px-3 py-1" disabled={loading||recording} onClick={() => fileInput.current?.click()}>
            {loading ? "Importing…" : "Import sample"}
          </button>
        </div>
        <button type="button" className="flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-px rounded bg-[var(--wl-bg)] px-3 text-[var(--wl-accent)]" onClick={() => void play(selected)} aria-label="Audition sample">
          {current.peaks?.map((peak,index) => <span key={index} className="flex-1 bg-current" style={{ height: Math.max(2, peak*100) + "%" }} />) ?? "▶  Play " + current.name}
        </button>
        <fieldset disabled={loading||recording} className="space-y-1">
          {current.blobKey && <>
            <div className="flex items-center gap-2">
              Start {range[0]}%
              <input className="wl-slider min-w-0 flex-1" aria-label="Start" type="range" max={99} value={range[0]} onChange={e=>setRange([Math.min(+e.target.value,range[1]-1),range[1]])}/>
              End {range[1]}%
              <input className="wl-slider min-w-0 flex-1" aria-label="End" type="range" min={1} value={range[1]} onChange={e=>setRange([range[0],Math.max(+e.target.value,range[0]+1)])}/>
            </div>
            <div className="flex flex-wrap gap-1">
              {["Normalize","Reverse","Crop","Auto","Slice"].map(op=><button key={op} type="button" className="wl-bevel flex-1 px-1 py-1" disabled={op==="Slice"&&count+selected>16} title={op==="Auto"?"Trim silence":op==="Slice"?"Split across consecutive pads":op} onClick={()=>void edit(op)}>{op}</button>)}
              <select aria-label="Number of slices" className="wl-bevel" value={count} onChange={e=>setCount(+e.target.value)}>{[2,4,8,16].map(n=><option key={n}>{n}</option>)}</select>
            </div>
            <div className="flex items-center gap-2">
              Play <select aria-label="Play mode" className="wl-bevel" value={current.mode??"One-shot"} onChange={e=>{voices.current.get(selected)?.stop();update(selected,{mode:e.target.value as Pad["mode"]});}}>
                <option>One-shot</option><option>Hold</option><option>Loop</option>
              </select>
              Group <select aria-label="Choke group" className="wl-bevel" value={current.group??0} onChange={e=>update(selected,{group:+e.target.value})}>
                <option value={0}>Off</option>{[1,2,3,4].map(n=><option key={n}>{n}</option>)}
              </select>
              <button type="button" className="wl-bevel ml-auto px-2" onClick={()=>{voices.current.get(selected)?.stop();onUpdateTrack({samplerPads:pads.map((p,i)=>i===selected?defaults[i]:p)});}}>Reset pad</button>
            </div>
          </>}
          <div className="grid grid-cols-4 gap-2">
            {([["gain","Volume",0,1,.01],["pitch","Pitch",-24,24,1],["pan","Pan",-1,1,.01],["fine","Fine",-100,100,1],["attack","Attack",0,500,1],["release","Release",0,1000,1],["tone","Tone",100,20000,100]] as const).map(([key,label,min,max,step])=>{
              if(!current.blobKey && key!=="gain" && !(key==="pitch"&&selected>=6))return null;
              const value=current[key]??(key==="tone"?20000:0);
              return <label key={key} className="min-w-0">{label} {value}
                <input aria-label={label} className="wl-slider block w-full" type="range" min={min} max={max} step={step} value={value} onChange={e=>update(selected,{[key]:+e.target.value})}/>
              </label>;
            })}
          </div>
        </fieldset>
        {status && <p role="alert">{status}</p>}
      </section>
    </div>
  );
}
