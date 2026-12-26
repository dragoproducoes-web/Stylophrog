import test from 'node:test';
import assert from 'node:assert/strict';
import { FrogStylophoneAudio, midiToFrequency } from '../src/audio-engine.js';
import { supportedRecordingMime, recordingFilename } from '../src/recording.js';

class Param {
  constructor(value = 0) { this.value = value; this.events = []; }
  setValueAtTime(value, time) { this.value = value; this.events.push(['set', value, time]); }
  setTargetAtTime(value, time, constant) { this.value = value; this.events.push(['target', value, time, constant]); }
  linearRampToValueAtTime(value, time) { this.value = value; this.events.push(['linear', value, time]); }
  exponentialRampToValueAtTime(value, time) { this.value = value; this.events.push(['exp', value, time]); }
  cancelScheduledValues(time) { this.events.push(['cancel', time]); }
  cancelAndHoldAtTime(time) { this.events.push(['hold', time]); }
}
class Node {
  constructor() { this.connections = []; }
  connect(node) { this.connections.push(node); return node; }
  disconnect() { this.disconnected = true; }
}
class Oscillator extends Node {
  constructor() { super(); this.frequency = new Param(440); this.detune = new Param(); this.type = 'sine'; }
  start() { this.started = true; }
  stop() { this.stopped = true; }
}
class Gain extends Node { constructor() { super(); this.gain = new Param(1); } }
class Filter extends Node {
  constructor() { super(); this.frequency = new Param(); this.Q = new Param(); this.type = 'lowpass'; }
}
class Delay extends Node { constructor() { super(); this.delayTime = new Param(); } }
class WaveShaper extends Node { constructor() { super(); this.curve = null; this.oversample = 'none'; } }
class Convolver extends Node { constructor() { super(); this.buffer = null; } }

class FakeMediaElement {
  constructor() { this.plays = 0; this.attributes = {}; this.style = {}; }
  setAttribute(name, value) { this.attributes[name] = value; }
  play() { this.plays += 1; return Promise.resolve(); }
}
class FakeDocument {
  constructor() { this.body = { children: [], append: element => this.body.children.push(element) }; this.audio = null; }
  createElement(tag) { assert.equal(tag, 'audio'); this.audio = new FakeMediaElement(); return this.audio; }
}

class FakeAudioContext {
  constructor() {
    this.state = 'suspended'; this.currentTime = 0; this.sampleRate = 48000; this.destination = new Node();
    this.oscillators = []; this.filters = []; this.gains = [];
  }
  createMediaStreamDestination() { const n = new Node(); n.stream = { id: 'fake-stream' }; this.mediaStreamDestination = n; return n; }
  createOscillator() { const n = new Oscillator(); this.oscillators.push(n); return n; }
  createGain() { const n = new Gain(); this.gains.push(n); return n; }
  createBiquadFilter() { const n = new Filter(); this.filters.push(n); return n; }
  createDelay() { return new Delay(); }
  createWaveShaper() { return new WaveShaper(); }
  createConvolver() { return new Convolver(); }
  createBuffer(channels, length, sampleRate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { numberOfChannels: channels, length, sampleRate, getChannelData: channel => data[channel] };
  }
  createDynamicsCompressor() { return new Node(); }
  createAnalyser() { const n = new Node(); n.fftSize = 0; return n; }
  async resume() { this.state = 'running'; }
  async close() { this.state = 'closed'; }
}

test('MIDI notes map to equal-tempered frequencies', () => {
  assert.equal(midiToFrequency(69), 440);
  assert.ok(Math.abs(midiToFrequency(60) - 261.625565) < 0.001);
});

test('unlock creates a live audio graph and resumes a suspended context', async () => {
  const synth = new FrogStylophoneAudio({ AudioContextClass: FakeAudioContext });
  await synth.unlock();
  assert.equal(synth.context.state, 'running');
  assert.equal(synth.oscillators.length, 3, 'two tone oscillators plus one vibrato oscillator');
  assert.ok(synth.filters.some(node => node.type === 'bandpass'), 'frog formants must be present');
  assert.equal(synth.oscillators[1].connections[0], synth.subOscGain, 'sub oscillator must have its own level control');
  assert.equal(synth.subOscGain.connections[0], synth.envelope, 'sub oscillator must enter the shared voice envelope');
  assert.ok(synth.master.connections.length > 0, 'master output must connect to destination chain');
  assert.equal(synth.analyser.fftSize, 1024, 'audio output must be measurable for signal diagnostics');
  await synth.destroy();
});

