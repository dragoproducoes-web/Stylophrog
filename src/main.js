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
let octave = 3;
let activePointer = null;
let activeStep = -1;
let audioReady = false;

function renderKeys() {
  keys.replaceChildren();
  noteNames.forEach((name, index) => {
    const key = document.createElement('span');
    key.className = 'key ' + (name.includes('♯') ? 'sharp' : 'natural');
    key.dataset.step = String(index);
    const label = document.createElement('b');
    label.textContent = name;
    key.append(label);
    keys.append(key);
  });
}

function setStatus(message, ready = false, error = false) {
  statusText.textContent = message;
  statusLed.classList.toggle('ready', ready);
  statusLed.classList.toggle('error', error);
}

function stepAt(event) {
  const rect = strip.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return -1;
  return Math.max(0, Math.min(11, Math.floor(((event.clientX - rect.left) / rect.width) * 12)));
}

function showNote(step) {
  if (step < 0) {
    noteReadout.textContent = '— —';
    hzReadout.textContent = '— Hz';
    meter.style.width = '0%';
    cursor.classList.remove('visible');
    keys.querySelectorAll('.key').forEach(key => key.classList.remove('active'));
    return;
  }
  const midi = 12 * (octave + 1) + step;
  const hz = midiToFrequency(midi);
  noteReadout.textContent = noteNames[step] + octave;
  hzReadout.textContent = hz.toFixed(1) + ' Hz';
  meter.style.width = Math.min(100, 18 + hz / 24) + '%';
  cursor.style.left = (((step + 0.5) / 12) * 100) + '%';
  cursor.classList.add('visible');
  keys.querySelectorAll('.key').forEach((key, index) => key.classList.toggle('active', index === step));
}

function playStep(step, retrigger = false) {
  if (step < 0) {
    synth.gateOff();
    activeStep = -1;
    showNote(-1);
    return;
  }
  if (step === activeStep && !retrigger) return;
  activeStep = step;
  const midi = 12 * (octave + 1) + step;
  if (retrigger || !synth.isGated) synth.gateOn(midiToFrequency(midi));
  else synth.setPitch(midiToFrequency(midi));
  showNote(step);
}

async function activateAudio() {
  try {
    const pending = synth.unlock();
    if (synth.context) {
      audioReady = true;
      setStatus('ÁUDIO ATIVO', true);
    }
    await pending;
    audioReady = true;
    setStatus('ÁUDIO ATIVO', true);
  } catch (error) {
    audioReady = false;
    setStatus('ERRO DE ÁUDIO', false, true);
    console.error('StyloFrog audio:', error);
    throw error;
  }
}

strip.addEventListener('pointerdown', async event => {
  event.preventDefault();
  activePointer = event.pointerId;
  try { strip.setPointerCapture(event.pointerId); } catch { /* pointer capture is optional */ }
  const step = stepAt(event);
  try {
    const pending = synth.unlock();
    if (synth.context) {
      playStep(step, true);
      audioReady = true;
      setStatus('ÁUDIO ATIVO', true);
    }
    await pending;
    if (!synth.context) playStep(step, true);
  } catch (error) {
    activePointer = null;
    synth.gateOff();
    setStatus('ERRO DE ÁUDIO', false, true);
    console.error('StyloFrog audio:', error);
  }
});

strip.addEventListener('pointermove', event => {
  if (event.pointerId !== activePointer) return;
  const step = stepAt(event);
  if (step !== activeStep) playStep(step);
});

function release(event) {
  if (activePointer === null || (event && event.pointerId !== activePointer)) return;
  activePointer = null;
  synth.gateOff();
  activeStep = -1;
  showNote(-1);
}
strip.addEventListener('pointerup', release);
strip.addEventListener('pointercancel', release);
strip.addEventListener('lostpointercapture', release);

$('#wake').addEventListener('click', () => { activateAudio().catch(() => {}); });
$('#octave-down').addEventListener('click', () => {
  octave = Math.max(1, octave - 1);
  $('#octave').textContent = String(octave);
  if (activePointer !== null && activeStep >= 0) playStep(activeStep, true);
});
$('#octave-up').addEventListener('click', () => {
  octave = Math.min(6, octave + 1);
  $('#octave').textContent = String(octave);
  if (activePointer !== null && activeStep >= 0) playStep(activeStep, true);
});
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
    activeStep = -1;
    showNote(-1);
  }
});

renderKeys();
setStatus('TOQUE PARA ATIVAR');