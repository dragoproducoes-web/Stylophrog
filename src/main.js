import { FrogStylophoneAudio, midiToFrequency } from './audio-engine.js';
import { AudioRecorder, RecordingLibrary, recordingFilename } from './recording.js';
import { SequencerController } from './sequencer-ui.js';

const $ = selector => document.querySelector(selector);
const synth = new FrogStylophoneAudio();
const recordingLibrary = new RecordingLibrary();
let audioRecorder = null, isRecording = false, selectedOctave = 3, lastRecordingUrl = null;
const strip = $('#pitch-strip');
const keys = $('#keys');
const cursor = $('#touch-cursor');
const statusText = $('#status-text');
const statusLed = $('#status-led');
const noteReadout = $('#note-readout');
const hzReadout = $('#hz-readout');
const meter = $('#meter');
const bendPad = $('#pitch-bend-pad');
const bendCap = $('#pitch-bend-cap');
const bendValue = $('#bend-value');
const noteNames = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const naturalPitchClasses = new Set([0, 2, 4, 5, 7, 9, 11]);
let activePointer = null;
let activeMidi = -1;
let bendPointer = null;
let bendOffset = 0;
let tuningPointer = null;
let landscapeRequested = false;
let sequencer = null;

function noteName(midi) {
  return noteNames[midi % 12] + (Math.floor(midi / 12) - 1);
}

function renderKeys() {
  keys.replaceChildren();
  let whiteIndex = 0;
  const firstMidi = (selectedOctave + 1) * 12;
  for (let midi = firstMidi; midi < firstMidi + 24; midi += 1) {
    const pitchClass = midi % 12;
    const natural = naturalPitchClasses.has(pitchClass);
    const key = document.createElement('button');
    key.type = 'button';
    key.className = 'key ' + (natural ? 'natural' : 'sharp');
    key.dataset.midi = String(midi);
    key.setAttribute('aria-label', noteName(midi));
    key.title = noteName(midi);
    const label = document.createElement('span');
    label.textContent = noteName(midi);
    key.append(label);
    if (natural) {
      key.style.gridColumn = String(whiteIndex + 1);
      keys.append(key);
      whiteIndex += 1;
    } else {
      key.style.left = ((whiteIndex / 14) * 100) + '%';
      keys.append(key);
    }
  }
}

function updateOctaveLabels() {
  const lastOctave = selectedOctave + 1;
  $('#keyboard-range-label span:last-child').textContent = `C${selectedOctave} — B${lastOctave} · 24 SEMITONS`;
  $('.octave-labels').innerHTML = `<span>OITAVA ${selectedOctave}</span><span>OITAVA ${lastOctave}</span>`;
  $('#pitch-strip').setAttribute('aria-label', `Teclado cromático de duas oitavas, C${selectedOctave} a B${lastOctave}. Toque e deslize pelas teclas brancas e pretas. Solte para silenciar.`);
}
$('#octave-select').addEventListener('change', event => { synth.gateOff(); activeMidi = -1; showNote(-1); selectedOctave = Number(event.target.value); renderKeys(); updateOctaveLabels(); sequencer?.setOctave(selectedOctave); });
function setStatus(message, ready = false, error = false) {
  statusText.textContent = message;
  statusLed.classList.toggle('ready', ready);
  statusLed.classList.toggle('error', error);
}

function requestLandscape() {
  if (landscapeRequested) return;
  landscapeRequested = true;
  try {
    const orientation = window.screen?.orientation;
    if (orientation?.lock) orientation.lock('landscape').catch(() => {});
  } catch { /* iOS Safari may not expose orientation locking */ }
}

function midiAtPoint(x, y) {
  const element = document.elementFromPoint(x, y);
  const key = element?.closest('#keys [data-midi]');
  return key && keys.contains(key) ? Number(key.dataset.midi) : -1;
}

