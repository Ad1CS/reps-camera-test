# Reps

A web app for the gym: it films your sets, counts the reps, checks your form and keeps your training log.
Everything happens on the phone. Videos are never uploaded, and the page blocks all connections except to its own files.

- **Log:** every workout with its videos, and the muscles trained this week.
- **Record:** choose from 166 exercises or let the app recognise the movement. It counts out loud, then lets you correct the result and export an MP4 with the count burned in.
- **Exercises:** a moving figure that shows each one from any side with the working muscles in red, steps, common mistakes, and practice with live corrections.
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
| `motions.js`, `gear.js` | How the figure moves in every exercise, and the equipment |
| `colours.js`, `plates.js`, `repbar.js` | One colour per part of the body, the weight as plates on a bar, and a plate for every rep |
| `bodyart.js` | What is drawn over the camera: the body, the path of the weight, a burst for every rep |
| `insights.js`, `done.js`, `rest.js` | Effort, tempo, records and streaks, the screen after a set, and the rest timer |
| `pose.js`, `figure.js`, `player.js` | The figure's skeleton, drawing it in ink with WebGL, and playing it. Body: `figure.bin` and `muscles.png`, made by `tools/build-figure.mjs` |
| `log.js`, `browse.js`, `exercise.js`, `setup.js`, `record.js`, `review.js`, `coach.js`, `prefs.js`, `speed.js` | The screens |
| `camera.js`, `store.js`, `settings.js`, `voice.js` | Camera and tracking, saved sets, preferences, sound |
| `sw.js` | Offline use. **Raise `VERSION` with every release** |

A new exercise also needs a motion in `motions.js`, drawings from `tools/draw-exercises.mjs`, and `thumbs.webp` made again with `tools/draw-thumbs.mjs`. The rest works if its movement exists. A new movement needs an entry in `movements.js`, a pose in
`tests/mannequin.mjs` and a recording in `tests/fixtures/`.

Tests: `node --test tests/*.test.mjs`. They use a posable 3D person and recordings of the real tracking library watching it.

## Licences

- Exercise drawings: [Everkinetic](https://github.com/everkinetic/data), adapted, CC BY-SA 4.0; 11 made for this app (`img/LICENSE.txt`)
- Body of the moving figure: [MakeHuman](https://github.com/makehumancommunity/makehuman), CC0
- Muscle map: [react-native-body-highlighter](https://github.com/HichamELBSI/react-native-body-highlighter), MIT
- Tracking: [MediaPipe](https://github.com/google-ai-edge/mediapipe), Apache 2.0
- Video: [Mediabunny](https://mediabunny.dev), MPL 2.0, unmodified
