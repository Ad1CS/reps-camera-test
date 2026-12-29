// Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { measure } from '../body.js';
import { Counter } from '../counter.js';
import { SetTracker, recount } from '../follow.js';
import { MOVEMENTS } from '../movements.js';
import { POSES, points } from './mannequin.mjs';
import { clips } from './recordings.mjs';

const wave = t => (1 - Math.cos(t * Math.PI * 2)) / 2;

/** A set seen by a perfect tracker plus some noise. */
function perform(id, { reps = 5, seconds = 2.4, fps = 15, angle = MOVEMENTS[id].film[0], fault, movement = id, options, tracker = new SetTracker(movement, options), start = 0, from = 0 } = {}) {
  let time = start;
  const updates = [];
  const put = d => updates.push(tracker.update(measure(...points(POSES[id](d, fault), { angle, noise: 0.012 })), time += 1000 / fps));
  for (let i = 0; i < fps * 1.2; i++) put(from);
  for (let r = 0; r < reps; r++) {
    for (let i = 0; i <= seconds * fps; i++) put(from ? 1 - wave(i / (seconds * fps)) : wave(i / (seconds * fps)));
    for (let i = 0; i < fps * 0.35; i++) put(from);
  }
  return { tracker, time, updates, result: tracker.result() };
}

/** A set made of a recording of the real tracking library. */
function replay({ frames }, movement) {
  const tracker = new SetTracker(movement), rest = frames.find(Boolean);
  let time = 0;
  const put = m => tracker.update(m, time += 66);
  for (let i = 0; i < 14; i++) put(rest);
  for (let r = 0; r < 3; r++) {
    frames.forEach(put);
    for (let i = 0; i < 6; i++) put(frames[0] ?? rest);
  }
  return tracker.result();
}
const label = clip => `${clip.movement}${clip.fault ? `/${clip.fault}` : ''}@${clip.angle}`;

const COUNTED = Object.keys(MOVEMENTS).filter(id => MOVEMENTS[id].signal);
for (const id of COUNTED) test(`${id}: counted at every speed, angle and frame rate`, () => {
  for (const seconds of [1.3, 2.4, 4.5]) for (const off of [-15, 0, 15]) for (const fps of [10, 25]) {
    const angle = Math.max(0, Math.min(90, MOVEMENTS[id].film[0] + off));
    assert.equal(perform(id, { seconds, angle, fps }).result.reps.length, 5, `${seconds} s, ${angle}°, ${fps} per second`);
  }
});

test('Small movements while getting ready are not reps', () => {
  for (const id of COUNTED) {
    const tracker = new SetTracker(id);
    for (let i = 0; i < 300; i++) tracker.update(measure(...points(POSES[id](0.06 + 0.05 * Math.sin(i / 9)), { angle: MOVEMENTS[id].film[0], noise: 0.012 })), i * 60);
    assert.equal(tracker.result().reps.length, 0, id);
  }
});

for (const model of ['lite', 'full']) test(`Real tracker, ${model} model: counting`, () => {
  const all = clips(model);
  const wrong = all.filter(clip => replay(clip, clip.movement).reps.length !== 3).map(label);
  assert.ok(wrong.length <= 3, wrong.join(', '));
});

// Templates were made from the lite recordings of good reps; the full model's are new to it.
for (const [model, share] of [['lite', 0.9], ['full', 0.85]]) test(`Real tracker, ${model} model: recognising the movement`, () => {
  const all = clips(model).filter(clip => !clip.fault);
  const results = all.map(clip => ({ clip, ...replay(clip, null) }));
  const right = results.filter(({ clip, movement }) => movement === clip.movement);
  const wrong = results.filter(({ clip, movement }) => movement && movement !== clip.movement);
  assert.ok(right.length >= all.length * share, `${right.length} of ${all.length}`);
  assert.ok(wrong.length <= 2, wrong.map(({ clip, movement }) => `${label(clip)} called ${movement}`).join(', '));
  const lost = results.filter(({ clip, movement, maybe }) => movement !== clip.movement && !maybe.includes(clip.movement));
  assert.deepEqual(lost.map(({ clip }) => label(clip)), [], 'the right one is always among the suggestions');
});