function showNote(midi) {
  if (midi < 0) {
    noteReadout.textContent = '— —';
    hzReadout.textContent = '— Hz';
    meter.style.width = '0%';
    cursor.classList.remove('visible');
    keys.querySelectorAll('.key').forEach(key => key.classList.remove('active'));
    return;
  }
  const baseHz = midiToFrequency(midi, synth.settings.tuning);
  const hz = baseHz * (2 ** (synth.pitchBendSemitones / 12));
  noteReadout.textContent = noteName(midi);
  hzReadout.textContent = hz.toFixed(1) + ' Hz';
  meter.style.width = Math.min(100, 18 + hz / 24) + '%';
  const key = keys.querySelector('[data-midi="' + midi + '"]');
  if (key) {
    const stripRect = strip.getBoundingClientRect();
    const keyRect = key.getBoundingClientRect();
    cursor.style.left = (((keyRect.left + keyRect.width / 2 - stripRect.left) / stripRect.width) * 100) + '%';
  }
  cursor.classList.add('visible');
  keys.querySelectorAll('.key').forEach(item => item.classList.toggle('active', Number(item.dataset.midi) === midi));
}

function playMidi(midi, retrigger = false) {
  if (midi < 0) {
    synth.gateOff();
    activeMidi = -1;
    showNote(-1);
    return;
  }
  if (sequencer?.scaleEnabled) midi = sequencer.filterMidi(midi);
  if (midi < 0) { synth.gateOff(); activeMidi = -1; showNote(-1); return; }
  if (midi === activeMidi && !retrigger) return;
  activeMidi = midi;
  const frequency = midiToFrequency(midi, synth.settings.tuning);
  if (retrigger || !synth.isGated) synth.gateOn(frequency);
  else synth.setPitch(frequency);
  showNote(midi);
}

async function activateAudio() {
  try {
    requestLandscape();
    const pending = synth.unlock();
    if (synth.context) setStatus('ÁUDIO ATIVO', true);
    await pending;
    setStatus('ÁUDIO ATIVO', true);
  } catch (error) {
    setStatus('ERRO DE ÁUDIO', false, true);
    console.error('StyloFrog audio:', error);
    throw error;
  }
}

strip.addEventListener('pointerdown', async event => {
  event.preventDefault();
  sequencer?.stop(false);
  requestLandscape();
  if (activePointer !== null) return;
  activePointer = event.pointerId;
  try { strip.setPointerCapture(event.pointerId); } catch { /* pointer capture is optional */ }
  const midi = midiAtPoint(event.clientX, event.clientY);
  try {
    const pending = synth.unlock();
    if (synth.context) {
      playMidi(midi, true);
      setStatus('ÁUDIO ATIVO', true);
    }
    await pending;
    if (!synth.context) playMidi(midi, true);
  } catch (error) {
    activePointer = null;
    synth.gateOff();
    setStatus('ERRO DE ÁUDIO', false, true);
    console.error('StyloFrog audio:', error);
  }
});

strip.addEventListener('pointermove', event => {
  if (event.pointerId !== activePointer) return;
  playMidi(midiAtPoint(event.clientX, event.clientY));
});

function releaseKeyboard(event) {
  if (activePointer === null || (event && event.pointerId !== activePointer)) return;
  activePointer = null;
  synth.gateOff();
  activeMidi = -1;
  showNote(-1);
}
strip.addEventListener('pointerup', releaseKeyboard);
strip.addEventListener('pointercancel', releaseKeyboard);
strip.addEventListener('lostpointercapture', releaseKeyboard);

// The left pad owns its pointer independently from the keyboard pointer.
// Only the vertical coordinate changes pitch; horizontal motion is ignored.
function updateBendFromPosition(clientY) {
  const rect = bendPad.getBoundingClientRect();
  const maxTravel = Math.max(20, rect.height * 0.27);
  bendOffset = Math.max(-maxTravel, Math.min(maxTravel, clientY - rect.top - rect.height / 2));
  const sensitivity = Number($('#bend-sensitivity').value) / 100;
  const semitones = -(bendOffset / maxTravel) * synth.settings.pitchBendRange * sensitivity;
  synth.setPitchBend(semitones);
  bendCap.style.setProperty('--bend-offset', bendOffset + 'px');
  bendValue.textContent = (semitones > 0 ? '+' : '') + semitones.toFixed(1) + ' st';
  bendPad.setAttribute('aria-valuenow', semitones.toFixed(1));
  bendPad.setAttribute('aria-valuemin', String(-synth.settings.pitchBendRange));
  bendPad.setAttribute('aria-valuemax', String(synth.settings.pitchBendRange));
  if (activeMidi >= 0) showNote(activeMidi);
}

