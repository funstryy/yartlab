import assert from "node:assert/strict";
import {zipSync,strToU8} from "fflate";
import midiFile from "midi-file";
import {readSongs,midiNotes} from "../src/lib/bandlab.ts";
const {writeMidi}=midiFile;
const mod={readSongs,midiNotes};
const zip = entries=>new File([zipSync(entries)],"session.zip");
const json = value=>strToU8(JSON.stringify(value));
async function test(){
  const midi = Uint8Array.from(writeMidi({header:{format:0,ticksPerBeat:96},tracks:[[
    {type:"noteOn",channel:0,noteNumber:60,velocity:90,deltaTime:480},
    {type:"noteOff",channel:0,noteNumber:60,velocity:0,deltaTime:96},
    {type:"endOfTrack",deltaTime:0}
  ]]}));
  const result = await mod.readSongs(zip({
    "witane.json":json({songs:[{dir:"0",name:"Session"}]}),
    "0/song.json":json({tracks:[{name:"Keys",regions:[{sampleId:"a",startPosition:2}]}]}),
    "0/a.mid":midi
  }));
  assert.equal(result.songs[0].name,"Session");
  assert.equal(result.songs[0].tracks[0].regions[0].startPosition,2);
  assert.deepEqual(mod.midiNotes(result.files["0/a.mid"],4),[{midi:60,step:20,durationSteps:4,velocity:90/127}]);
  const stems = await mod.readSongs(zip({"Audio/A.wav":new Uint8Array(4),"B.mp3":new Uint8Array(2)}));
  assert.equal(stems.songs[0].tracks.length,2);
  await assert.rejects(mod.readSongs(new File(["invalid"],"bad.zip")));
  console.log("Archive, MIDI timing, stems and malformed archive checks passed.");
}
test().catch(error=>{console.error(error);process.exitCode=1});
