import test from 'node:test';
import assert from 'node:assert/strict';
import { ago, bestsOf, collect, exerciseName, inviteCode, isFilmed, liftText, nameOf, place, places, postId, setsText, shortDay, statsOf, toGroups, weeksInARow, weightText } from '../friends-data.js';
import { exercise } from '../library.js';

const HOUR = 3_600_000, DAY = 24 * HOUR, NOW = new Date(2026, 11, 30, 18).getTime();
let n = 0;
const make = (id, weight, reps, ago = 0, more = {}) => ({ id: `s${n++}`, exercise: id, movement: exercise(id)?.movement, weight, unit: 'kg', createdAt: NOW - ago, video: false, reps: Array.from({ length: reps }, () => ({ manual: true })), ...more });
const filmed = reps => ({ video: undefined, reps: Array.from({ length: reps }, (_, i) => ({ start: i, end: i + 1, good: true })) });

test('What is sent: weights and reps in kilos, and nothing about the body or the video', () => {
  const sets = [make('bench-press', 225, 5, HOUR, { unit: 'lb', thumb: 'picture', confidence: 0.9, ...filmed(5) }), make('bench-press', 60, 10, 2 * HOUR), make('plank', 0, 0, HOUR / 2, { seconds: 61.7 }), make('nothing', 10, 10), make('back-squat', 100, 0)];
  const groups = toGroups(sets, sets);
  assert.deepEqual(groups, [{ exercise: 'bench-press', top: 102.058, sets: [{ kilos: 60, reps: 10, seconds: 0, filmed: false }, { kilos: 102.058, reps: 5, seconds: 0, filmed: true, best: 'weight' }] }, { exercise: 'plank', top: 62, sets: [{ kilos: 0, reps: 0, seconds: 62, filmed: false }] }]);
  assert.doesNotMatch(JSON.stringify(groups), /thumb|picture|start|confidence/);
});
test('Only sets the camera really counted say so', () => {
  assert.ok(isFilmed(make('bench-press', 60, 0, 0, filmed(5))));
  assert.ok(!isFilmed(make('bench-press', 60, 5)));
  const fixed = make('bench-press', 60, 0, 0, filmed(5));
  fixed.reps.push({ manual: true });
  assert.ok(!isFilmed(fixed), 'one rep added by hand');
  assert.ok(!isFilmed(make('bench-press', 60, 0, 0, { video: undefined })), 'no reps');
  assert.ok(isFilmed(make('plank', 0, 0, 0, { video: undefined, seconds: 30, hold: { start: 1, end: 31 } })));
  assert.ok(!isFilmed(make('plank', 0, 0, 0, { seconds: 30 })));
});
test('A workout, or the rest of a day', () => {
  const id = NOW - 2 * HOUR, past = [{ id, name: 'Push', ended: id + 50 * 60_000 }], day = new Date(NOW).setHours(0, 0, 0, 0);
  const all = [make('bench-press', 80, 8, HOUR, { workout: id }), make('dumbbell-curl', 12, 10, 90 * 60_000), make('dumbbell-curl', 14, 10, 80 * 60_000), make('back-squat', 100, 5, 85 * 60_000), make('back-squat', 100, 5, 2 * DAY)];
  assert.deepEqual([collect(`workout-${id}`, all, past)].map(({ at, title, minutes, groups }) => [at, title, minutes, groups.length]), [[id, 'Push', 50, 1]]);
  assert.deepEqual([collect(`day-${day}`, all, past)].map(({ title, minutes, groups }) => [title, minutes, groups.map(({ sets }) => sets.length)]), [['Biceps and quads', 10, [2, 1]]]);
  assert.equal(collect('workout-5', all, past), null);
  assert.equal(collect(`day-${day - DAY}`, all, past), null);
  assert.equal(nameOf([make('plank', 0, 0)]), 'Abs');
});
test('The same workout always gets the same id', async () => {
  const a = await postId('person', 'workout-1');
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(a, await postId('person', 'workout-1'));
  assert.notEqual(a, await postId('person', 'workout-2'));
  assert.notEqual(a, await postId('someone', 'workout-1'));
});
test('Weights read well in both units', () => {
  assert.equal(weightText(102.058, 'lb'), '225 lb');
  assert.equal(weightText(102.058, 'kg'), '102.1 kg');
  assert.equal(weightText(61.25, 'kg'), '61.25 kg');
  for (let pounds = 5; pounds < 700; pounds += 2.5) assert.equal(weightText(Math.round(pounds * 453.59237) / 1000, 'lb'), `${pounds.toLocaleString(undefined)} lb`);
  assert.equal(liftText({ kilos: 0, reps: 1, seconds: 0 }, 'kg'), '1 rep');
  assert.equal(liftText({ kilos: 20, reps: 0, seconds: 75 }, 'kg'), '20 kg, 1:15');
  assert.equal(setsText([{ kilos: 80, reps: 8 }, { kilos: 80, reps: 9 }, { kilos: 70, reps: 12 }], 'kg'), '3 sets, best 80 kg × 9');
});
test('Bests and names of a shared workout', () => {
  const groups = [{ exercise: 'bench-press', sets: [{ kilos: 80, reps: 8, best: 'reps' }, { kilos: 90, reps: 3, best: 'weight' }] }, { exercise: 'made-up-lift', sets: [{ kilos: 1, reps: 1 }] }];
  assert.deepEqual(bestsOf(groups).map(({ exercise, kilos }) => [exercise, kilos]), [['bench-press', 90]]);
  assert.equal(exerciseName('made-up-lift'), 'Made up lift');
});
test('Invites are found in what people paste', () => {
  for (const text of ['HEPF9-7EQFY', 'hepf97eqfy', ' hepf9 7eqfy ', 'https://ad1cs.github.io/reps-camera-test/#join-HEPF9-7EQFY', 'Train with me on Reps. Open this link to join: https://x.y/#join-hepf9-7eqfy', 'My code is HEPF9-7EQFY, see you']) assert.equal(inviteCode(text), 'HEPF9-7EQFY', text);
  for (const text of ['', 'hello', 'HEPF9', 'https://x.y/', 'HEPF9-7EQFY-HEPF9-7EQFY']) assert.equal(inviteCode(text), null, text);
});
test('Three numbers say how a workout went', () => {
  const one = (exercise, ...sets) => [{ exercise, sets: sets.map(([kilos, reps, seconds = 0]) => ({ kilos, reps, seconds })) }];
  assert.deepEqual(statsOf(one('bench-press', [80, 8], [82.5, 6]), 'kg'), [['Heaviest set', '82.5 kg × 6'], ['Sets', '2'], ['Lifted', '1135 kg']]);
  assert.deepEqual(statsOf(one('push-up', [0, 12], [0, 15]), 'kg', 20), [['Most reps', '15'], ['Sets', '2'], ['Time', '20 min']]);
  assert.deepEqual(statsOf(one('push-up', [0, 12]), 'kg'), [['Most reps', '12'], ['Sets', '1'], ['Reps', '12']]);
  assert.deepEqual(statsOf(one('plank', [0, 0, 60], [0, 0, 45]), 'kg'), [['Longest', '1:00'], ['Sets', '2'], ['Time', '1:45']]);
});
test('Small words', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 103, 111].map(place), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '103rd', '111th']);
  assert.deepEqual(places([{ score: 9 }, { score: 7 }, { score: 7 }, { score: 1 }]), [1, 2, 2, 4]);
  assert.deepEqual([10_000, 5 * 60_000, 3 * HOUR, 2 * DAY].map(time => ago(NOW - time, NOW)), ['now', '5 min', '3 h', '2 d']);
  assert.match(ago(NOW - 400 * DAY, NOW), /2025/);
  assert.deepEqual([0, 20 * HOUR, 5 * DAY].map(time => shortDay(NOW - time, NOW)).slice(0, 2), ['Today', 'Yesterday']);
  assert.match(shortDay(NOW - 5 * DAY, NOW), /25/);
  assert.equal(weeksInARow([NOW, NOW - 7 * DAY, NOW - 21 * DAY], NOW), 2);
});
