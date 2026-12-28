import test from 'node:test';
import assert from 'node:assert/strict';
import { addRep, defaultTrim, heaviest, moveTrim, removeRep, totals, weekStart } from '../edit.js';

const reps = [{ start: 2, hard: 3, end: 4 }, { start: 6, hard: 7, end: 8 }];
const ordered = list => list.every((rep, i) => rep.start < rep.end && (!i || rep.start >= list[i - 1].end));

test('Adding a rep anywhere keeps reps in order without overlaps', () => {
  for (let t = 0.3; t < 12; t += 0.17) {
    const result = addRep(reps, t);
    assert.ok(ordered(result), `${t}: ${JSON.stringify(result)}`);
    assert.ok(result.length === 3 || result === reps);
  }
  assert.equal(addRep(reps, 4.1).length, 2, 'not twice in the same spot');
  assert.equal(addRep([], 5).length, 1);
});
test('Removing a rep', () => assert.deepEqual(removeRep(reps, 0), [reps[1]]));
test('Trimming', () => {
  assert.deepEqual(defaultTrim(reps, 20), { start: 0.5, end: 9.8 });
  assert.deepEqual(defaultTrim(reps, 9), { start: 0.5, end: 9 });
  assert.deepEqual(defaultTrim([], 9), { start: 0, end: 9 });
  const trim = { start: 2, end: 8 };
  assert.equal(moveTrim(trim, 'start', -4, 10).start, 0);
  assert.equal(moveTrim(trim, 'start', 9, 10).start, 7);
  assert.equal(moveTrim(trim, 'end', 1, 10).end, 3);
  assert.equal(moveTrim(trim, 'end', 40, 10).end, 10);
});
test('Weeks start on Monday', () => {
  assert.equal(new Date(weekStart(new Date(2026, 11, 28, 15))).getDate(), 28); // a Monday
  assert.equal(new Date(weekStart(new Date(2027, 0, 3, 23))).getDate(), 28);   // the Sunday after
});
test('Totals and heaviest sets, across units', () => {
  const make = (exercise, weight, unit, n) => ({ exercise, weight, unit, reps: Array(n).fill(reps[0]) });
  const sets = [make('squat', 100, 'kg', 5), make('squat', 225, 'lb', 3), make('squat', 100, 'kg', 8), make('curl', 0, 'kg', 9), make(null, 500, 'kg', 1)];
  assert.deepEqual(totals(sets.slice(0, 1), 'kg'), { sets: 1, reps: 5, volume: 500 });
  assert.deepEqual(totals([make('squat', 100, 'lb', 10)], 'kg').volume, 454);
  assert.deepEqual(heaviest(sets), [sets[1]]);
  assert.deepEqual(heaviest([sets[0], sets[2]]), [sets[2]]);
});
