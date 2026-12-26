const clamp = (value, min, max) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : min;
};

const WAVEFORMS = new Set(['sine', 'triangle', 'sawtooth', 'square']);
const FILTERS = new Set(['lowpass', 'highpass', 'bandpass', 'notch', 'peaking']);

const TIMBRES = {
  frog: {
    waveform: 'square', subWaveform: 'triangle', filterType: 'lowpass',
    filterCutoff: 2100, filterResonance: 0.8, subLevel: 0.22,
    directLevel: 0, formantA: 1, formantB: 0.42, croak: 0.62, wobble: 0.18
  },
  square: {
    waveform: 'square', subWaveform: 'sine', filterType: 'lowpass',
    filterCutoff: 5200, filterResonance: 0.7, subLevel: 0.16,
    directLevel: 1, formantA: 0.025, formantB: 0.02, croak: 0.2, wobble: 0.04
  },
  'saw-lead': {
    waveform: 'sawtooth', subWaveform: 'triangle', filterType: 'lowpass',
    filterCutoff: 4200, filterResonance: 1.2, subLevel: 0.18,
    directLevel: 1, formantA: 0.035, formantB: 0.025, croak: 0.3, wobble: 0.12
  },
  brass: {
    waveform: 'sawtooth', subWaveform: 'square', filterType: 'lowpass',
    filterCutoff: 3100, filterResonance: 2.4, subLevel: 0.24,
    directLevel: 0.82, formantA: 0.16, formantB: 0.1, croak: 0.48, wobble: 0.08
  },
  glass: {
    waveform: 'sine', subWaveform: 'triangle', filterType: 'bandpass',
    filterCutoff: 2450, filterResonance: 2.8, subLevel: 0.06,
    directLevel: 1, formantA: 0.025, formantB: 0.075, croak: 0.22, wobble: 0.02
  },
  bass: {
    waveform: 'square', subWaveform: 'sine', filterType: 'lowpass',
    filterCutoff: 720, filterResonance: 1.1, subLevel: 0.46,
    directLevel: 1, formantA: 0.015, formantB: 0.01, croak: 0.2, wobble: 0.025
  }
};

export function midiToFrequency(note, referenceHz = 440) {
  const reference = clamp(referenceHz, 400, 480);
  return reference * (2 ** ((Number(note) - 69) / 12));
}

function makeDistortionCurve(amount) {
  const samples = 2048;
  const curve = new Float32Array(samples);
  const drive = 1 + amount * 80;
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = ((3 + drive) * x * 20 * (Math.PI / 180)) /
      (Math.PI + drive * Math.abs(x));
  }
  return curve;
}

