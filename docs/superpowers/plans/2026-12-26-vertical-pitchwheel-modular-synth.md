# Vertical pitch wheel and expanded StyloFrog synthesis — Implementation Plan

**Goal:** Add left-thumb circular vertical pitch bending and a useful, editable multi-timbre synthesis/effects section without changing iOS audio routing.

**Architecture:** Extend the current single-voice AudioContext graph with selectable oscillator/filter configurations, ADSR and native post-voice wet/dry effects. Move bend interaction into a separate circular pointer target left of the keyboard. Retain the existing MediaStream output node.

**Tech:** JavaScript ES modules, Web Audio API, HTML/CSS, Node test runner and Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-vertical-pitchwheel-modular-synth-design.md`

## Global constraints
- Do not modify the iOS MediaStream/HTML audio output route.
- No new runtime dependencies, remote assets, or audio samples.
- Preserve the default frog voice and existing two-octave keyboard / A4 tuning.
- Pad is circular, vertical-only, left of keyboard; pointer up/cancel returns to zero.
- Independent pointer IDs must permit simultaneous pitch wheel + keyboard interaction.
- Effects default dry/off; all parameter setters clamp valid values.

## Review focus
- The pitch pad remains to the left of the first key at phone-landscape widths.
- A horizontal gesture does not change pitch.
- Releasing either pointer does not release the other pointer's note.
- Releasing/cancelling the bend pointer returns to exactly zero semitones.
- ADSR values and effects remain bounded; delay feedback cannot reach unstable unity gain.
- Reverb impulse is generated locally and does not use samples/network.
- Non-frog presets bypass the frog formants through the direct voice path.
- Existing iOS audio route is unchanged.

### Task 1 — Specify behavior with tests
Files: `tests/audio-engine.test.mjs`, `tests/browser-audio.spec.js`
- [ ] Extend test doubles for Web Audio WaveShaper, Delay, Convolver and Buffer nodes.
- [ ] Add engine tests for timbre selection, oscillator/filter parameters, ADSR, bounded effects and generated reverb buffer.
- [ ] Add browser tests for circular/left-of-keyboard bend layout, vertical-only mapping, spring return, and advanced panel controls.
- [ ] Run tests and confirm expected failures before product implementation.

### Task 2 — Audio engine and effects
Files: `src/audio-engine.js`
- [ ] Add direct voice route and selectable presets/waveforms/filter parameters.
- [ ] Add adjustable ADSR, sub level, vibrato rate/depth.
- [ ] Add distortion, chorus, generated convolution reverb and feedback delay wet/dry stages.
- [ ] Preserve current oscillator glide, output routing, analyser and iOS unlock gesture.
- [ ] Run full unit suite.

### Task 3 — Performance UI and advanced controls
Files: `index.html`, `src/main.js`, `styles.css`
- [ ] Replace horizontal bend slider with circular vertical pad immediately left of keyboard.
- [ ] Support pointer capture, vertical mapping, return-to-zero, and simultaneous independent keyboard pointer.
- [ ] Add collapsed Advanced Synthesis & Effects panel with presets and parameters.
- [ ] Bind every control to engine methods and live readouts.
- [ ] Run browser tests.

### Task 4 — Documentation, review and release
Files: `README.md`
- [ ] Document playing technique, presets, synthesis parameters and effects.
- [ ] Run `npm test`, `npm run test:browser`, and JS syntax checks.
- [ ] Review diff against spec, focusing on iOS route and multitouch.
- [ ] Open PR, wait for green CI, merge to main, verify GitHub Pages deploy.
- [ ] Report that physical iPhone multitouch/audio still requires device confirmation.

## Completion checklist
- [ ] Round left-side vertical bend control with spring return.
- [ ] Simultaneous two-thumb interaction.
- [ ] Six timbres with editable oscillator/filter/ADSR/vibrato parameters.
- [ ] Distortion, chorus, reverb and delay controls.
- [ ] Existing iOS route unchanged.
- [ ] Unit and browser tests green.
- [ ] Main merged and Pages deployment successful.