test('touching the strip opens one sustained frog voice and release closes its envelope', async () => {
  const synth = new FrogStylophoneAudio({ AudioContextClass: FakeAudioContext });
  await synth.unlock();
  synth.gateOn(440);
  assert.deepEqual(synth.oscillators.map(osc => osc.started), [true, true, true]);
  assert.ok(synth.envelope.gain.events.some(event => event[0] === 'linear'), 'ADSR attack should ramp linearly to the peak');
  synth.gateOff();
  assert.equal(synth.envelope.gain.events.at(-1)[0], 'target', 'release must schedule a real decay');
  await synth.destroy();
});

test('glissando retunes the existing oscillators instead of spawning new voices', async () => {
  const synth = new FrogStylophoneAudio({ AudioContextClass: FakeAudioContext });
  await synth.unlock();
  synth.gateOn(440);
  const count = synth.context.oscillators.length;
  synth.setPitch(660);
  synth.setPitch(880);
  assert.equal(synth.context.oscillators.length, count);
  assert.ok(synth.oscillators[0].frequency.events.some(event => event[0] === 'target'));
  assert.ok(Math.abs(synth.oscillators[0].frequency.value - 880) < 0.01);
  await synth.destroy();
});

test('iOS-style context suspension is resumed on the next touch', async () => {
  const synth = new FrogStylophoneAudio({ AudioContextClass: FakeAudioContext });
  await synth.unlock();
  synth.context.state = 'suspended';
  await synth.unlock();
  assert.equal(synth.context.state, 'running');
  await synth.destroy();
});
test('iOS routes the audible master through a media stream played by an HTML audio element', async () => {
  const documentObject = new FakeDocument();
  const navigatorObject = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15' };
  const synth = new FrogStylophoneAudio({ AudioContextClass: FakeAudioContext, navigatorObject, documentObject });
  await synth.unlock();
  assert.ok(synth.context.mediaStreamDestination, 'iOS must create a MediaStream destination');
  assert.equal(documentObject.body.children.length, 1, 'audio element must be attached to the document');
  assert.equal(documentObject.audio.srcObject, synth.context.mediaStreamDestination.stream);
  assert.ok(documentObject.audio.plays >= 1, 'HTML audio playback must be activated during unlock gesture');
  assert.ok(synth.analyser.connections.includes(synth.context.mediaStreamDestination), 'analyser output must feed the media stream');
  await synth.destroy();
});

test('non-iOS browsers retain the direct AudioContext destination', async () => {
  const synth = new FrogStylophoneAudio({ AudioContextClass: FakeAudioContext, navigatorObject: { userAgent: 'Chrome desktop' }, documentObject: new FakeDocument() });
  await synth.unlock();
  assert.ok(synth.context.mediaStreamDestination, 'all platforms expose a capturable master stream');
  assert.ok(synth.analyser.connections.includes(synth.context.destination));
  assert.ok(synth.analyser.connections.includes(synth.context.mediaStreamDestination));
  await synth.destroy();
});

test('A4 tuning reference changes equal-tempered MIDI frequencies', () => {
  assert.equal(midiToFrequency(69, 432), 432);
  assert.ok(Math.abs(midiToFrequency(60, 432) - 256.8687) < 0.001);
});

test('pitch bend moves the sustained note by the selected semitone range', async () => {
  const synth = new FrogStylophoneAudio({ AudioContextClass: FakeAudioContext });
  await synth.unlock();
  synth.gateOn(440);
  synth.setPitchBendRange(12);
  synth.setPitchBend(12);
  assert.ok(Math.abs(synth.oscillators[0].frequency.value - 880) < 0.01);
  synth.setPitchBend(-12);
  assert.ok(Math.abs(synth.oscillators[0].frequency.value - 220) < 0.01);
  synth.setPitchBend(0);
  assert.ok(Math.abs(synth.oscillators[0].frequency.value - 440) < 0.01);
  await synth.destroy();
});

