# StyloFrog — Pocket Mono Synth

A mobile-first digital stylophone built with vanilla HTML, CSS, ES modules and the Web Audio API. No runtime dependencies and no samples.

## Run locally

Serve this folder over HTTP (ES modules are not loaded reliably from file://):

    python3 -m http.server 8000

Open http://localhost:8000.

## Play

1. Tap POWER once. Browsers require a user gesture before audio can start.
2. Touch or drag along the metal pitch strip. Moving upward raises pitch; moving downward lowers it.
3. Release to stop the note. The instrument is monophonic by design.
4. Change waveform, octave, low-pass cutoff, resonance, echo time/mix and master level while playing.

## iPhone Safari check

Open the hosted page in Safari, tap POWER, confirm AUDIO ONLINE, then touch and drag the strip. Check that sound continues while gliding between notes and stops on release, pointer cancellation or when the browser loses pointer capture. If iOS suspends audio after backgrounding, touch the strip again to resume it.

## Tests

    npm test

The Node test suite uses an injected fake AudioContext to verify frequency mapping, startup/resume, monophonic voice lifecycle and live parameter changes. A real iPhone speaker/headphone test is still required; a simulated AudioContext cannot prove physical device output.