test('Real tracker: mistakes are caught, good reps are left alone', () => {
  const caught = { 'bentrow/swing': 'still', 'curl/elbow': 'elbows', 'curl/lean': 'still', 'hinge/squat': 'hinge', 'legpress/depth': 'depth', 'overhead/lean': 'still', 'pushdown/elbow': 'elbows', 'pushup/depth': 'depth', 'pushup/line': 'line', 'raise/swing': 'still', 'row/swing': 'still', 'squat/chest': 'chest', 'squat/depth': 'depth' };
  for (const model of ['lite', 'full']) for (const clip of clips(model)) {
    const failed = replay(clip, clip.movement).reps.flatMap(rep => Object.entries(rep.results).filter(([, good]) => good === false).map(([id]) => id));
    const expected = caught[`${clip.movement}/${clip.fault}`];
    if (expected) assert.ok(failed.includes(expected), `${model} ${label(clip)}`);
    if (!clip.fault && clip.angle === MOVEMENTS[clip.movement].film[0] && model === 'lite') assert.deepEqual(failed, [], label(clip));
  }
});

test('A warning during a rep always means that check fails', () => {
  for (const { movement, fault, frames } of clips('lite').filter(clip => clip.fault)) {
    const tracker = new SetTracker(movement);
    let time = 0, warned = new Set();
    for (let r = 0; r < 4; r++) for (const frame of [...Array(8).fill(frames[0]), ...frames]) {
      const { state, rep } = tracker.update(frame, time += 66);
      if (rep) {
        for (const id of warned) assert.equal(rep.results[id], false, `${movement}/${fault} ${id}`);
        warned = new Set();
      } else if (!state.moving) warned = new Set();
      state.faults.forEach(id => warned.add(id));
    }
  }
});

test('Recognising exact movements from other angles, with one side hidden', () => {
  let right = 0, all = 0;
  for (const id of COUNTED.filter(id => !MOVEMENTS[id].manual)) for (const off of [-12, 12]) {
    const { result } = perform(id, { movement: null, angle: Math.max(0, Math.min(90, MOVEMENTS[id].film[0] + off)), reps: 3 });
    all++;
    if (result.movement === id) right++;
    else assert.ok(!result.movement || result.maybe.includes(id), `${id} called ${result.movement}`);
  }
  assert.ok(right >= all * 0.85, `${right} of ${all}`);
});

test('Reps done before the movement is recognised still count', () => {
  const { updates, result } = perform('squat', { movement: null });
  const first = updates.find(update => update.movement);
  assert.ok(first.justFound && first.rep);
  assert.equal(result.reps.length, 5);
});

test('A wrong first guess corrects itself during the set', () => {
  const tracker = new SetTracker(null);
  let { time } = perform('raise', { movement: null, reps: 1, tracker });
  assert.equal(tracker.movement, 'raise');
  const { updates } = perform('fly', { movement: null, reps: 5, tracker, start: time });
  const last = updates.at(-1);
  assert.equal(last.movement, 'fly');
  assert.equal(last.count, tracker.result().reps.length);
  assert.equal(tracker.result().movement, 'fly');
});

