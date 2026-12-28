# Reps

A web app for the gym: it films your sets, counts the reps, checks your form and keeps your training log.
Everything happens on the phone. Videos are never uploaded, and the page blocks all connections except to its own files.

- **Log:** every workout with its videos, and the muscles trained this week.
- **Record:** choose from 166 exercises or let the app recognise the movement. It counts out loud, then lets you correct the result and export an MP4 with the count burned in.
- **Exercises:** how each one is done, common mistakes, muscles, and practice with live corrections.
- Works offline, in light and dark, and can be added to the Home Screen.

It gives general guidance and doesn't replace a coach or medical advice.

## How it fits together

| File | What it does |
|---|---|
| `library.js` | All exercises. **To add one, add a line here** |
| `movements.js` | The 44 kinds of movement behind them: what to measure, what to check, common mistakes |
| `body.js`, `counter.js`, `follow.js` | Measuring a body, counting reps, judging them and recognising the movement |
| `templates.js` | What each movement looks like. Made by `node tests/make-templates.mjs` |
| `overlay.js`, `export.js` | The video graphics, and rendering them into the video |
| `log.js`, `browse.js`, `exercise.js`, `setup.js`, `record.js`, `review.js`, `coach.js`, `prefs.js`, `speed.js` | The screens |
| `camera.js`, `store.js`, `settings.js`, `voice.js` | Camera and tracking, saved sets, preferences, sound |
| `sw.js` | Offline use. **Raise `VERSION` with every release** |

A new exercise needs no other change if its movement exists. A new movement needs an entry in `movements.js`, a pose in
`tests/mannequin.mjs` and a recording in `tests/fixtures/`.

Tests: `node --test tests/*.test.mjs`. They use a posable 3D person and recordings of the real tracking library watching it.

## Licences

- Exercise drawings: [Everkinetic](https://github.com/everkinetic/data), adapted, CC BY-SA 4.0 (`img/LICENSE.txt`)
- Muscle map: [react-native-body-highlighter](https://github.com/HichamELBSI/react-native-body-highlighter), MIT
- Tracking: [MediaPipe](https://github.com/google-ai-edge/mediapipe), Apache 2.0
- Video: [Mediabunny](https://mediabunny.dev), MPL 2.0, unmodified