test('tuning and pitch bend range are clamped to supported instrument limits', async () => {
  const synth = new FrogStylophoneAudio({ AudioContextClass: FakeAudioContext });
  synth.setTuning(432);
  synth.setPitchBendRange(30);
  assert.equal(synth.settings.tuning, 432);
  assert.equal(synth.settings.pitchBendRange, 24);
  synth.setTuning(100);
  synth.setPitchBendRange(0);
  assert.equal(synth.settings.tuning, 400);
  assert.equal(synth.settings.pitchBendRange, 1);
});

test('timbre presets select oscillator and filter models without changing the voice count', async () => {
  const synth = new FrogStylophoneAudio({ AudioContextClass: FakeAudioContext });
  await synth.unlock();
  const count = synth.context.oscillators.length;
  synth.setTimbrePreset('saw-lead');
  assert.equal(synth.oscillators[0].type, 'sawtooth');
  assert.equal(synth.oscillators[1].type, 'triangle');
  assert.equal(synth.settings.timbre, 'saw-lead');
  assert.equal(synth.filters[0].type, 'lowpass');
  synth.setWaveform('sine');
  synth.setSubWaveform('square');
  synth.setFilterType('highpass');
  synth.setFilterCutoff(7200);
  synth.setFilterResonance(6.5);
  synth.setSubLevel(0.4);
  assert.equal(synth.oscillators[0].type, 'sine');
  assert.equal(synth.oscillators[1].type, 'square');
  assert.equal(synth.filters[0].type, 'highpass');
  assert.equal(synth.filters[0].frequency.value, 7200);
  assert.equal(synth.filters[0].Q.value, 6.5);
  assert.equal(synth.subOscGain.gain.value, 0.4);
  assert.equal(synth.context.oscillators.length, count);
  await synth.destroy();
});

test('ADSR parameters shape attack, decay, sustain and release of the held voice', async () => {
  const synth = new FrogStylophoneAudio({ AudioContextClass: FakeAudioContext });
  await synth.unlock();
  synth.setEnvelope({ attack: 0.2, decay: 0.3, sustain: 0.45, release: 0.6 });
  synth.gateOn(440);
  const events = synth.envelope.gain.events;
  assert.ok(events.some(event => event[0] === 'linear' && Math.abs(event[2] - 0.2) < 0.0001));
  assert.ok(events.some(event => event[0] === 'linear' && Math.abs(event[2] - 0.5) < 0.0001));
  synth.gateOff();
  assert.equal(synth.envelope.gain.events.at(-1)[3], 0.6);
  await synth.destroy();
});

test('distortion chorus reverb and delay controls update wet stages and remain bounded', async () => {
  const synth = new FrogStylophoneAudio({ AudioContextClass: FakeAudioContext });
  await synth.unlock();
  synth.setDistortion(0.7);
  synth.setChorus(0.55, 1.4);
  synth.setReverb(0.4, 1.3);
  synth.setDelay(0.65, 0.42, 0.6);
  assert.equal(synth.effects.distortion.wet.gain.value, 0.7);
  assert.equal(synth.effects.distortion.shaper.curve.length, 2048);
  assert.equal(synth.effects.chorus.wet.gain.value, 0.55);
  assert.equal(synth.effects.chorus.lfo.frequency.value, 1.4);
  assert.equal(synth.effects.reverb.wet.gain.value, 0.4);
  assert.equal(synth.effects.reverb.convolver.buffer.numberOfChannels, 2);
  assert.equal(synth.effects.reverb.convolver.buffer.length, 62400);
  assert.equal(synth.effects.delay.wet.gain.value, 0.65);
  assert.equal(synth.effects.delay.node.delayTime.value, 0.42);
  assert.equal(synth.effects.delay.feedback.gain.value, 0.6);
  synth.setDelay(0.5, 4, 1);
  assert.equal(synth.effects.delay.node.delayTime.value, 0.95);
  assert.equal(synth.effects.delay.feedback.gain.value, 0.88);
  await synth.destroy();
});

test('synthesis settings edited before audio unlock are retained when the graph is created', async () => {
  const synth = new FrogStylophoneAudio({ AudioContextClass: FakeAudioContext });
  synth.setTimbrePreset('glass');
  synth.setFilterCutoff(3300);
  synth.setWaveform('triangle');
  await synth.unlock();
  assert.equal(synth.oscillators[0].type, 'triangle');
  assert.equal(synth.filters[0].type, 'bandpass');
  assert.equal(synth.filters[0].frequency.value, 3300);
  assert.equal(synth.voiceDirectGain.gain.value, 1);
  await synth.destroy();
});