function centerBend() {
  bendOffset = 0;
  bendCap.style.setProperty('--bend-offset', '0px');
  synth.setPitchBend(0);
  bendValue.textContent = '0.0 st';
  bendPad.setAttribute('aria-valuenow', '0');
  if (activeMidi >= 0) showNote(activeMidi);
}

bendPad.addEventListener('pointerdown', event => {
  event.preventDefault();
  if (bendPointer !== null) return;
  requestLandscape();
  bendPointer = event.pointerId;
  try { bendPad.setPointerCapture(event.pointerId); } catch { /* capture unavailable for synthetic pointer events */ }
  updateBendFromPosition(event.clientY);
});
bendPad.addEventListener('pointermove', event => {
  if (event.pointerId === bendPointer) updateBendFromPosition(event.clientY);
});
function releaseBend(event) {
  if (bendPointer === null || (event && event.pointerId !== bendPointer)) return;
  bendPointer = null;
  centerBend();
}
bendPad.addEventListener('pointerup', releaseBend);
bendPad.addEventListener('pointercancel', releaseBend);
bendPad.addEventListener('lostpointercapture', releaseBend);
bendPad.addEventListener('keydown', event => {
  const range = synth.settings.pitchBendRange;
  let next = synth.pitchBendSemitones;
  if (event.key === 'ArrowUp') next = Math.min(range, next + 0.1);
  else if (event.key === 'ArrowDown') next = Math.max(-range, next - 0.1);
  else if (event.key === 'Home') next = 0;
  else return;
  event.preventDefault();
  synth.setPitchBend(next);
  bendValue.textContent = (next > 0 ? '+' : '') + next.toFixed(1) + ' st';
  bendPad.setAttribute('aria-valuenow', String(next));
  if (activeMidi >= 0) showNote(activeMidi);
});

$('#bend-sensitivity').addEventListener('input', () => {
  $('#bend-sensitivity-value').textContent = `${$('#bend-sensitivity').value}%`;
  if (bendPointer !== null) { const rect = bendPad.getBoundingClientRect(); updateBendFromPosition(rect.top + rect.height / 2 + bendOffset); } else centerBend();
});
$('#bend-range').addEventListener('input', event => {
  const range = synth.setPitchBendRange(Number(event.target.value));
  $('#bend-range-value').textContent = '±' + range + ' st';
  bendPad.setAttribute('aria-valuemin', String(-range));
  bendPad.setAttribute('aria-valuemax', String(range));
  if (bendPointer !== null) updateBendFromPosition(bendPad.getBoundingClientRect().top + bendPad.getBoundingClientRect().height / 2 + bendOffset);
  else centerBend();
});

const tuningKnob = $('#tuning-knob');
function setTuning(value) {
  const tuning = synth.setTuning(value);
  tuningKnob.setAttribute('aria-valuenow', String(tuning));
  tuningKnob.style.setProperty('--knob-angle', ((tuning - 440) * 3.375) + 'deg');
  $('#tuning-value').textContent = tuning + ' Hz';
  if (activeMidi >= 0) {
    synth.setPitch(midiToFrequency(activeMidi, tuning));
    showNote(activeMidi);
  }
}
tuningKnob.addEventListener('pointerdown', event => {
  event.preventDefault();
  tuningPointer = { id: event.pointerId, y: event.clientY, value: synth.settings.tuning };
  try { tuningKnob.setPointerCapture(event.pointerId); } catch { /* optional */ }
});
tuningKnob.addEventListener('pointermove', event => {
  if (!tuningPointer || tuningPointer.id !== event.pointerId) return;
  setTuning(tuningPointer.value + Math.round((tuningPointer.y - event.clientY) / 2));
});
function finishTuning(event) {
  if (!tuningPointer || (event && tuningPointer.id !== event.pointerId)) return;
  tuningPointer = null;
}
tuningKnob.addEventListener('pointerup', finishTuning);
tuningKnob.addEventListener('pointercancel', finishTuning);
tuningKnob.addEventListener('keydown', event => {
  let next = synth.settings.tuning;
  if (event.key === 'ArrowUp' || event.key === 'ArrowRight') next += event.shiftKey ? 5 : 1;
  else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') next -= event.shiftKey ? 5 : 1;
  else if (event.key === 'PageUp') next += 10;
  else if (event.key === 'PageDown') next -= 10;
  else if (event.key === 'Home') next = 400;
  else if (event.key === 'End') next = 480;
  else return;
  event.preventDefault();
  setTuning(next);
});

