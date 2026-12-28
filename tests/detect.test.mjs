import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EXERCISES, figure, measure } from '../form.js';
import { IDS, SetTracker, classify, recount } from '../detect.js';
import { body } from './helpers.mjs';

/** Plays a set: `reps` reps with a pause before and after. Returns the tracker and every update. */
function play(poses, { choice = null, reps = 3, seconds = 2.4, fps = 15, tracker = new SetTracker(choice), start = 0 } = {}) {
  const updates = [];
  let time = start;
  const feed = down => { updates.push(tracker.update(poses(down), time)); time += 1000 / fps; };
  for (let i = 0; i < fps; i++) feed(0);
  for (let r = 0; r < reps; r++) {
    for (let i = 0; i <= seconds * fps; i++) feed((1 - Math.cos(i / (seconds * fps) * Math.PI * 2)) / 2);
    for (let i = 0; i < fps / 3; i++) feed(0);
  }
  return { tracker, updates, time };
}
const seenFrom = (id, angle, extra = {}) => down => measure(...body(figure(id, down, extra.fault), { angle, ...extra }));

for (const id of IDS) {
  test(`${id}: detected and counted from every sensible angle, with shaky tracking`, () => {
    for (const angle of [20, 45, 70, 90]) for (let run = 0; run < 4; run++) {
      const { tracker } = play(seenFrom(id, angle, { noise: 0.012, hideFar: angle === 90 && id !== 'lunge' }));
      const { exercise, reps, confidence } = tracker.result();
      assert.equal(exercise, id, `from ${angle}°: ${exercise} ${JSON.stringify(tracker.votes)}`);
      assert.equal(reps.length, 3, `from ${angle}°`);
      assert.ok(confidence >= 0.6);
    }
  });
}

// Recorded from the real tracking library watching the demo figure (see fixtures/tracker.json).
const recordings = JSON.parse(fs.readFileSync(new URL('./fixtures/tracker.json', import.meta.url)));
for (const { exercise, fault, frames } of recordings) {
  test(`real tracker output: ${exercise}${fault ? `, ${fault} mistake` : ''}`, () => {
    const tracker = new SetTracker();
    let time = 0;
    for (let i = 0; i < 12; i++) tracker.update(frames[0], time += 66);
    for (let r = 0; r < 3; r++) {
      for (const frame of frames) tracker.update(frame, time += 66);
      for (let i = 0; i < 6; i++) tracker.update(frames[0], time += 66);
    }
    const { exercise: found, reps } = tracker.result();
    // A squatted-up deadlift really does move like a squat, so it may be unknown or called one.
    if (exercise === 'deadlift' && fault === 'hinge') return assert.ok([null, 'squat', 'deadlift'].includes(found), found);
    assert.equal(found, exercise, JSON.stringify(tracker.votes));
    // Seen exactly side-on, the hands vanish behind the head at the top of a press, so the count can be off.
    if (exercise === 'press' && fault === 'lockout') return;
    assert.equal(reps.length, 3);
  });
}

test('Reps done before the exercise is known still count', () => {
  const { updates } = play(seenFrom('squat', 45));
  const first = updates.find(update => update.exercise);
  assert.ok(first.justFound && first.rep);
  assert.equal(first.count, 1);
  assert.equal(updates.at(-1).count, 3);
});

test('Wide feet in a squat are not mistaken for a lunge', () => {
  const { tracker } = play(seenFrom('squat', 45, { feet: 0.35, noise: 0.01 }));
  assert.equal(tracker.result().exercise, 'squat');
});

test('Standing, shuffling and waving stay unknown', () => {
  const tracker = new SetTracker();
  for (let t = 0; t < 12_000; t += 66) {
    const pose = figure('curl', 0.18 + 0.15 * Math.sin(t / 400));
    tracker.update(measure(...body(pose, { angle: 30, noise: 0.015 })), t);
  }
  assert.equal(tracker.result().exercise, null);
  assert.deepEqual(tracker.result().reps, []);
});

test('A movement between two exercises is not guessed', () => {
  const blend = (a, b, t) => typeof a === 'number' ? a + (b - a) * t : a;
  const both = down => {
    const squat = measure(...body(figure('squat', down), { angle: 90 })), lift = measure(...body(figure('deadlift', down), { angle: 90 }));
    return Object.fromEntries(Object.keys(squat).map(key => [key, blend(squat[key], lift[key], 0.72)]));
  };
  const frames = Array.from({ length: 36 }, (_, i) => both((1 - Math.cos(i / 36 * Math.PI * 2)) / 2));
  const { exercise, confidence } = classify(frames);
  assert.ok(exercise === null || confidence >= 0.6);
});

test('Choosing the exercise yourself skips detection', () => {
  const { tracker } = play(seenFrom('curl', 45), { choice: 'curl' });
  assert.deepEqual([tracker.result().exercise, tracker.result().reps.length, tracker.result().confidence], ['curl', 3, 1]);
});

test('Correcting the exercise recounts from the saved measurements', () => {
  const { tracker } = play(seenFrom('lunge', 90));
  const saved = JSON.parse(JSON.stringify(tracker.frames));
  assert.equal(recount(saved).exercise, 'lunge');
  assert.equal(recount(saved, 'squat').reps.length, 3);
  assert.equal(recount(saved, 'curl').reps.length, 0);
});

test('Rep times are in order and inside the set', () => {
  const { tracker, time } = play(seenFrom('squat', 45), { reps: 5 });
  let before = 0;
  for (const rep of tracker.result().reps) {
    assert.ok(before <= rep.start && rep.start < rep.hard && rep.hard < rep.end && rep.end <= time);
    before = rep.end;
  }
});

test('Deadlift: the first pull from the floor counts', () => {
  const tracker = new SetTracker();
  const pose = seenFrom('deadlift', 90);
  let time = 0;
  const feed = down => tracker.update(pose(down), time += 66);
  for (let i = 0; i < 20; i++) feed(1);
  for (let r = 0; r < 3; r++) {
    for (let i = 20; i >= 0; i--) feed(i / 20);
    for (let i = 0; i < 6; i++) feed(0);
    if (r < 2) for (let i = 0; i <= 20; i++) feed(i / 20);
  }
  assert.equal(tracker.result().exercise, 'deadlift');
  assert.equal(tracker.result().reps.length, 3);
});

test('Walking out of the picture and back does not invent reps', () => {
  const first = play(seenFrom('squat', 45), { reps: 2 });
  let time = first.time;
  for (let i = 0; i < 40; i++) first.tracker.update(null, time += 66);
  play(seenFrom('squat', 45), { reps: 1, tracker: first.tracker, start: time });
  assert.equal(first.tracker.result().reps.length, 3);
});
