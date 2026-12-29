import test from 'node:test';
import assert from 'node:assert/strict';
import { measure } from '../body.js';
import { pack, unpack } from '../backup.js';
import { RaisedHand, canStopByHand } from '../gesture.js';
import { HoldTracker } from '../hold.js';
import { records } from '../insights.js';
import { EXERCISES, exercise, search } from '../library.js';
import { MOVEMENTS, isBlind, isTimed } from '../movements.js';
import { history, suggest, tired, total, weeks } from '../progress-data.js';
import { PLANS, goalText, minutes } from '../workouts.js';
import { POSES, build, points } from './mannequin.mjs';

const HOUR = 3_600_000, DAY = 24 * HOUR, NOW = new Date(2026, 11, 30, 18).getTime();
let n = 0;
const make = (id, weight, reps, ago = 0, more = {}) => ({ id: `s${n++}`, exercise: id, movement: exercise(id).movement, weight, unit: 'kg', createdAt: NOW - ago, reps: Array.from({ length: reps }, () => ({})), ...more });
const plank = { pelvis: [0, 0.4, 0], lean: 76, upper: [80, 5], fore: [160, 0], thigh: [-76, 3], shin: [-76, 2] };
const stand = { lean: 0 }, sit = { pelvis: [0, 0.5, 0], thigh: [88, 6], shin: [0, 4] };