// Advanced synthesis controls.
const $id = id => document.getElementById(id);
const percent = value => Math.round(Number(value)) + '%';
const seconds = value => Number(value) >= 1 ? Number(value).toFixed(1) + ' s' : Math.round(Number(value) * 1000) + ' ms';
const hz = value => Number(value) >= 1000 ? (Number(value) / 1000).toFixed(1) + ' kHz' : Math.round(Number(value)) + ' Hz';

function syncAdvancedControls() {
  const s = synth.settings;
  $('#croak').value = Math.round(s.croak * 100);
  $('#croak-value').textContent = percent(s.croak * 100);
  $('#wobble').value = Math.round(s.wobble * 100);
  $('#wobble-value').textContent = percent(s.wobble * 100);
  $id('timbre-preset').value = s.timbre;
  $id('waveform').value = s.waveform;
  $id('sub-waveform').value = s.subWaveform;
  $id('sub-level').value = Math.round(s.subLevel * 100);
  $id('filter-type').value = s.filterType;
  $id('filter-cutoff').value = Math.round(s.filterCutoff);
  $id('filter-resonance').value = s.filterResonance;
  $id('vibrato-rate').value = s.vibratoRate;
  $id('vibrato-depth').value = s.vibratoDepth;
  $id('attack').value = Math.round(s.envelope.attack * 1000);
  $id('decay').value = Math.round(s.envelope.decay * 1000);
  $id('sustain').value = Math.round(s.envelope.sustain * 100);
  $id('release').value = Math.round(s.envelope.release * 1000);
  $id('distortion').value = Math.round(s.distortion * 100);
  $id('chorus').value = Math.round(s.chorus * 100);
  $id('chorus-rate').value = s.chorusRate;
  $id('reverb').value = Math.round(s.reverb * 100);
  $id('reverb-decay').value = s.reverbDecay;
  $id('delay').value = Math.round(s.delay * 100);
  $id('delay-time').value = Math.round(s.delayTime * 1000);
  $id('delay-feedback').value = Math.round(s.delayFeedback * 100);
  updateAdvancedReadouts();
}

function updateAdvancedReadouts() {
  $id('sub-level-value').textContent = percent($id('sub-level').value);
  $id('filter-cutoff-value').textContent = hz($id('filter-cutoff').value);
  $id('filter-resonance-value').textContent = Number($id('filter-resonance').value).toFixed(1);
  $id('vibrato-rate-value').textContent = Number($id('vibrato-rate').value).toFixed(1) + ' Hz';
  $id('vibrato-depth-value').textContent = Number($id('vibrato-depth').value).toFixed(1);
  $id('attack-value').textContent = Math.round(Number($id('attack').value)) + ' ms';
  $id('decay-value').textContent = Math.round(Number($id('decay').value)) + ' ms';
  $id('sustain-value').textContent = percent($id('sustain').value);
  $id('release-value').textContent = Math.round(Number($id('release').value)) + ' ms';
  $id('distortion-value').textContent = percent($id('distortion').value);
  $id('chorus-value').textContent = percent($id('chorus').value);
  $id('chorus-rate-value').textContent = Number($id('chorus-rate').value).toFixed(2) + ' Hz';
  $id('reverb-value').textContent = percent($id('reverb').value);
  $id('reverb-decay-value').textContent = Number($id('reverb-decay').value).toFixed(1) + ' s';
  $id('delay-value').textContent = percent($id('delay').value);
  $id('delay-time-value').textContent = Math.round(Number($id('delay-time').value)) + ' ms';
  $id('delay-feedback-value').textContent = percent($id('delay-feedback').value);
}

