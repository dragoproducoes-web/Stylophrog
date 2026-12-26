import { FrogStylophoneAudio, midiToFrequency } from './audio-engine.js';

const $ = selector => document.querySelector(selector);
const synth = new FrogStylophoneAudio();
const strip = $('#pitch-strip');
const keys = $('#keys');
const cursor = $('#touch-cursor');
const statusText = $('#status-text');
const statusLed = $('#status-led');
const noteReadout = $('#note-readout');
const hzReadout = $('#hz-readout');
const meter = $('#meter');
const noteNames = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const naturalPitchClasses = new Set([0, 2, 4, 5, 7, 9, 11]);
let activePointer = null;
let activeMidi = -1;
let tuningPointer = null;
let landscapeRequested = false;

function noteName(midi) {
  return noteNames[midi % 12] + (Math.floor(midi / 12) - 1);
}

function renderKeys() {
  keys.replaceChildren();
  let whiteIndex = 0;
  for (let midi = 48; midi <= 71; midi += 1) {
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
    centerBend();
    return;
  }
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
    if (synth.context) {
      setStatus('ÁUDIO ATIVO', true);
    }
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
  requestLandscape();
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

function release(event) {
  if (activePointer === null || (event && event.pointerId !== activePointer)) return;
  activePointer = null;
  synth.gateOff();
  activeMidi = -1;
  showNote(-1);
  centerBend();
}
strip.addEventListener('pointerup', release);
strip.addEventListener('pointercancel', release);
strip.addEventListener('lostpointercapture', release);

const bend = $('#pitch-bend');
function updateBend() {
  const semitones = (Number(bend.value) / 100) * synth.settings.pitchBendRange;
  synth.setPitchBend(semitones);
  $('#bend-value').textContent = (semitones > 0 ? '+' : '') + semitones.toFixed(1) + ' st';
  if (activeMidi >= 0) showNote(activeMidi);
}
bend.addEventListener('input', updateBend);
function centerBend() {
  bend.value = '0';
  updateBend();
}
bend.addEventListener('pointerup', centerBend);
bend.addEventListener('pointercancel', centerBend);
bend.addEventListener('change', () => {
  if (document.activeElement !== bend) centerBend();
});

$('#bend-range').addEventListener('input', event => {
  const range = synth.setPitchBendRange(Number(event.target.value));
  $('#bend-range-value').textContent = '±' + range + ' st';
  updateBend();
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

$('#wake').addEventListener('click', () => { activateAudio().catch(() => {}); });
$('#croak').addEventListener('input', event => {
  const value = Number(event.target.value);
  synth.setCroak(value / 100);
  $('#croak-value').textContent = value + '%';
});
$('#wobble').addEventListener('input', event => {
  const value = Number(event.target.value);
  synth.setWobble(value / 100);
  $('#wobble-value').textContent = value + '%';
});
$('#volume').addEventListener('input', event => {
  const value = Number(event.target.value);
  synth.setVolume(value / 100);
  $('#volume-value').textContent = value + '%';
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    synth.gateOff();
    activePointer = null;
    activeMidi = -1;
    showNote(-1);
    centerBend();
  }
});

renderKeys();
setTuning(440);
setStatus('TOQUE PARA ATIVAR');
