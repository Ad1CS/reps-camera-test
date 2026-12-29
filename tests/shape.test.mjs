import test from 'node:test';
import assert from 'node:assert/strict';
import { layout, measureOf, shortName } from '../shape.js';
import { toGroups } from '../friends-data.js';
import { EXERCISES, exercise } from '../library.js';

const set = (kilos, reps, more = {}) => ({ kilos, reps, seconds: 0, ...more }), near = (a, b, words) => assert.ok(Math.abs(a - b) < 1e-9, `${words ?? ''} ${a} ${b}`);

test('One line for every rep, in order, and never outside', () => {
  const { bars, labels } = layout([{ exercise: 'back-squat', top: 100, sets: [set(80, 8), set(100, 3, { best: 'weight' })] }, { exercise: 'leg-press', top: 200, sets: [set(160, 12)] }]);
  assert.equal(bars.length, 23);
  assert.deepEqual([bars.filter(bar => bar.kind === 'best').length, labels.map(({ exercise }) => exercise)], [3, ['back-squat', 'leg-press']]);
  for (let i = 1; i < bars.length; i++) assert.ok(bars[i].x >= bars[i - 1].x + bars[i - 1].width - 1e-9, `line ${i} covers the one before`);
  assert.ok(bars.at(-1).x + bars.at(-1).width <= 1);
});
test('Taller means closer to the most you have ever done', () => {
  const heights = (sets, top) => layout([{ exercise: 'back-squat', top, sets }]).bars.map(({ height }) => height);
  near(heights([set(100, 1)], 100)[0], 1);
  near(heights([set(80, 1)], 100)[0], 0.5);
  near(heights([set(20, 1)], 100)[0], 0.1, 'a warm-up can still be seen');
  near(heights([set(90, 1)], 0)[0], 1, 'from a friend without the number');
  near(heights([set(0, 5)], 10)[0], 0.5, 'reps without weight');
  near(heights([set(0, 0, { seconds: 30 })], 60)[0], 0.5, 'a hold');
  assert.deepEqual([[set(20, 5), set(0, 9)], [set(0, 0, { seconds: 9 })], [set(0, 5)]].map(measureOf), ['kilos', 'seconds', 'reps']);
});
test('Huge workouts still fit, as blocks instead of lines', () => {
  const groups = Array.from({ length: 40 }, (_, i) => ({ exercise: `exercise-${i}`, top: 50, sets: Array.from({ length: 12 }, () => set(50, 500)) })), { bars, labels } = layout(groups);
  assert.equal(bars.length, 480);
  assert.equal(labels.length, 40);
  assert.ok(bars.every(bar => bar.width > 0 && bar.x >= 0 && bar.x + bar.width <= 1.0001));
  assert.deepEqual(layout([]), { bars: [], labels: [] });
});
test('A short workout keeps thin lines instead of a few giant blocks', () => {
  const { bars } = layout([{ exercise: 'back-squat', top: 100, sets: [set(100, 2)] }]);
  assert.ok(bars[0].width * 350 < 6);
});
test('Short names keep what matters', () => {
  assert.deepEqual(['back-squat', 'incline-dumbbell-press', 'romanian-deadlift', 'something-new'].map(shortName), ['Squat', 'Incline press', 'Romanian deadlift', 'Something new']);
  for (const { id } of EXERCISES) assert.ok(shortName(id).length > 2, id);
});
test('The most ever done counts older workouts, but not later ones', () => {
  const at = (days, weight, reps = 5) => ({ id: `d${days}`, exercise: 'back-squat', movement: exercise('back-squat').movement, weight, unit: 'kg', createdAt: 1e12 + days * 864e5, video: false, reps: Array.from({ length: reps }, () => ({ manual: true })) });
  const all = [at(0, 120), at(3, 100), at(9, 150)];
  assert.equal(toGroups([all[1]], all)[0].top, 120);
  assert.equal(toGroups([all[2]], all)[0].top, 150);
});