test('Arms working one at a time: each side counts', () => {
  const tracker = new SetTracker('curl', { sided: true });
  let time = 0;
  const put = (l, r) => {
    const left = POSES.curl(l), right = POSES.curl(r);
    tracker.update(measure(...points({ ...left, upper: { l: left.upper, r: right.upper }, fore: { l: left.fore, r: right.fore } }, { angle: 30, noise: 0.01 })), time += 66);
  };
  for (let i = 0; i < 15; i++) put(0, 0);
  for (let r = 0; r < 6; r++) for (let i = 0; i <= 30; i++) put(r % 2 ? 0 : wave(i / 30), r % 2 ? wave(i / 30) : 0);
  assert.equal(tracker.result().reps.length, 6);
  for (let r = 0; r < 2; r++) for (let i = 0; i <= 30; i++) put(wave(i / 30), wave(i / 30));
  assert.equal(tracker.result().reps.length, 8, 'both together count once');
});

test('Deadlifts and dumbbell presses: the first one from the bottom counts', () => {
  assert.equal(perform('hinge', { from: 1, reps: 4, angle: 85 }).result.reps.length, 4);
  assert.equal(perform('press', { from: 1, reps: 4, options: { startsFar: true } }).result.reps.length, 4);
  assert.equal(perform('press', { reps: 4, options: { startsFar: true } }).result.reps.length, 4, 'and nothing extra when starting at the top');
});

test('Leaving the picture drops the unfinished rep; counting goes on afterwards', () => {
  const first = perform('squat', { reps: 2 });
  let { time } = first;
  for (let i = 0; i <= 6; i++) first.tracker.update(measure(...points(POSES.squat(i / 6), { angle: 45 })), time += 66);
  for (let i = 0; i < 30; i++) first.tracker.update(null, time += 66);
  assert.equal(perform('squat', { reps: 2, tracker: first.tracker, start: time }).result.reps.length, 4);
});

test('Choosing another exercise counts the recording again', () => {
  const { tracker } = perform('curl', { movement: null });
  const saved = JSON.parse(JSON.stringify(tracker.raw));
  assert.equal(recount(saved, 'curl').reps.length, 5);
  assert.equal(recount(saved, 'squat').reps.length, 0);
});

test('Rep times are in order, inside the set, and end near the top', () => {
  const { result, time } = perform('squat', { seconds: 3 });
  let before = 0;
  for (const rep of result.reps) {
    assert.ok(before <= rep.start && rep.start < rep.hard && rep.hard < rep.end && rep.end <= time, JSON.stringify(rep));
    assert.ok(rep.end - rep.start > 2000, `${rep.end - rep.start} ms of 3000`);
    before = rep.end;
  }
});

test('Counter: twitches, half-finished reps and long pauses are ignored', () => {
  const counter = new Counter({ rest: 'high', swing: 30 });
  let time = 0;
  const hold = (value, ms) => { for (let t = 0; t < ms; t += 50) counter.update(value, time += 50); };
  hold(170, 1000); hold(150, 100); hold(170, 1000);
  assert.equal(counter.reps.length, 0);
  hold(90, 600); hold(170, 800);
  assert.equal(counter.reps.length, 1);
  hold(90, 20_000); hold(170, 800);
  assert.equal(counter.reps.length, 1, 'sitting down between sets is not a rep');
});

// ---------- Found by filming real people ----------

const seen = (id, d, extra = {}) => ({ ...measure(...points(POSES[id](d), { angle: MOVEMENTS[id].film[0], noise: 0.01 })), ...extra });

test('Picking up the weight before a set is not a rep', () => {
  for (const [id, lean] of [['squat', 74], ['curl', 80], ['overhead', 78]]) {
    const tracker = new SetTracker(id);
    let time = 0;
    const put = m => tracker.update(m, time += 66);
    for (let i = 0; i < 12; i++) put(seen(id, 0));
    // Bends down and comes back up, with the same joints moving as in a rep.
    for (let i = 0; i <= 30; i++) { const d = wave(i / 30), m = seen(id, d * 0.7); put({ ...m, lean: m.lean + (lean - m.lean) * Math.min(1, d * 2.2) }); }
    for (let i = 0; i < 8; i++) put(seen(id, 0));
    for (let r = 0; r < 4; r++) { for (let i = 0; i <= 32; i++) put(seen(id, wave(i / 32))); for (let i = 0; i < 6; i++) put(seen(id, 0)); }
    assert.equal(tracker.result().reps.length, 4, id);
  }
});

