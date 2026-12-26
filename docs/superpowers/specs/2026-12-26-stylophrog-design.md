# Stylofrog — design

## Intent
Build a playable, mobile-first digital stylophone: a compact electronic instrument whose main interaction is a continuous touch/stylus gesture across a chromatic metal-like pitch rail. The first priority is reliable audible response on iPhone Safari.

## Goals
- Start audio only from a deliberate user gesture and resume suspended AudioContext safely.
- Play notes by tapping or dragging across a 24-step chromatic rail; support pointer, touch, mouse and stylus through Pointer Events.
- Provide a recognizable stylophone visual language: dark enamel faceplate, brushed-metal rail, luminous pitch readout, hardware-like controls and status LEDs.
- Add selectable oscillator waveform, octave shift, cutoff, resonance, delay and master level.
- Work in portrait on iPhone and scale up on desktop without external libraries or network assets.
- Include automated tests for note frequency mapping, note lifecycle, audio initialization and parameter updates using an injected fake AudioContext.

## Non-goals
- MIDI, recording, presets/cloud sync, polyphony, sample playback or external dependencies in this first version.
- Replacing any other music app or touching other repositories.

## Anti-goals
- No silent UI pretending audio is ready; show a clear audio status and explicit start control.
- No tiny desktop-style controls on phones; no hover-only interaction.

## Approaches
1. Web Audio API built directly into UI: fastest but hard to test and easy to break on Safari.
2. Small isolated audio engine plus static responsive UI: chosen. The engine owns AudioContext and voice lifecycle, while UI owns gesture and controls; dependency injection allows deterministic tests.
3. External synth library: rejected because it adds weight and another compatibility layer without being necessary for a monophonic stylophone.

## Architecture
src/audio-engine.js exports StylophrogAudio, a monophonic voice engine with explicit start, noteOn, noteOff, parameter setters and destroy. src/main.js wires the engine to Pointer Events and controls. styles.css provides the responsive instrument faceplate. tests/audio-engine.test.mjs tests the engine with a fake AudioContext. index.html is the static entry point.

## Platform decisions
Use vanilla ES modules and Web Audio API; no build step, dependencies, remote fonts or images. Use AudioContext with webkitAudioContext fallback, resume on user action, and schedule gain ramps to avoid clicks. Keep the main branch untouched; work on feat/stylophrog-instrument.

## Acceptance criteria
- A first deliberate tap on POWER initializes/resumes audio and gives visible ready feedback.
- Tapping/dragging the pitch rail produces a monophonic note; leaving the rail or releasing pointer releases it.
- Octave, waveform, filter, resonance, delay and volume controls update live.
- All automated tests pass; the app is still subject to a real iPhone Safari sound check before merging/publishing.