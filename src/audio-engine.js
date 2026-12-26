const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value)));

export function midiToFrequency(note, referenceHz = 440) {
  const reference = clamp(referenceHz, 400, 480);
  return reference * (2 ** ((Number(note) - 69) / 12));
}

/** A continuous, touch-gated frog-voiced stylophone engine. */
export class FrogStylophoneAudio {
  constructor({ AudioContextClass, navigatorObject = globalThis.navigator, documentObject = globalThis.document } = {}) {
    this.AudioContextClass = AudioContextClass || globalThis.AudioContext || globalThis.webkitAudioContext;
    this.navigatorObject = navigatorObject;
    this.documentObject = documentObject;
    this.mediaStreamDestination = null;
    this.mediaOutputElement = null;
    this.context = null;
    this.master = null;
    this.analyser = null;
    this.envelope = null;
    this.oscillators = [];
    this.filters = [];
    this.formantA = null;
    this.formantB = null;
    this.formantGainA = null;
    this.formantGainB = null;
    this.subOscGain = null;
    this.vibratoDepth = null;
    this.currentFrequency = 440;
    this.pitchBendSemitones = 0;
    this.isGated = false;
    this.settings = { volume: 0.72, croak: 0.62, wobble: 0.18, tuning: 440, pitchBendRange: 2 };
  }

  async unlock() {
    if (!this.AudioContextClass) throw new Error('Este navegador não oferece Web Audio API.');
    if (!this.context || this.context.state === 'closed') this.#createGraph();
    // iOS Safari may render a live Web Audio graph without audible output at
    // AudioContext.destination. Start the media element synchronously on the
    // user's gesture, before awaiting resume().
    this.activateOutputFromGesture();
    if (this.context.state !== 'running') await this.context.resume();
    return this.context.state === 'running';
  }

  #createGraph() {
    const context = new this.AudioContextClass();
    this.context = context;
    if (this.#isAppleMobileAudioHost() && typeof context.createMediaStreamDestination === 'function' && this.documentObject?.createElement) {
      this.mediaStreamDestination = context.createMediaStreamDestination();
      const output = this.documentObject.createElement('audio');
      output.autoplay = true;
      output.playsInline = true;
      output.setAttribute('aria-hidden', 'true');
      output.style.position = 'fixed';
      output.style.width = '1px';
      output.style.height = '1px';
      output.style.opacity = '0';
      output.style.pointerEvents = 'none';
      output.srcObject = this.mediaStreamDestination.stream;
      this.documentObject.body?.append(output);
      this.mediaOutputElement = output;
      this.activateOutputFromGesture();
    }

    const main = context.createOscillator();
    const sub = context.createOscillator();
    const vibrato = context.createOscillator();
    const envelope = context.createGain();
    const lowpass = context.createBiquadFilter();
    const formantA = context.createBiquadFilter();
    const formantB = context.createBiquadFilter();
    const formantGainA = context.createGain();
    const formantGainB = context.createGain();
    const subOscGain = context.createGain();
    const vibratoGain = context.createGain();
    const mix = context.createGain();
    const compressor = context.createDynamicsCompressor();
    const master = context.createGain();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;

    main.type = 'square';
    sub.type = 'triangle';
    vibrato.type = 'sine';
    main.frequency.value = this.currentFrequency;
    sub.frequency.value = this.currentFrequency / 2;
    vibrato.frequency.value = 5.4;
    envelope.gain.value = 0.0001;
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 2100;
    lowpass.Q.value = 0.8;
    formantA.type = 'bandpass';
    formantA.frequency.value = 520;
    formantA.Q.value = 2.2;
    formantB.type = 'bandpass';
    formantB.frequency.value = 1180;
    formantB.Q.value = 3.4;
    formantGainA.gain.value = 1;
    formantGainB.gain.value = 0.42;
    subOscGain.gain.value = 0.22;
    vibratoGain.gain.value = 7;
    master.gain.value = this.settings.volume;

    main.connect(envelope);
    sub.connect(subOscGain);
    subOscGain.connect(envelope);
    envelope.connect(lowpass);
    lowpass.connect(formantA);
    lowpass.connect(formantB);
    formantA.connect(formantGainA);
    formantB.connect(formantGainB);
    formantGainA.connect(mix);
    formantGainB.connect(mix);
    mix.connect(compressor);
    compressor.connect(master);
    master.connect(analyser);
    analyser.connect(this.mediaStreamDestination || context.destination);

    vibrato.connect(vibratoGain);
    vibratoGain.connect(main.detune);
    vibratoGain.connect(sub.detune);

    main.start();
    sub.start();
    vibrato.start();

