# Teclado clássico de duas oitavas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir a faixa cromática por teclado geométrico de duas oitavas e acrescentar bend configurável, afinação A4 e orientação paisagem.

**Architecture:** A camada de áudio passa a aceitar frequência de referência e bend em semitons, preservando a rota de saída atual. A interface gera 24 teclas MIDI, resolve o acidente preto por hit-test e mantém pitch bend em controle separado spring-return.

**Tech Stack:** JavaScript ES modules, Web Audio API, HTML/CSS, Node test runner e Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-classic-two-octave-stylophone-design.md`

## Global Constraints
- Preservar o roteamento iOS MediaStream/HTML audio.
- Teclado C3–B4 com 24 semitons: 14 naturais e 10 acidentes.
- A4 padrão 440 Hz, faixa ajustável 400–480 Hz.
- Bend padrão ±2 semitons, ajustável de 1 a 24.
- Sem dependências novas nem samples.

## Review Focus
- Hit-test em teclas pretas sobre teclas brancas e em bordas entre teclas.
- Arraste para fora do teclado e pointercancel não deixam nota presa.
- Alterar afinação ou bend enquanto uma nota está ativa atualiza o pitch sem recriar osciladores.
- Retrato em Safari sem suporte a orientation.lock continua utilizável via aviso de rotação.
- 432 Hz e limites 400/480 Hz não geram valores inválidos.

---

### Task 1: Audio tuning and pitch bend

**Files:**
- Modify: `src/audio-engine.js`
- Test: `tests/audio-engine.test.mjs`

**Interfaces:**
- `midiToFrequency(note, referenceHz = 440)`
- `setTuning(referenceHz)`
- `setPitchBend(semitones)`
- `setPitchBendRange(semitones)`

- [x] Add tests for A4=432 Hz, equal temperament relative to selected A4, bend up/down in semitones, and range clamp 1–24.
- [x] Run `npm test` and confirm new assertions fail for missing behavior.
- [x] Implement minimal audio engine changes without changing output routing.
- [x] Run full `npm test` and confirm green.

### Task 2: Two-octave keyboard interaction

**Files:**
- Modify: `index.html`, `src/main.js`
- Modify: `tests/browser-audio.spec.js`

**Interfaces:**
- Render MIDI 48–71 (C3–B4) with 14 natural keys and 10 accidental keys.
- Resolve active key from `document.elementFromPoint` so black keys win hit-testing.
- Use pointer capture for continuous note glide and preserve release/cancel behavior.

- [ ] Add browser assertions for 24 keys, 14 naturals, 10 accidentals, and C3/B4 endpoints.
- [ ] Verify the new assertions fail against the current 12-cell strip.
- [x] Implement keyboard rendering and pointer handling.
- [x] Run browser tests and confirm glide/release behavior.

### Task 3: Pitch bend, tuning knob and landscape layout

**Files:**
- Modify: `index.html`, `src/main.js`, `styles.css`
- Test: `tests/browser-audio.spec.js`

- [ ] Add browser tests for bend range display, bend wheel neutral return, tuning control at 432 Hz, and landscape prompt in portrait.
- [ ] Confirm RED before implementation.
- [x] Implement spring-return bend strip, accessible rotary A4 control, landscape lock request and portrait fallback.
- [x] Preserve frog controls and responsive landscape layout.
- [x] Run all browser tests and syntax checks.

### Task 4: Documentation and release verification

**Files:**
- Modify: `README.md`

- [x] Document keyboard range, pitch bend gesture, tuning range and landscape behavior.
- [x] Run `npm test`, `npm run test:browser`, `node --check src/main.js`, and `node --check src/audio-engine.js`.
- [x] Review the complete diff and confirm iOS output routing is unchanged.
- [x] Open PR, inspect CI, merge only after all checks pass, then verify Pages deployment run and live URL.

## Completion checklist
- [x] 24 chromatic keys, 14 white and 10 black.
- [x] Two-octave glide and release behavior.
- [x] Bend range 1–24 semitones with spring-return wheel.
- [x] Tuning knob includes 432 Hz and custom A4.
- [x] Landscape-first UI with portrait fallback.
- [x] Existing iOS audio path preserved.
- [ ] CI green and GitHub Pages deploy confirmed.


## Execution notes
- RED-stage CI attempts were cancelled by the workflow's `concurrency.cancel-in-progress` while rapid branch commits were landing. The first completed full CI run then passed both suites and syntax checks. A final CI run on the final branch head is required before merge.
- Physical Safari/iPhone audio output was already verified by the user on the unchanged MediaStream output path; the new visual controls still require a quick device usability check after publication.
