import test from 'node:test';
import assert from 'node:assert/strict';
import { StylophrogAudio, midiToFrequency } from '../src/audio-engine.js';

class FakeParam {
  constructor(value = 0) { this.value = value; this.events = []; }
  setValueAtTime(v) { this.value = v; this.events.push(['set', v]); }
  linearRampToValueAtTime(v) { this.value = v; this.events.push(['ramp', v]); }
  exponentialRampToValueAtTime(v) { this.value = v; this.events.push(['exp', v]); }
  cancelScheduledValues() { this.events.push(['cancel']); }
  setTargetAtTime(v) { this.value = v; this.events.push(['target', v]); }
}
class FakeNode {
  constructor() { this.connections = []; }
  connect(node) { this.connections.push(node); return node; }
  disconnect() { this.disconnected = true; }
}
class FakeOscillator extends FakeNode {
  constructor() { super(); this.frequency = new FakeParam(440); this.detune = new FakeParam(); this.type = 'sine'; }
  start() { this.started = true; }
  stop() { this.stopped = true; }
}
class FakeGain extends FakeNode { constructor() { super(); this.gain = new FakeParam(1); } }
class FakeFilter extends FakeNode { constructor() { super(); this.frequency = new FakeParam(12000); this.Q = new FakeParam(0.7); this.type = 'lowpass'; } }
class FakeDelay extends FakeNode { constructor() { super(); this.delayTime = new FakeParam(0.2); } }
class FakeAudioContext {
  static instances = [];
  constructor() {
    this.state = 'suspended'; this.currentTime = 0; this.destination = new FakeNode();
    this.oscillators = []; this.gains = [];
    FakeAudioContext.instances.push(this);
  }
  createGain() { const n = new FakeGain(); this.gains.push(n); return n; }
  createBiquadFilter() { return new FakeFilter(); }
  createDelay() { return new FakeDelay(); }
  createOscillator() { const n = new FakeOscillator(); this.oscillators.push(n); return n; }
  async resume() { this.state = 'running'; }
  async close() { this.state = 'closed'; }
}

test('MIDI pitch maps to equal-tempered frequency', () => {
  assert.equal(midiToFrequency(69), 440);
  assert.ok(Math.abs(midiToFrequency(60) - 261.625565) < 0.001);
});

test('start creates audio graph and resumes suspended context', async () => {
  const synth = new StylophrogAudio({ AudioContextClass: FakeAudioContext });
  await synth.start();
  assert.equal(synth.context.state, 'running');
  assert.ok(synth.context.destination);
  await synth.destroy();
});

test('noteOn is monophonic and noteOff releases the current voice', async () => {
  const synth = new StylophrogAudio({ AudioContextClass: FakeAudioContext });
  await synth.start();
  await synth.noteOn(440);
  const first = synth.voice;
  await synth.noteOn(660);
  assert.equal(first.oscillator.stopped, true);
  assert.equal(synth.voice.frequency, 660);
  synth.noteOff();
  assert.equal(synth.voice, null);
  await synth.destroy();
});

test('live controls update filter, delay, waveform and master gain', async () => {
  const synth = new StylophrogAudio({ AudioContextClass: FakeAudioContext });
  await synth.start();
  synth.setWaveform('square');
  synth.setCutoff(1800);
  synth.setResonance(7);
  synth.setDelay(0.42);
  synth.setVolume(0.3);
  assert.equal(synth.filter.frequency.value, 1800);
  assert.equal(synth.filter.Q.value, 7);
  assert.equal(synth.delay.delayTime.value, 0.42);
  assert.equal(synth.master.gain.value, 0.3);
  await synth.noteOn(440);
  assert.equal(synth.voice.oscillator.type, 'square');
  await synth.destroy();
});

test('noteOn resumes context again if iOS suspended it after startup', async () => {
  const synth = new StylophrogAudio({ AudioContextClass: FakeAudioContext });
  await synth.start();
  synth.context.state = 'suspended';
  await synth.noteOn(440);
  assert.equal(synth.context.state, 'running');
  await synth.destroy();
});