$('#timbre-preset').addEventListener('change', event => {
  synth.setTimbrePreset(event.target.value);
  syncAdvancedControls();
});
$('#waveform').addEventListener('change', event => synth.setWaveform(event.target.value));
$('#sub-waveform').addEventListener('change', event => synth.setSubWaveform(event.target.value));
$('#filter-type').addEventListener('change', event => synth.setFilterType(event.target.value));
$('#sub-level').addEventListener('input', event => { synth.setSubLevel(Number(event.target.value) / 100); updateAdvancedReadouts(); });
$('#filter-cutoff').addEventListener('input', event => { synth.setFilterCutoff(Number(event.target.value)); updateAdvancedReadouts(); });
$('#filter-resonance').addEventListener('input', event => { synth.setFilterResonance(Number(event.target.value)); updateAdvancedReadouts(); });
$('#vibrato-rate').addEventListener('input', event => { synth.setVibratoRate(Number(event.target.value)); updateAdvancedReadouts(); });
$('#vibrato-depth').addEventListener('input', event => {
  synth.setVibratoDepth(Number(event.target.value));
  $('#wobble').value = Math.round(synth.settings.wobble * 100);
  $('#wobble-value').textContent = percent(synth.settings.wobble * 100);
  updateAdvancedReadouts();
});

function updateEnvelope() {
  synth.setEnvelope({
    attack: Number($id('attack').value) / 1000,
    decay: Number($id('decay').value) / 1000,
    sustain: Number($id('sustain').value) / 100,
    release: Number($id('release').value) / 1000
  });
  updateAdvancedReadouts();
}
['attack', 'decay', 'sustain', 'release'].forEach(id => $id(id).addEventListener('input', updateEnvelope));
$('#distortion').addEventListener('input', event => { synth.setDistortion(Number(event.target.value) / 100); updateAdvancedReadouts(); });
$('#chorus').addEventListener('input', event => { synth.setChorus(Number(event.target.value) / 100); updateAdvancedReadouts(); });
$('#chorus-rate').addEventListener('input', event => { synth.setChorus(synth.settings.chorus, Number(event.target.value)); updateAdvancedReadouts(); });
$('#reverb').addEventListener('input', event => { synth.setReverb(Number(event.target.value) / 100); updateAdvancedReadouts(); });
$('#reverb-decay').addEventListener('input', updateAdvancedReadouts);
$('#reverb-decay').addEventListener('change', event => synth.setReverb(synth.settings.reverb, Number(event.target.value)));
$('#delay').addEventListener('input', event => { synth.setDelay(Number(event.target.value) / 100); updateAdvancedReadouts(); });
$('#delay-time').addEventListener('input', event => { synth.setDelay(synth.settings.delay, Number(event.target.value) / 1000); updateAdvancedReadouts(); });
$('#delay-feedback').addEventListener('input', event => { synth.setDelay(synth.settings.delay, synth.settings.delayTime, Number(event.target.value) / 100); updateAdvancedReadouts(); });

