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
- [x] The pitch pad remains to the left of the first key at phone-landscape widths.
- [x] A horizontal gesture does not change pitch.
- [x] Releasing either pointer does not release the other pointer's note.
- [x] Releasing/cancelling the bend pointer returns to exactly zero semitones.
- [x] ADSR values and effects remain bounded; delay feedback cannot reach unstable unity gain.
- [x] Reverb impulse is generated locally and does not use samples/network.
- [x] Non-frog presets bypass the frog formants through the direct voice path while retaining preset formant balance.
- [x] Existing iOS audio route is unchanged.

### Task 1 — Specify behavior with tests
Files: `tests/audio-engine.test.mjs`, `tests/browser-audio.spec.js`
- [x] Extend test doubles for Web Audio WaveShaper, Delay, Convolver and Buffer nodes.
- [x] Add engine tests for timbre selection, oscillator/filter parameters, ADSR, bounded effects and generated reverb buffer.
- [x] Add browser tests for circular/left-of-keyboard bend layout, vertical-only mapping, spring return, simultaneous pointer/release ordering, and advanced panel controls.
- [x] Run tests and confirm expected failures before product implementation.

### Task 2 — Audio engine and effects
Files: `src/audio-engine.js`
- [x] Add direct voice route and selectable presets/waveforms/filter parameters.
- [x] Add adjustable ADSR, sub level, vibrato rate/depth.
- [x] Add distortion, chorus, generated convolution reverb and feedback delay wet/dry stages.
- [x] Preserve current oscillator glide, output routing, analyser and iOS unlock gesture.
- [x] Run full unit suite.

### Task 3 — Performance UI and advanced controls
Files: `index.html`, `src/main.js`, `styles.css`
- [x] Replace horizontal bend slider with circular vertical pad immediately left of keyboard.
- [x] Support pointer capture, vertical mapping, return-to-zero, and simultaneous independent keyboard pointer.
- [x] Add collapsed Advanced Synthesis & Effects panel with presets and parameters.
- [x] Bind every control to engine methods and live readouts.
- [x] Run browser tests.

### Task 4 — Documentation, review and release
Files: `README.md`
- [x] Document playing technique, presets, synthesis parameters and effects.
- [x] Run `npm test`, `npm run test:browser`, and JS syntax checks.
- [x] Review diff against spec, focusing on iOS route and multitouch.
- [ ] Open PR, wait for green CI, merge to main, verify GitHub Pages deploy.
- [x] Report that physical iPhone multitouch/audio still requires device confirmation.

## Completion checklist
- [x] Round left-side vertical bend control with spring return.
- [x] Simultaneous two-thumb interaction verified using independent pointer events in Playwright.
- [x] Six timbres with editable oscillator/filter/ADSR/vibrato parameters.
- [x] Distortion, chorus, reverb and delay controls.
- [x] Existing iOS route unchanged.
- [x] Unit and browser tests green.
- [ ] Main merged and Pages deployment successful.

## Execution notes
- Test-first runs exposed and fixed three real regressions: the non-Frog formant gain was being overwritten by Grunhido; the keyboard gate was resetting an independently held pitch bend; and effect mix controls were additive instead of crossfading the dry and wet paths.
- Final verified feature-branch run before documentation update: 18 unit tests passed, 9 Playwright browser tests passed, and both JavaScript syntax checks passed.
- CI does not verify physical iPhone multi-touch or speaker output. The new two-thumb gesture still requires confirmation on the target iPhone.
- Code review was performed as a read-only self-review of the PR diff and implementation; no independent reviewer was available.