    this.oscillators = [main, sub, vibrato];
    this.envelope = envelope;
    this.master = master;
    this.analyser = analyser;
    this.filters = [lowpass, formantA, formantB];
    this.formantA = formantA;
    this.formantB = formantB;
    this.formantGainA = formantGainA;
    this.formantGainB = formantGainB;
    this.subOscGain = subOscGain;
    this.vibratoDepth = vibratoGain;
    this.setCroak(this.settings.croak);
    this.setWobble(this.settings.wobble);
  }

  #isAppleMobileAudioHost() {
    const nav = this.navigatorObject;
    return /iPhone|iPad|iPod/i.test(nav?.userAgent || '') ||
      (nav?.platform === 'MacIntel' && (nav?.maxTouchPoints || 0) > 1);
  }

  activateOutputFromGesture() {
    if (!this.mediaOutputElement) return Promise.resolve();
    try {
      const playback = this.mediaOutputElement.play();
      playback?.catch?.(error => console.warn('StyloFrog iOS media output activation was rejected:', error));
      return playback || Promise.resolve();
    } catch (error) {
      console.warn('StyloFrog iOS media output activation failed:', error);
      return Promise.reject(error);
    }
  }

  gateOn(frequency) {
    if (!this.context) throw new Error('Ative o áudio antes de tocar.');
    this.setPitch(frequency, true);
    const now = this.context.currentTime;
    const gain = this.envelope.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(0.0001, now);
    gain.exponentialRampToValueAtTime(0.82, now + 0.018);
    this.isGated = true;
  }

  setPitch(frequency, croakAttack = false) {
    if (!this.context || this.context.state === 'closed') return;
    const hz = clamp(frequency, 55, 1760);
    this.currentFrequency = hz;
    const bentHz = this.#getBentFrequency();
    const now = this.context.currentTime;
    const [main, sub] = this.oscillators;
    if (croakAttack) {
      main.frequency.cancelScheduledValues(now);
      main.frequency.setValueAtTime(bentHz * 1.14, now);
      main.frequency.exponentialRampToValueAtTime(bentHz, now + 0.115);
      sub.frequency.cancelScheduledValues(now);
      sub.frequency.setValueAtTime(bentHz * 0.57, now);
      sub.frequency.exponentialRampToValueAtTime(bentHz * 0.5, now + 0.115);
    } else {
      main.frequency.setTargetAtTime(bentHz, now, 0.018);
      sub.frequency.setTargetAtTime(bentHz / 2, now, 0.018);
    }
  }

  #getBentFrequency() {
    return this.currentFrequency * (2 ** (this.pitchBendSemitones / 12));
  }

  setTuning(referenceHz) {
    this.settings.tuning = clamp(referenceHz, 400, 480);
    return this.settings.tuning;
  }

  setPitchBendRange(semitones) {
    this.settings.pitchBendRange = clamp(Math.round(semitones), 1, 24);
    this.pitchBendSemitones = clamp(this.pitchBendSemitones, -this.settings.pitchBendRange, this.settings.pitchBendRange);
    if (this.context && this.isGated) this.setPitch(this.currentFrequency);
    return this.settings.pitchBendRange;
  }

  setPitchBend(semitones) {
    this.pitchBendSemitones = clamp(semitones, -this.settings.pitchBendRange, this.settings.pitchBendRange);
    if (this.context && this.isGated) this.setPitch(this.currentFrequency);
    return this.pitchBendSemitones;
  }

  gateOff() {
    if (!this.context || !this.envelope || !this.isGated) return;
    this.pitchBendSemitones = 0;
    const now = this.context.currentTime;
    const gain = this.envelope.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0.0001, now, 0.045);
    this.isGated = false;
  }

  setVolume(value) {
    this.settings.volume = clamp(value, 0, 1);
    if (this.master && this.context) this.master.gain.setTargetAtTime(this.settings.volume, this.context.currentTime, 0.015);
  }

  setCroak(value) {
    this.settings.croak = clamp(value, 0, 1);
    if (!this.context) return;
    const amount = this.settings.croak;
    const now = this.context.currentTime;
    this.formantA.frequency.setTargetAtTime(360 + amount * 360, now, 0.025);
    this.formantB.frequency.setTargetAtTime(820 + amount * 760, now, 0.025);
    this.formantGainB.gain.setTargetAtTime(0.16 + amount * 0.48, now, 0.025);
    this.filters[0].frequency.setTargetAtTime(1150 + amount * 1900, now, 0.025);
  }

  setWobble(value) {
    this.settings.wobble = clamp(value, 0, 1);
    if (this.vibratoDepth && this.context) {
      this.vibratoDepth.gain.setTargetAtTime(1 + this.settings.wobble * 24, this.context.currentTime, 0.025);
    }
  }

  async destroy() {
    if (!this.context) return;
    this.gateOff();
    const context = this.context;
    this.oscillators.forEach(oscillator => {
      try { oscillator.stop(); } catch { /* already stopped */ }
      try { oscillator.disconnect(); } catch { /* already disconnected */ }
    });
    this.oscillators = [];
    this.context = null;
    if (this.mediaOutputElement) {
      this.mediaOutputElement.pause?.();
      this.mediaOutputElement.srcObject = null;
      this.mediaOutputElement.remove?.();
      this.mediaOutputElement = null;
    }
    this.mediaStreamDestination = null;
    await context.close();
  }
}