test('reverb impulse buffer is rebuilt after closing and reopening the audio context', async () => {
  const synth = new FrogStylophoneAudio({ AudioContextClass: FakeAudioContext });
  await synth.unlock();
  synth.setReverb(0.45, 1.2);
  const firstBuffer = synth.effects.reverb.convolver.buffer;
  assert.ok(firstBuffer);
  await synth.destroy();
  await synth.unlock();
  const secondBuffer = synth.effects.reverb.convolver.buffer;
  assert.ok(secondBuffer);
  assert.equal(secondBuffer.length, 57600);
  assert.notEqual(secondBuffer, firstBuffer);
  await synth.destroy();
});

test('non-frog timbres retain their preset formant balance when croak is edited', async () => {
  const synth = new FrogStylophoneAudio({ AudioContextClass: FakeAudioContext });
  synth.setTimbrePreset('glass');
  await synth.unlock();
  const expected = synth.settings.formantLevelB * (0.5 + synth.settings.croak);
  assert.ok(Math.abs(synth.formantGainB.gain.value - expected) < 0.0001);
  assert.ok(synth.formantGainB.gain.value < 0.1);
  await synth.destroy();
});

test('releasing the keyboard gate does not change an independently held pitch bend', async () => {
  const synth = new FrogStylophoneAudio({ AudioContextClass: FakeAudioContext });
  await synth.unlock();
  synth.gateOn(440);
  synth.setPitchBend(1.5);
  synth.gateOff();
  assert.equal(synth.pitchBendSemitones, 1.5);
  synth.gateOn(440);
  assert.ok(Math.abs(synth.oscillators[0].frequency.value - 479.823) < 0.01);
  await synth.destroy();
});

test('effect mix controls crossfade dry and wet paths', async () => {
  const synth = new FrogStylophoneAudio({ AudioContextClass: FakeAudioContext });
  await synth.unlock();
  synth.setDistortion(0.7);
  synth.setChorus(0.55);
  synth.setReverb(0.4);
  synth.setDelay(0.65);
  assert.ok(Math.abs(synth.effects.distortion.dry.gain.value - 0.3) < 0.0001);
  assert.ok(Math.abs(synth.effects.chorus.dry.gain.value - 0.45) < 0.0001);
  assert.ok(Math.abs(synth.effects.reverb.dry.gain.value - 0.6) < 0.0001);
  assert.ok(Math.abs(synth.effects.delay.dry.gain.value - 0.35) < 0.0001);
  await synth.destroy();
});


test('master output includes a final -1 dBFS safety ceiling after master gain',async()=>{const synth=new FrogStylophoneAudio({AudioContextClass:FakeAudioContext});await synth.unlock();assert.ok(synth.limiter);assert.equal(synth.limiter.oversample,'4x');assert.ok(synth.limiter.curve.length>=65536);const ceiling=10**(-1/20);assert.ok(Math.abs(synth.limiter.curve.at(-1)-ceiling)<0.0001);assert.ok(Math.abs(synth.limiter.curve[0]+ceiling)<0.0001);assert.ok(synth.master.connections.includes(synth.limiter));await synth.destroy();});

test('recording format follows browser MediaRecorder support and gets a matching file extension',()=>{class Recorder{static isTypeSupported(type){return type==='audio/mp4';}}assert.equal(supportedRecordingMime(Recorder),'audio/mp4');assert.ok(recordingFilename('audio/mp4').endsWith('.m4a'));assert.ok(recordingFilename('audio/webm;codecs=opus').endsWith('.webm'));assert.throws(()=>supportedRecordingMime(null),/MediaRecorder/);});


test('master gain has a conservative maximum in addition to the final peak ceiling',async()=>{const synth=new FrogStylophoneAudio({AudioContextClass:FakeAudioContext});await synth.unlock();synth.setVolume(1);assert.equal(synth.settings.volume,0.75);assert.equal(synth.master.gain.value,0.75);synth.setVolume(-1);assert.equal(synth.settings.volume,0);await synth.destroy();});
