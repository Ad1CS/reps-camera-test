# Reps

A web app for the gym: it films your sets, counts the reps, checks your form and keeps your training log.
Filming, counting and the log stay on the phone, and videos are never uploaded. Workouts you choose to share with friends go to a small server, as plain numbers. The page blocks all connections except to its own files and that server.

- **Log:** every workout with its shape, its numbers and its videos. The shape has one line for every rep: the taller, the closer to the most you've ever lifted, and red for a new best.
- **Workouts:** ready-made plans and your own, with every set ticked off, a rest timer, and a picture to share at the end. It suggests the plan whose muscles are rested.
- **Record:** choose from 326 exercises or let the app recognise the movement. Raise a hand to start and stop. It counts out loud or times a hold, then lets you correct the result and export an MP4 with the count burned in. Sets can also be written down without filming.
- **Progress:** strength over time, sets per week, personal bests, and which muscles are still tired.
- **Friends:** invite-only. A feed of shared workouts with kudos and comments, profiles, and leaderboards for every lift, with a separate one for sets the camera counted. No email, no password, no search for strangers.
- **Exercises:** a moving figure that shows each one from any side as an ink drawing with the working muscles in green, how your strength has changed, steps, common mistakes, and practice with live corrections.
- Works offline, can be added to the Home Screen, and backs up to a file.

It gives general guidance and doesn't replace a coach or medical advice.

## How it fits together

| File | What it does |
|---|---|
| `library.js`, `library-more.js` | All exercises. **To add one, add a line here** |
| `movements.js` | The kinds of movement behind them: what to measure, what to check, common mistakes. `manual` ones have to be chosen, `timed` ones are held, `blind` ones the camera can't follow |
| `hold.js`, `gesture.js` | Timing a hold, and the raised hand that starts and stops filming |
| `workouts.js`, `plans-page.js`, `go.js` | The plans, making your own, and the workout that's going on |
| `progress-data.js`, `progress.js`, `charts.js` | The Progress page: its numbers, the page and the two charts |
| `setlog.js`, `card.js`, `backup.js` | Sets without a video, the picture to share, and the backup file |
| `server.js`, `account.js` | The address of the friends server (while it's an example address, everything about friends stays hidden), and the only code that talks to it. The address is also in the Content-Security-Policy of `index.html` |
| `friends-data.js`, `share.js` | What is shared of a workout, and the sheet that shares it |
| `social.js`, `friends.js`, `people.js`, `join.js` | The friends pages: their common parts, feed and leaderboards, posts and people, joining and the account |
| `shape.js` | The shape of a workout, as an element and for the picture to share |
| `body.js`, `counter.js`, `follow.js` | Measuring a body, counting reps, judging them and recognising the movement |
| `templates.js` | What each movement looks like. Made by `node tests/make-templates.mjs` |
| `overlay.js`, `export.js` | The video graphics, and rendering them into the video |
| `motions.js`, `gear.js` | How the figure moves in every exercise, and the equipment |
| `plates.js`, `repbar.js` | The weight as plates on a bar, and a bar for every rep |
| `bodyart.js` | What is drawn over the camera: the body, the path of the weight, a ring for every rep |
| `insights.js`, `done.js`, `rest.js` | Effort, tempo, records and streaks, the screen after a set, and the rest timer |
| `pose.js`, `figure.js`, `player.js` | The figure's skeleton, drawing it with WebGL, and playing it. Body: `figure.bin` and `muscles.png`, made by `tools/build-figure.mjs` |
| `log.js`, `browse.js`, `exercise.js`, `setup.js`, `record.js`, `review.js`, `coach.js`, `prefs.js`, `speed.js` | The screens |
| `camera.js`, `store.js`, `settings.js`, `voice.js` | Camera and tracking, saved sets, preferences, sound |
| `sw.js` | Offline use. **Raise `VERSION` with every release** |

A new exercise also needs a motion in `motions.js`, and `thumbs.webp` made again with `tools/draw-thumbs.mjs`. The rest works if its movement exists. A new movement needs an entry in `movements.js`, a pose in
`tests/mannequin.mjs` and a recording in `tests/fixtures/`.

Tests: `node --test tests/*.test.mjs`. They use a posable 3D person and recordings of the real tracking library watching it.

## Licences

- Exercise drawings: [Everkinetic](https://github.com/everkinetic/data), adapted, CC BY-SA 4.0; 11 made for this app (`img/LICENSE.txt`)
- Body of the moving figure: [MakeHuman](https://github.com/makehumancommunity/makehuman), CC0
- Muscle map: [react-native-body-highlighter](https://github.com/HichamELBSI/react-native-body-highlighter), MIT
- Tracking: [MediaPipe](https://github.com/google-ai-edge/mediapipe), Apache 2.0
- Video: [Mediabunny](https://mediabunny.dev), MPL 2.0, unmodified