/** A touch-gated, monophonic frog-voiced stylophone and compact Web Audio synth. */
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
    this.limiter = null;
    this.envelope = null;
    this.oscillators = [];
    this.effectOscillators = [];
    this.filters = [];
    this.formantA = null;
    this.formantB = null;
    this.formantGainA = null;
    this.formantGainB = null;
    this.voiceDirectGain = null;
    this.subOscGain = null;
    this.vibratoDepth = null;
    this.effects = null;
    this.currentFrequency = 440;
    this.pitchBendSemitones = 0;
    this.isGated = false;
    this._filterCutoffManual = false;
    this._reverbBufferDecay = null;
    this.settings = {
      volume: 0.72, croak: 0.62, wobble: 0.18, tuning: 440, pitchBendRange: 2,
      timbre: 'frog', waveform: 'square', subWaveform: 'triangle',
      filterType: 'lowpass', filterCutoff: 2328, filterResonance: 0.8, subLevel: 0.22,
      directLevel: 0, formantLevelA: 1, formantLevelB: 0.42,
      envelope: { attack: 0.018, decay: 0.115, sustain: 0.82, release: 0.045 },
      vibratoRate: 5.4, vibratoDepth: 5.32,
      distortion: 0, chorus: 0, chorusRate: 0.25,
      reverb: 0, reverbDecay: 1.8,
      delay: 0, delayTime: 0.28, delayFeedback: 0.28
    };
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
    this._reverbBufferDecay = null;
    if (typeof context.createMediaStreamDestination === 'function') this.mediaStreamDestination = context.createMediaStreamDestination();
    if (this.#isAppleMobileAudioHost() && this.mediaStreamDestination && this.documentObject?.createElement) {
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
    const voiceDirectGain = context.createGain();
    const formantGainA = context.createGain();
    const formantGainB = context.createGain();
    const subOscGain = context.createGain();
    const vibratoGain = context.createGain();
    const voiceMix = context.createGain();

    main.type = this.settings.waveform;
    sub.type = this.settings.subWaveform;
    vibrato.type = 'sine';
    main.frequency.value = this.currentFrequency;
    sub.frequency.value = this.currentFrequency / 2;
    vibrato.frequency.value = this.settings.vibratoRate;
    envelope.gain.value = 0.0001;
    lowpass.type = this.settings.filterType;
    lowpass.frequency.value = this.settings.filterCutoff;
    lowpass.Q.value = this.settings.filterResonance;
    formantA.type = 'bandpass';
    formantA.frequency.value = 520;
    formantA.Q.value = 2.2;
    formantB.type = 'bandpass';
    formantB.frequency.value = 1180;
    formantB.Q.value = 3.4;
    voiceDirectGain.gain.value = this.settings.directLevel;
    formantGainA.gain.value = this.settings.formantLevelA;
    formantGainB.gain.value = this.settings.formantLevelB;
    subOscGain.gain.value = this.settings.subLevel;

    main.connect(envelope);
    sub.connect(subOscGain);
    subOscGain.connect(envelope);
    envelope.connect(lowpass);
    // Direct path lets non-frog timbres bypass the frog's formant emphasis.
    lowpass.connect(voiceDirectGain);
    voiceDirectGain.connect(voiceMix);
    lowpass.connect(formantA);
    lowpass.connect(formantB);
    formantA.connect(formantGainA);
    formantB.connect(formantGainB);
    formantGainA.connect(voiceMix);
    formantGainB.connect(voiceMix);

    vibrato.connect(vibratoGain);
    vibratoGain.connect(main.detune);
    vibratoGain.connect(sub.detune);

    const distortion = this.#createDistortionStage(context, voiceMix);
    const chorus = this.#createChorusStage(context, distortion.output);
    const reverb = this.#createReverbStage(context, chorus.output);
    const delay = this.#createDelayStage(context, reverb.output);
    const compressor = context.createDynamicsCompressor();
    const master = context.createGain();
    const limiter = context.createWaveShaper();
    const limiterCurve = new Float32Array(65536);
    const ceiling = 10 ** (-1 / 20);
    for (let index = 0; index < limiterCurve.length; index += 1) { const input = (index / (limiterCurve.length - 1)) * 2 - 1; limiterCurve[index] = Math.max(-ceiling, Math.min(ceiling, input)); }
    limiter.curve = limiterCurve; limiter.oversample = '4x';
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;

    delay.output.connect(compressor);
    if (compressor.threshold) compressor.threshold.value = -6;
    if (compressor.knee) compressor.knee.value = 0;
    if (compressor.ratio) compressor.ratio.value = 12;
    if (compressor.attack) compressor.attack.value = 0.003;
    if (compressor.release) compressor.release.value = 0.12;
    compressor.connect(master); master.connect(limiter); limiter.connect(analyser);
    if (this.mediaStreamDestination) analyser.connect(this.mediaStreamDestination);
    if (!this.#isAppleMobileAudioHost() || !this.mediaStreamDestination) analyser.connect(context.destination);
    master.gain.value = this.settings.volume;

    main.start();
    sub.start();
    vibrato.start();
    chorus.lfo.start();

    this.oscillators = [main, sub, vibrato];
    this.effectOscillators = [chorus.lfo];
    this.envelope = envelope;
    this.master = master;
    this.analyser = analyser;
    this.limiter = limiter;
    this.filters = [lowpass, formantA, formantB];
    this.formantA = formantA;
    this.formantB = formantB;
    this.formantGainA = formantGainA;
    this.formantGainB = formantGainB;
    this.voiceDirectGain = voiceDirectGain;
    this.subOscGain = subOscGain;
    this.vibratoDepth = vibratoGain;
    this.effects = { distortion, chorus, reverb, delay, compressor };

    this.setCroak(this.settings.croak);
    this.setWobble(this.settings.wobble);
    this.setEnvelope(this.settings.envelope);
    this.setVibratoRate(this.settings.vibratoRate);
    this.setDistortion(this.settings.distortion);
    this.setChorus(this.settings.chorus, this.settings.chorusRate);
    this.setReverb(this.settings.reverb, this.settings.reverbDecay);
    this.setDelay(this.settings.delay, this.settings.delayTime, this.settings.delayFeedback);
  }

  #createDistortionStage(context, input) {
    const dry = context.createGain();
    const shaper = context.createWaveShaper();
    const wet = context.createGain();
    const output = context.createGain();
    dry.gain.value = 1;
    wet.gain.value = 0;
    shaper.oversample = '4x';
    input.connect(dry);
    dry.connect(output);
    input.connect(shaper);
    shaper.connect(wet);
    wet.connect(output);
    return { input, dry, shaper, wet, output };
  }

  #createChorusStage(context, input) {
    const dry = context.createGain();
    const node = context.createDelay(0.05);
    const wet = context.createGain();
    const output = context.createGain();
    const lfo = context.createOscillator();
    const depth = context.createGain();
    node.delayTime.value = 0.022;
    lfo.type = 'sine';
    lfo.frequency.value = this.settings.chorusRate;
    depth.gain.value = 0;
    lfo.connect(depth);
    depth.connect(node.delayTime);
    input.connect(dry);
    dry.connect(output);
    input.connect(node);
    node.connect(wet);
    wet.connect(output);
    return { input, dry, node, wet, output, lfo, depth };
  }

  #createReverbStage(context, input) {
    const dry = context.createGain();
    const convolver = context.createConvolver();
    const wet = context.createGain();
    const output = context.createGain();
    convolver.normalize = true;
    input.connect(dry);
    dry.connect(output);
    input.connect(convolver);
    convolver.connect(wet);
    wet.connect(output);
    return { input, dry, convolver, wet, output };
  }

  #createDelayStage(context, input) {
    const dry = context.createGain();
    const node = context.createDelay(1.5);
    const feedback = context.createGain();
    const wet = context.createGain();
    const output = context.createGain();
    node.delayTime.value = this.settings.delayTime;
    feedback.gain.value = this.settings.delayFeedback;
    node.connect(feedback);
    feedback.connect(node);
    input.connect(dry);
    dry.connect(output);
    input.connect(node);
    node.connect(wet);
    wet.connect(output);
    return { input, dry, node, feedback, wet, output };
  }

  #makeReverbBuffer(decaySeconds) {
    const context = this.context;
    const length = Math.max(256, Math.round(context.sampleRate * decaySeconds));
    const impulse = context.createBuffer(2, length, context.sampleRate);
    for (let channel = 0; channel < 2; channel += 1) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i += 1) {
        const fade = 1 - i / length;
        data[i] = (Math.random() * 2 - 1) * fade * fade;
      }
    }
    return impulse;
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
    const { attack, decay, sustain } = this.settings.envelope;
    const peak = 0.82;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(0.0001, now);
    gain.linearRampToValueAtTime(peak, now + attack);
    gain.linearRampToValueAtTime(Math.max(0.0001, peak * sustain), now + attack + decay);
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
    const now = this.context.currentTime;
    const gain = this.envelope.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0.0001, now, this.settings.envelope.release);
    this.isGated = false;
  }

  setVolume(value) {
    this.settings.volume = clamp(value, 0, 0.75);
    if (this.master && this.context) this.master.gain.setTargetAtTime(this.settings.volume, this.context.currentTime, 0.015);
  }

  setCroak(value) {
    this.settings.croak = clamp(value, 0, 1);
    const amount = this.settings.croak;
    const frogCutoff = this.settings.timbre === 'frog' && !this._filterCutoffManual
      ? 1150 + amount * 1900 : null;
    if (frogCutoff !== null) this.settings.filterCutoff = frogCutoff;
    if (!this.context) return;
    const now = this.context.currentTime;
    this.formantA.frequency.setTargetAtTime(360 + amount * 360, now, 0.025);
    this.formantB.frequency.setTargetAtTime(820 + amount * 760, now, 0.025);
    const formantBLevel = this.settings.timbre === 'frog'
      ? 0.16 + amount * 0.48
      : this.settings.formantLevelB * (0.5 + amount);
    this.formantGainB.gain.setTargetAtTime(formantBLevel, now, 0.025);
    if (frogCutoff !== null) this.filters[0].frequency.setTargetAtTime(frogCutoff, now, 0.025);
  }

  setWobble(value) {
    this.settings.wobble = clamp(value, 0, 1);
    this.setVibratoDepth(1 + this.settings.wobble * 24);
  }

  setTimbrePreset(name) {
    const presetName = Object.hasOwn(TIMBRES, name) ? name : 'frog';
    const preset = TIMBRES[presetName];
    this.settings.timbre = presetName;
    this.settings.waveform = preset.waveform;
    this.settings.subWaveform = preset.subWaveform;
    this.settings.filterType = preset.filterType;
    this.settings.filterCutoff = preset.filterCutoff;
    this.settings.filterResonance = preset.filterResonance;
    this.settings.subLevel = preset.subLevel;
    this.settings.directLevel = preset.directLevel;
    this.settings.formantLevelA = preset.formantA;
    this.settings.formantLevelB = preset.formantB;
    this.settings.croak = preset.croak;
    this.settings.wobble = preset.wobble;
    this._filterCutoffManual = false;
    if (this.context) {
      this.oscillators[0].type = preset.waveform;
      this.oscillators[1].type = preset.subWaveform;
      this.filters[0].type = preset.filterType;
      this.filters[0].frequency.setTargetAtTime(preset.filterCutoff, this.context.currentTime, 0.025);
      this.filters[0].Q.setTargetAtTime(preset.filterResonance, this.context.currentTime, 0.025);
      this.voiceDirectGain.gain.setTargetAtTime(preset.directLevel, this.context.currentTime, 0.025);
      this.formantGainA.gain.setTargetAtTime(preset.formantA, this.context.currentTime, 0.025);
      this.formantGainB.gain.setTargetAtTime(preset.formantB, this.context.currentTime, 0.025);
      this.subOscGain.gain.setTargetAtTime(preset.subLevel, this.context.currentTime, 0.025);
    }
    this.setCroak(preset.croak);
    this.setWobble(preset.wobble);
    return { ...preset, name: presetName };
  }

  setWaveform(type) {
    const waveform = WAVEFORMS.has(type) ? type : 'sawtooth';
    this.settings.waveform = waveform;
    if (this.oscillators[0]) this.oscillators[0].type = waveform;
    return waveform;
  }

  setSubWaveform(type) {
    const waveform = WAVEFORMS.has(type) ? type : 'triangle';
    this.settings.subWaveform = waveform;
    if (this.oscillators[1]) this.oscillators[1].type = waveform;
    return waveform;
  }

  setFilterType(type) {
    const filterType = FILTERS.has(type) ? type : 'lowpass';
    this.settings.filterType = filterType;
    if (this.filters[0]) this.filters[0].type = filterType;
    return filterType;
  }

  setFilterCutoff(value) {
    this.settings.filterCutoff = clamp(value, 80, 12000);
    this._filterCutoffManual = true;
    if (this.filters[0] && this.context) this.filters[0].frequency.setTargetAtTime(this.settings.filterCutoff, this.context.currentTime, 0.02);
    return this.settings.filterCutoff;
  }

  setFilterResonance(value) {
    this.settings.filterResonance = clamp(value, 0.1, 18);
    if (this.filters[0] && this.context) this.filters[0].Q.setTargetAtTime(this.settings.filterResonance, this.context.currentTime, 0.02);
    return this.settings.filterResonance;
  }

  setSubLevel(value) {
    this.settings.subLevel = clamp(value, 0, 1);
    if (this.subOscGain && this.context) this.subOscGain.gain.setTargetAtTime(this.settings.subLevel, this.context.currentTime, 0.02);
    return this.settings.subLevel;
  }

  setEnvelope(parameters = {}) {
    const old = this.settings.envelope;
    this.settings.envelope = {
      attack: clamp(parameters.attack ?? old.attack, 0.001, 2),
      decay: clamp(parameters.decay ?? old.decay, 0.001, 3),
      sustain: clamp(parameters.sustain ?? old.sustain, 0, 1),
      release: clamp(parameters.release ?? old.release, 0.01, 5)
    };
    return { ...this.settings.envelope };
  }

  setVibratoRate(value) {
    this.settings.vibratoRate = clamp(value, 0.1, 12);
    if (this.oscillators[2] && this.context) this.oscillators[2].frequency.setTargetAtTime(this.settings.vibratoRate, this.context.currentTime, 0.025);
    return this.settings.vibratoRate;
  }

  setVibratoDepth(value) {
    this.settings.vibratoDepth = clamp(value, 0, 30);
    this.settings.wobble = clamp((this.settings.vibratoDepth - 1) / 24, 0, 1);
    if (this.vibratoDepth && this.context) this.vibratoDepth.gain.setTargetAtTime(this.settings.vibratoDepth, this.context.currentTime, 0.025);
    return this.settings.vibratoDepth;
  }

  setDistortion(value) {
    this.settings.distortion = clamp(value, 0, 1);
    if (this.effects && this.context) {
      this.effects.distortion.shaper.curve = this.settings.distortion > 0 ? makeDistortionCurve(this.settings.distortion) : null;
      this.effects.distortion.dry.gain.setTargetAtTime(1 - this.settings.distortion, this.context.currentTime, 0.02);
      this.effects.distortion.wet.gain.setTargetAtTime(this.settings.distortion, this.context.currentTime, 0.02);
    }
    return this.settings.distortion;
  }

  setChorus(value, rate = this.settings.chorusRate) {
    this.settings.chorus = clamp(value, 0, 1);
    this.settings.chorusRate = clamp(rate, 0.05, 5);
    if (this.effects && this.context) {
      const chorus = this.effects.chorus;
      chorus.dry.gain.setTargetAtTime(1 - this.settings.chorus, this.context.currentTime, 0.02);
      chorus.wet.gain.setTargetAtTime(this.settings.chorus, this.context.currentTime, 0.02);
      chorus.lfo.frequency.setTargetAtTime(this.settings.chorusRate, this.context.currentTime, 0.02);
      chorus.depth.gain.setTargetAtTime(this.settings.chorus * 0.004, this.context.currentTime, 0.02);
    }
    return this.settings.chorus;
  }

  setReverb(value, decay = this.settings.reverbDecay) {
    this.settings.reverb = clamp(value, 0, 1);
    this.settings.reverbDecay = clamp(decay, 0.3, 6);
    if (this.effects && this.context) {
      const reverb = this.effects.reverb;
      if (this._reverbBufferDecay !== this.settings.reverbDecay) {
        reverb.convolver.buffer = this.#makeReverbBuffer(this.settings.reverbDecay);
        this._reverbBufferDecay = this.settings.reverbDecay;
      }
      reverb.dry.gain.setTargetAtTime(1 - this.settings.reverb, this.context.currentTime, 0.03);
      reverb.wet.gain.setTargetAtTime(this.settings.reverb, this.context.currentTime, 0.03);
    }
    return this.settings.reverb;
  }

  setDelay(value, time = this.settings.delayTime, feedback = this.settings.delayFeedback) {
    this.settings.delay = clamp(value, 0, 1);
    this.settings.delayTime = clamp(time, 0.04, 0.95);
    this.settings.delayFeedback = clamp(feedback, 0, 0.88);
    if (this.effects && this.context) {
      const delay = this.effects.delay;
      delay.dry.gain.setTargetAtTime(1 - this.settings.delay, this.context.currentTime, 0.02);
      delay.wet.gain.setTargetAtTime(this.settings.delay, this.context.currentTime, 0.02);
      delay.node.delayTime.setTargetAtTime(this.settings.delayTime, this.context.currentTime, 0.02);
      delay.feedback.gain.setTargetAtTime(this.settings.delayFeedback, this.context.currentTime, 0.02);
    }
    return this.settings.delay;
  }

  async destroy() {
    if (!this.context) return;
    this.gateOff();
    const context = this.context;
    [...this.oscillators, ...this.effectOscillators].forEach(oscillator => {
      try { oscillator.stop(); } catch { /* already stopped */ }
      try { oscillator.disconnect(); } catch { /* already disconnected */ }
    });
    this.oscillators = [];
    this.effectOscillators = [];
    this.context = null;
    this.limiter = null;
    if (this.mediaOutputElement) {
      this.mediaOutputElement.pause?.();
      this.mediaOutputElement.srcObject = null;
      this.mediaOutputElement.remove?.();
      this.mediaOutputElement = null;
    }
    this.mediaStreamDestination = null;
    this.effects = null;
    await context.close();
  }
}
