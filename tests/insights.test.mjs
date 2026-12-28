import test from 'node:test';
import assert from 'node:assert/strict';
import { COLOURS, colourOf } from '../colours.js';
import { Counter } from '../counter.js';
import { effort, oneRep, records, streak, tempo, tempoText, week } from '../insights.js';
import { EXERCISES, MUSCLES } from '../library.js';
import { load, perSide } from '../plates.js';

const DAY = 86_400_000, NOW = new Date(2026, 11, 30, 18).getTime(); // a Wednesday
let n = 0;
const make = (weight, reps, daysAgo = 0, more = {}) => ({ id: `s${n++}`, exercise: 'back-squat', movement: 'squat', weight, unit: 'kg', createdAt: NOW - daysAgo * DAY, reps: Array.from({ length: reps }, () => ({ start: 0, hard: 1, end: 2 })), ...more });
const paced = lifts => make(80, 0, 0, { reps: lifts.map(back => ({ start: 0, hard: 1, end: 2, range: 100, out: 2, back })) });

test('Plates add up to the weight', () => {
  assert.deepEqual(perSide(100, 'kg').plates, [25, 15]);
  assert.deepEqual(perSide(82.5, 'kg').plates, [25, 5, 1.25]);
  assert.deepEqual(perSide(225, 'lb').plates, [45, 45]);
  assert.deepEqual(perSide(20, 'kg'), { bar: 20, plates: [], rest: 0, light: false });
  assert.equal(perSide(15, 'kg').light, true);
  assert.equal(perSide(81, 'kg').rest, 1);
  for (const unit of ['kg', 'lb']) for (let weight = unit === 'kg' ? 20 : 45; weight < 300; weight += unit === 'kg' ? 2.5 : 5) {
    const { bar, plates, rest } = perSide(weight, unit);
    assert.ok(Math.abs(bar + 2 * plates.reduce((a, b) => a + b, 0) + rest - weight) < 0.01, `${weight} ${unit}`);
  }
});
test('Every exercise has a colour and a picture of its weight that can be drawn', () => {
  for (const muscle of Object.keys(MUSCLES)) assert.ok(COLOURS[colourOf({ muscle })], muscle);
  for (const item of [...EXERCISES, undefined]) for (const weight of [0, 1, 7.5, 20, 62.5, 180, 999]) for (const unit of ['kg', 'lb']) {
    const { svg, words } = load(item, weight, unit);
    assert.doesNotMatch(svg + words, /NaN|undefined|Infinity/, `${item?.id} ${weight}`);
  }
  assert.equal(load({ gear: 'Barbell' }, 20, 'kg').words, 'Just the bar');
  assert.equal(load({ gear: 'Barbell' }, 100, 'kg').words, '25 + 15 on each side');
});
test('How long a rep takes to go down and up is measured', () => {
  const counter = new Counter({ rest: 'high', swing: 15 });
  let time = 0;
  const put = value => counter.update(value, time += 33);
  for (let i = 0; i < 20; i++) put(170);
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i <= 60; i++) put(120 + 50 * Math.cos(i / 60 * Math.PI)); // 2 seconds
    for (let i = 0; i < 30; i++) put(70); // a pause, which is neither
    for (let i = 0; i <= 30; i++) put(120 - 50 * Math.cos(i / 30 * Math.PI)); // 1 second
    for (let i = 0; i < 12; i++) put(170);
  }
  assert.equal(counter.reps.length, 3);
  for (const rep of counter.reps) {
    assert.ok(Math.abs(rep.out - 2) < 0.2, `down ${rep.out}`);
    assert.ok(Math.abs(rep.back - 1) < 0.2, `up ${rep.back}`);
  }
});
test('Slowing down means the set was hard', () => {
  assert.equal(effort(paced([1, 1, 1, 1.05, 1])).level, 'easy');
  assert.equal(effort(paced([1, 1, 1.1, 1.25, 1.3])).level, 'solid');
  assert.equal(effort(paced([1, 1, 1.2, 1.7, 2])).level, 'hard');
  assert.equal(effort(paced([1, 2, 3])), null);
  assert.equal(effort(make(80, 8)), null, 'sets from before this was measured');
  assert.deepEqual(tempoText(paced([1, 1, 1])), { lower: '2.0 s', lift: '1.0 s' });
  assert.equal(tempo({ ...paced([1]), movement: 'curl' })[0].lift, 2, 'a curl starts by lifting');
});
test('Records', () => {
  const before = [make(80, 8, 9), make(85, 5, 5), make(80, 10, 2)];
  const kinds = set => records(set, [...before, set]).map(record => record.kind);
  assert.deepEqual(kinds(make(90, 3)), ['weight']);
  assert.deepEqual(kinds(make(80, 11)), ['reps']);
  assert.deepEqual(kinds(make(80, 10)), []);
  assert.deepEqual(kinds(make(85, 6)), ['reps']);
  assert.deepEqual(kinds(make(60, 5)), []);
  assert.deepEqual(records(make(80, 8), []), [], 'the first set is not a record');
  assert.deepEqual(kinds(make(198.5, 5, 0, { unit: 'lb' })), ['weight'], 'pounds are compared too');
  assert.equal(Math.round(oneRep(make(100, 5))), 113);
  assert.equal(oneRep(make(100, 20)), null);
});
test('The week and the streak', () => {
  const sets = [make(1, 1, 0), make(1, 1, 0), make(1, 1, 2), make(1, 1, 3), make(1, 1, 9), make(1, 1, 14), make(1, 1, 30)];
  assert.deepEqual(week(sets, NOW).map(day => day.length), [1, 0, 2, 0, 0, 0, 0]);
  assert.equal(streak(sets, NOW), 3);
  assert.equal(streak(sets.slice(3), NOW), 2, 'nothing yet this week');
  assert.equal(streak([], NOW), 0);
});