$('#wake').addEventListener('click', () => { activateAudio().catch(() => {}); });
$('#croak').addEventListener('input', event => {
  const value = Number(event.target.value);
  synth.setCroak(value / 100);
  $('#croak-value').textContent = value + '%';
  if (synth.settings.timbre === 'frog') $id('filter-cutoff').value = Math.round(synth.settings.filterCutoff);
  updateAdvancedReadouts();
});
$('#wobble').addEventListener('input', event => {
  const value = Number(event.target.value);
  synth.setWobble(value / 100);
  $('#wobble-value').textContent = value + '%';
  $id('vibrato-depth').value = synth.settings.vibratoDepth;
  updateAdvancedReadouts();
});
$('#volume').addEventListener('input', event => { const value = Number(event.target.value); synth.setVolume(value / 100); $('#volume-value').textContent = value + '%'; });
function formatTakeDuration(seconds) { const total = Math.max(0, Math.floor(seconds)); return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`; }
function releaseRecordingUrl() { if (lastRecordingUrl) URL.revokeObjectURL(lastRecordingUrl); lastRecordingUrl = null; }
async function renderRecordingLibrary() {
 const list=$('#recordings-list'),takes=await recordingLibrary.list(); list.replaceChildren();
 if(!takes.length){const empty=document.createElement('p');empty.className='recordings-empty';empty.textContent='Nenhuma gravação salva ainda.';list.append(empty);return;}
 for(const take of takes){const item=document.createElement('article');item.className='recording-item';const info=document.createElement('div');info.className='recording-info';const title=document.createElement('strong');title.textContent=take.name;const meta=document.createElement('small');meta.textContent=`${formatTakeDuration(take.duration)} · ${(take.blob.size/1024).toFixed(0)} KB · ${take.mimeType}`;info.append(title,meta);const actions=document.createElement('div');actions.className='recording-actions';
 const play=document.createElement('button');play.type='button';play.textContent='▶';play.setAttribute('aria-label',`Reproduzir ${take.name}`);play.addEventListener('click',()=>{releaseRecordingUrl();lastRecordingUrl=URL.createObjectURL(take.blob);$('#recording-player').src=lastRecordingUrl;$('#recording-player').play().catch(error=>setStatus(`ERRO AO REPRODUZIR: ${error.message}`,false,true));});
 const save=document.createElement('button');save.type='button';save.textContent='SALVAR / COMPARTILHAR';save.addEventListener('click',()=>exportTake(take));
 const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label',`Apagar ${take.name}`);remove.addEventListener('click',async()=>{await recordingLibrary.delete(take.id);await renderRecordingLibrary();});actions.append(play,save,remove);item.append(info,actions);list.append(item);}
}
async function exportTake(take){const file=new File([take.blob],take.name,{type:take.mimeType});try{if(navigator.share&&navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:take.name});else{const url=URL.createObjectURL(take.blob),a=document.createElement('a');a.href=url;a.download=take.name;a.rel='noopener';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);}}catch(error){if(error.name!=='AbortError')setStatus(`FALHA AO EXPORTAR: ${error.message}`,false,true);}}
$('#record-toggle').addEventListener('click',async()=>{const button=$('#record-toggle');try{if(!isRecording){await activateAudio();if(!synth.mediaStreamDestination?.stream)throw new Error('Este navegador não oferece uma saída de áudio capturável.');audioRecorder=new AudioRecorder(synth.mediaStreamDestination.stream);await audioRecorder.start();isRecording=true;button.textContent='■ PARAR';button.classList.add('recording');$('#recording-status').textContent='GRAVANDO MASTER';}else{const take=await audioRecorder.stop();isRecording=false;button.textContent='● REC';button.classList.remove('recording');$('#recording-status').textContent='GRAVAÇÃO FINALIZADA';const name=recordingFilename(take.mimeType);await recordingLibrary.add({...take,id:globalThis.crypto?.randomUUID?.()||`${Date.now()}`,name,createdAt:Date.now()});await renderRecordingLibrary();releaseRecordingUrl();lastRecordingUrl=URL.createObjectURL(take.blob);$('#recording-player').src=lastRecordingUrl;}}catch(error){isRecording=false;button.textContent='● REC';button.classList.remove('recording');$('#recording-status').textContent='ERRO NA GRAVAÇÃO';setStatus(error.message,false,true);}});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    sequencer?.stop();
    synth.gateOff();
    activePointer = null;
    activeMidi = -1;
    bendPointer = null;
    showNote(-1);
    centerBend();
  }
});

renderKeys();
updateOctaveLabels();
sequencer = new SequencerController({ synth, midiToFrequency, getOctave: () => selectedOctave, onNote: midi => playMidi(midi, true), onSilence: () => playMidi(-1), onActivateAudio: activateAudio });
$('#bend-sensitivity-value').textContent = `${$('#bend-sensitivity').value}%`;
renderRecordingLibrary().catch(error => console.warn('Biblioteca de gravações indisponível:', error));
setTuning(440);
syncAdvancedControls();
setStatus('TOQUE PARA ATIVAR');
