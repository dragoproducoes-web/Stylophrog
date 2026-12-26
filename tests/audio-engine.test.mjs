import test from 'node:test';
import assert from 'node:assert/strict';
import { FrogStylophoneAudio, midiToFrequency } from '../src/audio-engine.js';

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
    this.state = 'suspended'; this.currentTime = 0; this.destination = new Node();
    this.oscillators = []; this.filters = []; this.gains = [];
  }
  createMediaStreamDestination() { const n = new Node(); n.stream = { id: 'fake-stream' }; this.mediaStreamDestination = n; return n; }
  createOscillator() { const n = new Oscillator(); this.oscillators.push(n); return n; }
  createGain() { const n = new Gain(); this.gains.push(n); return n; }
  createBiquadFilter() { const n = new Filter(); this.filters.push(n); return n; }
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
  assert.ok(synth.envelope.gain.events.some(event => event[0] === 'exp'), 'attack envelope should ramp');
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
  assert.equal(synth.context.mediaStreamDestination, undefined);
  assert.ok(synth.analyser.connections.includes(synth.context.destination));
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
