# Stylofrog Instrument Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax.

**Goal:** Deliver a mobile-first stylophone web instrument with dependable Web Audio playback.

**Architecture:** A tested monophonic audio engine is isolated from the UI. The UI uses Pointer Events for touch/stylus glissando and exposes hardware-style synth controls.

**Tech Stack:** Vanilla HTML/CSS/ES modules, Web Audio API, Node built-in test runner.

**Spec:** docs/superpowers/specs/2026-12-26-stylophrog-design.md

## Global Constraints
- No runtime dependencies or remote assets.
- Keep work on feat/stylophrog-instrument; do not merge or publish to main.
- iPhone Safari portrait is a first-class target.
- Audio starts/resumes only in a user gesture.

## Review Focus
- Suspended AudioContext after iOS page lifecycle: resume before playing.
- Repeated pointer moves on the same key: don't spawn duplicate voices.
- Pointer cancel/lost capture: release the active note.
- Rapid note changes: stop old voice without clicks or hanging oscillators.
- Unsupported browser AudioContext: show error rather than silent ready state.

---

### Task 1: Audio engine and tests
**Files:** src/audio-engine.js, tests/audio-engine.test.mjs, package.json
- [ ] Write tests for note mapping, initialization/resume, monophonic note lifecycle, and live parameter changes.
- [ ] Run tests and confirm they fail because the engine is missing.
- [ ] Implement the smallest engine API to satisfy tests.
- [ ] Run npm test and confirm all tests pass.

### Task 2: Instrument interface
**Files:** index.html, src/main.js, styles.css
- [ ] Add accessible POWER, pitch rail, octave, waveform, filter, resonance, delay and volume controls.
- [ ] Wire Pointer Events for tap/drag/stylus and release on pointerup, pointercancel and lostpointercapture.
- [ ] Provide visible audio status, note readout and responsive hardware-inspired styling.
- [ ] Run npm test and static checks; inspect all file diffs.

### Task 3: Documentation and handoff
**Files:** README.md
- [ ] Document local run, supported gestures, audio startup and iPhone Safari manual test.
- [ ] Re-run the full test suite and verify branch contents.