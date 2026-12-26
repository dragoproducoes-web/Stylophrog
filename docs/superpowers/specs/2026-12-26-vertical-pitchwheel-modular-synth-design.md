# StyloFrog — vertical pitch wheel and expanded synthesis

## Intent
Make two-thumb performance natural on iPhone: right thumb plays the two-octave white/black keyboard; left thumb bends pitch with a round control placed immediately to the keyboard's left. Expand StyloFrog from a single frog voice into a small playable synthesizer with recognizable timbres, editable synthesis, and effects.

## Goals
- Circular pitch-bend pad to the left of the keyboard; vertical travel only, spring return to center on release/cancel.
- Keep simultaneous independent pointer streams so a left-thumb bend can happen while the right thumb sustains and glides notes.
- Keep the existing bend-range control (±1–24 semitones).
- Preserve the frog voice as the default and as a selectable preset.
- Add presets: Frog, Square, Saw Lead, Brass, Glass, Bass.
- Expose waveform selection, sub oscillator waveform/level, filter type/cutoff/resonance, ADSR, and vibrato rate/depth.
- Add distortion, chorus, reverb and delay with independent mix controls and the key parameters that make each effect usable.
- All processing is native Web Audio; no external package, remote assets, or audio samples.
- Preserve the confirmed iOS MediaStream → HTML audio output route and the current two-octave keyboard/tuning behavior.

## Experience / layout sketch
```
[ note + Hz display ] [ A4 tuning ]

[ round pitch wheel ] [ C  D  E  F  G  A  B  C  D  E  F  G  A  B ]
[ left thumb ↑↓    ] [   black accidentals over white keys     ]

[ Grunhido | Tremor | Volume ]

[ ▸ SÍNTESE AVANÇADA & EFEITOS ]
    Timbre / waveform / sub waveform / filter / ADSR / vibrato
    Distortion / Chorus / Reverb / Delay
```

The pitch pad is a circular target about the height of the keyboard controls. The pad's vertical displacement maps to the currently selected pitch-bend range; horizontal movement has no effect. It returns to neutral immediately after pointer release or cancellation.

The advanced panel starts collapsed so it does not compete with the instrument during playing. It expands into grouped, labeled controls. Preset selection sets sensible starting values, after which the sound can be edited manually.

## Audio architecture
- Keep the current main + sub oscillators, frog formant path, voice envelope, vibrato, compressor, master, analyser, and iOS output routing.
- Add a direct voice path alongside the formant path so non-frog timbres are not forced through frog formants.
- Add native post-voice wet/dry stages in this order: distortion, chorus, convolution reverb, feedback delay, compressor, master.
- Generate the reverb impulse response in memory. No downloaded samples.
- Use parameter clamping and update active notes without recreating oscillators.
- ADSR uses the existing single-voice gate/envelope and release path.

## Approaches considered
1. **Keep one frog voice and add only effects:** smallest diff, but does not provide the requested range of synthesized timbres or synthesis parameters.
2. **Preserve the current core and extend it with selectable oscillator/filter configurations plus native modular effect stages:** chosen. It protects the verified iOS path, reuses current voice controls, avoids dependencies, and adds useful sonic variety without replacing the instrument.
3. **Replace the engine with a large modular synth library:** rejected for this phase. It adds dependencies and risks iPhone latency/compatibility and could disrupt the known-good output route.

## Constraints / non-goals
- Monophonic keyboard remains; no MIDI, polyphony, sequencer, presets save/load, or sample import in this task.
- Keep the existing two-octave key range, A4 tuning knob and landscape-first layout.
- Effects default mostly dry/off so the original frog timbre remains recognizable.
- Automated browser tests do not prove physical iPhone multitouch or speaker output; that final device check remains necessary.
