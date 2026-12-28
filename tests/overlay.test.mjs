import test from 'node:test';
import assert from 'node:assert/strict';
import { drawOverlay, duration, stateAt } from '../overlay.js';
import { clock, convert, count, formatWeight, parseWeight, stepWeight } from '../settings.js';

const set = { exercise: 'back-squat', weight: 80, unit: 'kg', trim: { start: 1, end: 12 }, reps: [{ start: 2, hard: 3, end: 4 }, { start: 5, hard: 6, end: 7 }, { start: 8, hard: 9, end: 10 }] };

test('The count changes exactly when a rep ends', () => {
  assert.equal(stateAt(set, 3.999).count, 0);
  assert.equal(stateAt(set, 4).count, 1);
  assert.equal(stateAt(set, 6.99).count, 1);
  assert.equal(stateAt(set, 10).count, 3);
});
test('The current rep fills from start to end', () => {
  assert.equal(stateAt(set, 1.5).progress, 0);
  assert.equal(stateAt(set, 6).progress, 0.5);
  assert.equal(stateAt(set, 11).progress, 0);
});
test('Set time starts with the first rep and stops with the last', () => {
  assert.equal(duration(set), 8);
  assert.deepEqual([0, 2, 5, 10, 12].map(t => stateAt(set, t).elapsed), [0, 0, 3, 8, 8]);
  assert.equal(duration({ ...set, reps: [] }), 0);
});
test('Drawing works for every moment, size and an empty or unknown set', () => {
  const calls = [];
  const ctx = new Proxy({}, { get: (t, k) => k === 'measureText' ? text => ({ width: text.length * 20 }) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : t[k] ?? ((...a) => { calls.push([k, ...a]); }), set: (t, k, v) => { t[k] = v; return true; } });
  for (const s of [set, { ...set, reps: [] }, { ...set, exercise: null, weight: 0 }, { ...set, reps: Array.from({ length: 60 }, (_, i) => ({ start: i, end: i + 0.9 })) }])
    for (const [w, h] of [[1080, 1920], [1920, 1080], [720, 720]]) for (let t = 0; t < 13; t += 0.21) drawOverlay(ctx, w, h, s, t);
  assert.ok(calls.every(call => call.slice(1).every(v => typeof v !== 'number' || Number.isFinite(v))));
  assert.ok(calls.some(call => call[0] === 'fillText' && call[1] === '80 kg'));
  assert.ok(calls.some(call => call[0] === 'fillText' && call[1] === 'Bodyweight'));
});
test('Weights', () => {
  assert.deepEqual(['80', '82.5', '82,5', ' 60 ', '', 'abc', '-5', '1000', '1.2.3'].map(parseWeight), [80, 82.5, 82.5, 60, 0, null, null, null, null]);
  assert.equal(stepWeight(80, 1, 'kg'), 82.5);
  assert.equal(stepWeight(1, -1, 'lb'), 0);
  assert.equal(formatWeight(0, 'kg'), 'Bodyweight');
  assert.equal(Math.round(convert(100, 'kg', 'lb')), 220);
  assert.equal(Math.round(convert(convert(100, 'kg', 'lb'), 'lb', 'kg')), 100);
});
test('Times and counts', () => {
  assert.deepEqual([7.9, 65, -1, NaN].map(clock), ['0:07', '1:05', '0:00', '0:00']);
  assert.deepEqual([count(1, 'rep'), count(3, 'rep')], ['1 rep', '3 reps']);
});
