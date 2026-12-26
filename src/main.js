import { StylophrogAudio, midiToFrequency } from './audio-engine.js';

const $ = (selector) => document.querySelector(selector);
const synth = new StylophrogAudio();
const rail = $('#pitch-rail');
const cursor = $('#rail-cursor');
const noteName = $('#note-name');
const frequencyReadout = $('#frequency');
const status = $('#audio-status');
const statusDot = $('#status-dot');
const power = $('#power');
const powerCaption = $('#power-caption');
const octaveValue = $('#octave-value');
const meterFill = $('#meter-fill');
const noteNames = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const BASE_TOP_MIDI = 84;
let octave = 0;
let activePointer = null;
let activeStep = -1;
let audioReady = false;

function buildRail() {
  const markings = $('#rail-markings');
  const labels = $('#rail-note-labels');
  for (let step = 0; step < 24; step++) {
    const midi = BASE_TOP_MIDI - step;
    const name = noteNames[midi % 12];
    const octaveNumber = Math.floor(midi / 12) - 1;
    const marker = document.createElement('span');
    marker.className = 'rail-tick ' + (name.includes('♯') ? 'black-key' : 'white-key') + ' ' + (name === 'C' ? 'octave-mark' : '');
    marker.style.top = ((step + 0.5) / 24 * 100) + '%';
    markings.append(marker);
    const label = document.createElement('span');
    label.className = 'rail-label ' + (name.includes('♯') ? 'sharp-label' : '');
    label.style.top = ((step + 0.5) / 24 * 100) + '%';
    label.textContent = name === 'C' ? 'C' + octaveNumber : name;
    labels.append(label);
  }
}

function setStatus(message, ready = false, error = false) {
  status.textContent = message;
  statusDot.classList.toggle('ready', ready);
  statusDot.classList.toggle('error', error);
  power.classList.toggle('is-on', ready);
  powerCaption.textContent = ready ? 'SYSTEM ONLINE' : error ? 'CHECK AUDIO' : 'WAKE THE FROG';
}

async function wakeAudio() {
  try {
    const ready = await synth.start();
    audioReady = ready;
    setStatus(ready ? 'AUDIO ONLINE' : 'TAP TO START', ready);
    return ready;
  } catch (error) {
    audioReady = false;
    setStatus('AUDIO UNAVAILABLE', false, true);
    console.error(error);
    return false;
  }
}

function stepFromPointer(event) {
  const rect = rail.getBoundingClientRect();
  if (event.clientY < rect.top || event.clientY > rect.bottom || event.clientX < rect.left || event.clientX > rect.right) return -1;
  return Math.max(0, Math.min(23, Math.floor(((event.clientY - rect.top) / rect.height) * 24)));
}

async function playStep(step) {
  if (step < 0) {
    if (activeStep !== -1) synth.noteOff();
    activeStep = -1;
    cursor.classList.remove('visible');
    noteName.textContent = '— —';
    frequencyReadout.textContent = '000.0 Hz';
    meterFill.style.width = '0%';
    return;
  }
  if (step === activeStep) return;
  const midi = BASE_TOP_MIDI - step + octave * 12;
  const hz = midiToFrequency(midi);
  try {
    await synth.noteOn(hz, 0.78);
    activeStep = step;
    const label = noteNames[((midi % 12) + 12) % 12];
    const octaveNumber = Math.floor(midi / 12) - 1;
    noteName.textContent = label + octaveNumber;
    frequencyReadout.textContent = hz.toFixed(1) + ' Hz';
    cursor.style.top = ((step + 0.5) / 24 * 100) + '%';
    cursor.classList.add('visible');
    meterFill.style.width = Math.min(100, 22 + hz / 125) + '%';
  } catch (error) {
    setStatus('AUDIO UNAVAILABLE', false, true);
    console.error(error);
  }
}

rail.addEventListener('pointerdown', async (event) => {
  activePointer = event.pointerId;
  try { rail.setPointerCapture(event.pointerId); } catch { /* capture may be unavailable */ }
  if (!audioReady && !(await wakeAudio())) {
    activePointer = null;
    return;
  }
  await playStep(stepFromPointer(event));
});
rail.addEventListener('pointermove', (event) => {
  if (activePointer !== event.pointerId) return;
  playStep(stepFromPointer(event));
});
function releasePointer(event) {
  if (activePointer !== null && (!event || event.pointerId === activePointer)) {
    activePointer = null;
    activeStep = -1;
    synth.noteOff();
    cursor.classList.remove('visible');
    noteName.textContent = '— —';
    frequencyReadout.textContent = '000.0 Hz';
    meterFill.style.width = '0%';
  }
}
rail.addEventListener('pointerup', releasePointer);
rail.addEventListener('pointercancel', releasePointer);
rail.addEventListener('lostpointercapture', releasePointer);

power.addEventListener('click', async () => {
  if (audioReady) {
    releasePointer();
    await synth.destroy();
    audioReady = false;
    setStatus('SLEEP MODE');
  } else {
    await wakeAudio();
  }
});

$('#waveform').addEventListener('change', (event) => synth.setWaveform(event.target.value));
$('#oct-down').addEventListener('click', () => { octave = Math.max(-1, octave - 1); octaveValue.textContent = octave > 0 ? '+' + octave : octave; if (activePointer !== null && activeStep >= 0) { const step = activeStep; activeStep = -1; playStep(step); } });
$('#oct-up').addEventListener('click', () => { octave = Math.min(1, octave + 1); octaveValue.textContent = octave > 0 ? '+' + octave : octave; if (activePointer !== null && activeStep >= 0) { const step = activeStep; activeStep = -1; playStep(step); } });
$('#cutoff').addEventListener('input', (event) => { const v = Number(event.target.value); synth.setCutoff(v); $('#cutoff-value').textContent = v >= 1000 ? (v / 1000).toFixed(1) + ' kHz' : v + ' Hz'; });
$('#resonance').addEventListener('input', (event) => { const v = Number(event.target.value); synth.setResonance(v); $('#res-value').textContent = v.toFixed(1); });
$('#delay-time').addEventListener('input', (event) => { const v = Number(event.target.value); synth.setDelay(v / 1000); $('#delay-value').textContent = v + ' ms'; });
$('#delay-mix').addEventListener('input', (event) => { const v = Number(event.target.value); synth.setDelayMix(v / 100); $('#mix-value').textContent = v + '%'; });
$('#volume').addEventListener('input', (event) => { const v = Number(event.target.value); synth.setVolume(v / 100); $('#volume-value').textContent = v + '%'; });

buildRail();
setStatus('SLEEP MODE');