test('A first rep that looks nothing like the others is taken back, one that is only shallow is not', () => {
  const run = (first, look) => {
    const tracker = new SetTracker('pushup');
    let time = 0;
    const put = m => tracker.update(m, time += 66);
    for (let i = 0; i < 12; i++) put(seen('pushup', 0));
    for (let i = 0; i <= 30; i++) { const m = seen('pushup', wave(i / 30) * first), far = wave(i / 30); put({ ...m, hip: m.hip + (look.hip ?? 0) * far, knee: m.knee + (look.knee ?? 0) * far, arm: m.arm + (look.arm ?? 0) * far }); }
    for (let i = 0; i < 6; i++) put(seen('pushup', 0));
    for (let r = 0; r < 3; r++) { for (let i = 0; i <= 32; i++) put(seen('pushup', wave(i / 32))); for (let i = 0; i < 6; i++) put(seen('pushup', 0)); }
    return tracker.result().reps.length;
  };
  assert.equal(run(1, { hip: -80, knee: -70, arm: 40 }), 3, 'getting down on the floor');
  assert.equal(run(0.65, {}), 4, 'a shallow push-up still counts');
});

test('Somebody walking past doesn’t change the count', () => {
  const tracker = new SetTracker('squat');
  let time = 0, frame = 0;
  // Every now and then the library follows someone else for half a second, off to the side.
  const put = m => { frame++; tracker.update(frame % 50 < 8 && frame > 50 ? { ...seen('squat', 0), hipX: m.hipX + 0.9, hipY: m.hipY, knee: 60 + frame % 8 * 14 } : m, time += 66); };
  for (let i = 0; i < 14; i++) put(seen('squat', 0));
  for (let r = 0; r < 6; r++) { for (let i = 0; i <= 34; i++) put(seen('squat', wave(i / 34))); for (let i = 0; i < 6; i++) put(seen('squat', 0)); }
  assert.equal(tracker.result().reps.length, 6);
});

test('Reps that never go all the way back still count', () => {
  const counter = new Counter({ rest: 'high', swing: 28 });
  let time = 0;
  const put = value => counter.update(value, time += 66);
  for (let i = 0; i < 12; i++) put(165);
  for (let r = 0; r < 5; r++) { for (let i = 0; i <= 12; i++) put((r ? 138 : 165) - (r ? 38 : 65) * i / 12); for (let i = 0; i <= 12; i++) put(100 + 38 * i / 12); }
  for (let i = 0; i <= 10; i++) put(138 + 27 * i / 10);
  assert.equal(counter.reps.length, 5);
});

test('A stop halfway up a heavy rep doesn’t count twice', () => {
  const counter = new Counter({ rest: 'high', swing: 15 });
  let time = 0;
  const put = value => counter.update(value, time += 66);
  for (let i = 0; i < 12; i++) put(170);
  for (let r = 0; r < 4; r++) {
    for (let i = 0; i <= 14; i++) put(170 - 100 * i / 14);
    for (let i = 0; i <= 8; i++) put(70 + 55 * i / 8);
    for (let i = 0; i < 12; i++) put(125 - 5 * Math.sin(i / 11 * Math.PI)); // the sticking point, sinking a little
    for (let i = 0; i <= 8; i++) put(125 + 45 * i / 8);
    for (let i = 0; i < 6; i++) put(170);
  }
  assert.equal(counter.reps.length, 4);
});

test('A body that is half out of the picture isn’t measured', () => {
  const [world, visibility, picture] = points(POSES.squat(0.5), { angle: 45 });
  const hidden = [...visibility];
  hidden[11] = hidden[12] = 0.1;
  assert.equal(measure(world, hidden, picture).lean, null);
});
