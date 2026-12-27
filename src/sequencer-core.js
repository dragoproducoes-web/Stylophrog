import { SCALE_CATALOG } from './music-theory.js';
export const ROOT_NAMES=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
export const COMPATIBLE_SCALES=SCALE_CATALOG.filter(item=>item.tuning==='12-TET');
export function midiInScale(midi,root,intervals){const pc=((Math.trunc(Number(midi))-Math.trunc(Number(root)))%12+12)%12;return intervals.some(interval=>Math.round(interval)===pc);}
export function filterMidiToScale(midi,{root=0,intervals=[0,2,4,5,7,9,11],mode='skip',minMidi=48,maxMidi=71}={}){const note=Math.trunc(Number(midi));if(!Number.isFinite(note)||note<minMidi||note>maxMidi)return -1;if(midiInScale(note,root,intervals))return note;if(mode!=='quantize')return -1;let best=-1,bestDistance=Infinity;for(let candidate=minMidi;candidate<=maxMidi;candidate++){if(!midiInScale(candidate,root,intervals))continue;const distance=Math.abs(candidate-note);if(distance<bestDistance||(distance===bestDistance&&candidate<best)){best=candidate;bestDistance=distance;}}return best;}
