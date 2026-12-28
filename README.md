# Reps form check

A web page that teaches six gym exercises and checks your form through the phone camera.

- **Guide:** a moving figure shows the right way and the common mistakes.
- **Form check:** follows your body live, says what to fix, and sums up the set.
- **Speed test:** shows how fast this phone can track a body.

Video is analysed on the device and never uploaded. The page blocks all connections except to its own files.
It gives general guidance and doesn't replace a coach or medical advice.

`form.js` holds every rule and has no browser code. Run its tests with `node --test tests/form.test.mjs`.

Body tracking: [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache 2.0, see `vendor/LICENSE`).
Typeface: Archivo (SIL Open Font License, see `fonts/OFL.txt`).
