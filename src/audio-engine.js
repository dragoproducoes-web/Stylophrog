const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value)));

export function midiToFrequency(note) {
  return 440 * (2 ** ((Number(note) - 69) / 12));
}

export class StylophrogAudio {
  constructor({ AudioContextClass } = {}) {
    this.AudioContextClass = AudioContextClass || globalThis.AudioContext || globalThis.webkitAudioContext;
    this.context = null;
    this.master = null;
    this.filter = null;
    this.delay = null;
    this.delayFeedback = null;
    this.delayWet = null;
    this.delaySend = null;
    this.voice = null;
    this.waveform = 'sawtooth';
    this.settings = { cutoff: 9200, resonance: 0.8, delay: 0.18, delayMix: 0.16, volume: 0.68 };
  }

  async start() {
    if (!this.AudioContextClass) throw new Error('Este navegador não oferece Web Audio API.');
    if (!this.context || this.context.state === 'closed') {
      this.context = new this.AudioContextClass();
      this.master = this.context.createGain();
      this.filter = this.context.createBiquadFilter();
      this.delay = this.context.createDelay(1.5);
      this.delayFeedback = this.context.createGain();
      this.delayWet = this.context.createGain();
      this.delaySend = this.context.createGain();

      this.filter.type = 'lowpass';
      this.filter.frequency.value = this.settings.cutoff;
      this.filter.Q.value = this.settings.resonance;
      this.delay.delayTime.value = this.settings.delay;
      this.delayFeedback.gain.value = 0.24;
      this.delayWet.gain.value = this.settings.delayMix;
      this.delaySend.gain.value = 0.34;
      this.master.gain.value = this.settings.volume;

      this.filter.connect(this.master);
      this.filter.connect(this.delaySend);
      this.delaySend.connect(this.delay);
      this.delay.connect(this.delayWet);
      this.delayWet.connect(this.master);
      this.delay.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delay);
      this.master.connect(this.context.destination);
    }
    if (this.context.state !== 'running') await this.context.resume();
    return this.context.state === 'running';
  }

  async noteOn(frequency, velocity = 0.82) {
    await this.start();
    const hz = clamp(frequency, 30, 12000);
    this.#releaseVoice(0.018);
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    const now = this.context.currentTime;
    oscillator.type = this.waveform;
    oscillator.frequency.setValueAtTime(hz, now);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(clamp(velocity, 0.05, 1), now + 0.012);
    oscillator.connect(envelope);
    envelope.connect(this.filter);
    oscillator.start(now);
    this.voice = { oscillator, envelope, frequency: hz };
    return hz;
  }

  noteOff(release = 0.11) {
    this.#releaseVoice(release);
  }

  #releaseVoice(release = 0.11) {
    if (!this.voice || !this.context) return;
    const voice = this.voice;
    this.voice = null;
    const now = this.context.currentTime;
    const gain = voice.envelope.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(Math.max(gain.value, 0.0001), now);
    gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.015, release));
    try { voice.oscillator.stop(now + Math.max(0.02, release) + 0.015); } catch { /* already stopped */ }
    voice.oscillator.onended = () => {
      try { voice.oscillator.disconnect(); voice.envelope.disconnect(); } catch { /* already disconnected */ }
    };
  }

  setWaveform(type) {
    if (!['sine', 'triangle', 'sawtooth', 'square'].includes(type)) return;
    this.waveform = type;
    if (this.voice) this.voice.oscillator.type = type;
  }

  setCutoff(value) {
    this.settings.cutoff = clamp(value, 120, 16000);
    if (this.filter) this.filter.frequency.setTargetAtTime(this.settings.cutoff, this.context.currentTime, 0.025);
  }

  setResonance(value) {
    this.settings.resonance = clamp(value, 0.1, 18);
    if (this.filter) this.filter.Q.setTargetAtTime(this.settings.resonance, this.context.currentTime, 0.025);
  }

  setDelay(value) {
    this.settings.delay = clamp(value, 0.04, 0.85);
    if (this.delay) this.delay.delayTime.setTargetAtTime(this.settings.delay, this.context.currentTime, 0.04);
  }

  setDelayMix(value) {
    this.settings.delayMix = clamp(value, 0, 0.65);
    if (this.delayWet) this.delayWet.gain.setTargetAtTime(this.settings.delayMix, this.context.currentTime, 0.025);
  }

  setVolume(value) {
    this.settings.volume = clamp(value, 0, 1);
    if (this.master) this.master.gain.setTargetAtTime(this.settings.volume, this.context.currentTime, 0.025);
  }

  async destroy() {
    this.noteOff(0.02);
    if (this.context && this.context.state !== 'closed') await this.context.close();
    this.context = null;
    this.master = this.filter = this.delay = this.delayFeedback = this.delayWet = this.delaySend = null;
  }
}