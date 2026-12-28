# Reps

A web app that films a gym set, works out the exercise, counts the reps and makes a video to share.
Everything happens on the phone: videos are never uploaded, and the page blocks all connections except to its own files.

- **Sets:** enter the weight, record, correct the result, export an MP4 with the count burned in. Kept in the browser's own database.
- **Form:** guides for six exercises, and a live form check.
- **Works offline** once opened, and can be added to the Home Screen.

It gives general guidance and doesn't replace a coach or medical advice.

## How it fits together

| File | What it does |
|---|---|
| `form.js` | Exercise rules, demo movements, measuring a body, judging reps |
| `detect.js` | Works out the exercise and counts, or says it doesn't know |
| `overlay.js`, `export.js` | The graphics, and rendering them into the video |
| `record.js`, `review.js`, `sets.js`, `coach.js`, `speed.js` | The screens |
| `camera.js`, `store.js`, `settings.js` | Camera and tracking, saved sets, preferences |
| `sw.js` | Offline use. **Raise `VERSION` with every release** |

To add an exercise: add it to `EXERCISES` and `FIGURES` in `form.js`, a score in `detect.js`, and a size in `figure.js`.

Tests: `node --test tests/*.test.mjs`. `tests/fixtures/tracker.json` is real output from the tracking library watching the demo figure.

## Licences

[MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache 2.0), [Mediabunny](https://mediabunny.dev) (MPL 2.0, unmodified) and Archivo (SIL Open Font License). Texts are in `vendor/` and `fonts/`.