test('A plank is timed from when you’re in position until you leave it', () => {
  const tracker = new HoldTracker('plank');
  let time = 0, state;
  const put = (pose, seconds) => { for (let i = 0; i < seconds * 15; i++) state = tracker.update(measure(...points(pose, { angle: 80, noise: 0.01 })), time += 1000 / 15); };
  put(stand, 3);
  assert.equal(state.holding, false, 'standing is not a plank');
  put(plank, 20);
  assert.ok(state.holding && Math.abs(state.seconds - 20) < 0.7, `${state.seconds}`);
  put({ ...plank, lean: 40, pelvis: [0, 0.6, 0] }, 0.8); // a wobble
  put(plank, 5);
  assert.ok(state.holding && state.seconds > 25, 'a wobble doesn’t stop the clock');
  put(stand, 4);
  assert.equal(state.holding, false);
  assert.ok(Math.abs(tracker.seconds - 26) < 1.6, `${tracker.seconds}`);
});
test('A wall sit and a hang are recognised, and not confused with standing', () => {
  for (const [movement, pose, angle] of [['wallsit', sit, 80], ['hang', { upper: [174, 8], fore: [176, 4] }, 20]]) {
    const tracker = new HoldTracker(movement);
    let time = 0;
    for (const [what, seconds] of [[stand, 2], [pose, 10], [stand, 3]]) for (let i = 0; i < seconds * 15; i++) tracker.update(measure(...points(what, { angle, noise: 0.01 })), time += 1000 / 15);
    assert.ok(Math.abs(tracker.seconds - 10) < 1, `${movement} ${tracker.seconds}`);
  }
});
test('One raised hand is a signal, once; two hands, a curl and lying down are not', () => {
  const run = (pose, seconds, hand = new RaisedHand(), from = 0) => { let fired = 0; for (let t = 0; t < seconds * 1000; t += 66) { const [, visibility, picture] = points(pose, { angle: 30 }); if (hand.update(picture.map((p, i) => ({ ...p, visibility: visibility[i] })), from + t) === 1) fired++; } return fired; };
  const up = { upper: { l: [172, 6], r: [5, 5] }, fore: { l: [176, 4], r: [5, 5] } };
  assert.equal(run(up, 3), 1);
  assert.equal(run(up, 0.6), 0, 'too short');
  assert.equal(run({ upper: [172, 6], fore: [176, 4] }, 3), 0, 'both hands');
  assert.equal(run(stand, 3), 0);
  assert.equal(run(POSES.curl(1), 3), 0);
  assert.equal(run(POSES.pushup(0), 3), 0);
  const hand = new RaisedHand();
  assert.equal(run(up, 2, hand) + run(stand, 1, hand, 2000) + run(up, 2, hand, 3000), 2, 'works again after lowering it');
  assert.ok(canStopByHand('squat') && !canStopByHand('pulldown'));
  for (const movement of ['squat', 'curl', 'bentrow', 'lunge', 'hinge', 'pushup', 'row', 'legpress']) for (let d = 0; d <= 1; d += 0.1) assert.equal(run(POSES[movement](d), 1.5), 0, `${movement} ${d}`);
});
test('Every plan can be done', () => {
  assert.equal(new Set(PLANS.map(plan => plan.id)).size, PLANS.length);
  for (const plan of PLANS) for (const item of plan.items) {
    assert.ok(exercise(item.exercise)?.id === item.exercise, `${plan.id}: ${item.exercise}`);
    assert.ok(item.sets >= 1 && item.goal >= 1 && minutes(plan.items) >= 10 && minutes(plan.items) <= 90, plan.id);
  }
  assert.equal(goalText({ exercise: 'plank', sets: 3, goal: 45 }), '3 × 45 s');
  assert.equal(goalText({ exercise: 'rowing-machine', sets: 1, goal: 300 }), '1 × 5 min');
  assert.equal(goalText({ exercise: 'back-squat', sets: 4, goal: 8 }), '4 × 8');
});
test('Strength over time takes the best set of each day', () => {
  const sets = [make('back-squat', 80, 8, 9 * DAY), make('back-squat', 90, 5, 9 * DAY), make('back-squat', 95, 5, 2 * DAY)];
  const list = history(sets, 'kg');
  assert.deepEqual(list.map(({ value }) => Math.round(value)), [102, 108]);
  assert.equal(Math.round(history(sets, 'lb')[1].value), 237);
  assert.deepEqual(history([make('push-up', 0, 12, DAY), make('push-up', 0, 15)], 'kg').map(({ value }) => value), [12, 15]);
  assert.deepEqual(history([make('plank', 0, 0, DAY, { seconds: 40 }), make('plank', 0, 0, 0, { seconds: 65 })], 'kg').map(({ value }) => value), [40, 65]);
});
test('Weeks, totals and records with time', () => {
  assert.deepEqual(weeks([make('push-up', 0, 5), make('push-up', 0, 5, 7 * DAY), make('push-up', 0, 5, 8 * DAY), make('push-up', 0, 5, 200 * DAY)], 4, NOW).map(week => week.sets), [0, 0, 2, 1]);
  assert.equal(total([make('back-squat', 100, 10), make('back-squat', 50, 6)]).text, 'About as much as a small car');
  assert.equal(total([]).text, '');
  const before = make('plank', 0, 0, DAY, { seconds: 40 }), now = make('plank', 0, 0, 0, { seconds: 62 });
  assert.deepEqual(records(now, [before, now]).map(record => record.title), ['Longest yet']);
});
test('Muscles rest, and the plan with rested muscles is suggested', () => {
  const legs = [0, 1, 2, 3].map(() => make('back-squat', 100, 8, 5 * HOUR));
  const state = tired(legs, NOW);
  assert.ok(state.quads.level > 0.8 && state.glutes.level < state.quads.level + 0.01 && !state.chest);
  assert.deepEqual(tired(legs, NOW + 4 * DAY), {});
  const plans = PLANS.filter(plan => ['push', 'pull', 'legs'].includes(plan.id));
  assert.notEqual(suggest(plans, legs, NOW).id, 'legs');
  assert.equal(suggest(plans, [...legs, make('bench-press', 80, 8, 5 * HOUR), make('dumbbell-shoulder-press', 20, 8, 5 * HOUR), make('rope-pushdown', 20, 8, 5 * HOUR)], NOW).id, 'pull');
  assert.ok(suggest(plans, [], NOW));
});
test('A backup comes back complete, and other files are refused', () => {
  const sets = [make('back-squat', 80, 5, 0, { thumb: 'x' })];
  const [set] = unpack(pack(sets, { own: [] })).sets;
  assert.deepEqual([set.id, set.weight, set.reps.length, set.thumb, set.video], [sets[0].id, 80, 5, null, false]);
  for (const wrong of ['', '{}', '[1]', '{"kind":"reps-backup"}', 'hello']) assert.throws(() => unpack(wrong), /isn’t a Reps backup/);
  assert.equal(unpack('{"kind":"reps-backup","sets":[{"id":1},{"id":"a"}]}').sets.length, 0, 'broken sets are left out');
});
test('The new exercises can be found and know how they’re measured', () => {
  for (const [typed, id] of [['plank', 'plank'], ['trap bar', 'trap-bar-deadlift'], ['treadmill', 'treadmill'], ['running', 'treadmill'], ['landmine', 'landmine-press'], ['nordic', 'nordic-curl'], ['wrist', 'wrist-curl'], ['burpees', 'burpee'], ['farmer', 'farmers-walk'], ['cardio', 'treadmill']])
    assert.ok(search(typed).slice(0, 12).some(item => item.id === id), `${typed}: ${search(typed).slice(0, 8).map(item => item.id)}`);
  assert.ok(search('', { muscle: 'cardio' }).length >= 9 && search('', { muscle: 'full' }).length >= 12);
  for (const item of EXERCISES) assert.ok(isTimed(item.movement) || isBlind(item.movement) || MOVEMENTS[item.movement].signal, item.id);
  assert.ok(build(stand));
});
