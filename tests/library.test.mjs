import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EXERCISES, GEAR, MUSCLES, exercise, search, withMovement } from '../library.js';
import { MOVEMENTS, filming } from '../movements.js';
import { BODY } from '../body-map.js';
import { TEMPLATES } from '../templates.js';
import { POSES } from './mannequin.mjs';

test('Every exercise is complete', () => {
  assert.ok(EXERCISES.length >= 320);
  assert.equal(new Set(EXERCISES.map(item => item.id)).size, EXERCISES.length);
  assert.equal(new Set(EXERCISES.map(item => item.name)).size, EXERCISES.length);
  for (const item of EXERCISES) {
    assert.ok(MOVEMENTS[item.movement], `${item.id}: movement`);
    for (const muscle of [item.muscle, ...item.others]) assert.ok(MUSCLES[muscle] && (BODY.front[muscle] || BODY.back[muscle]), `${item.id}: ${muscle}`);
    assert.ok(GEAR.includes(item.gear), `${item.id}: ${item.gear}`);
    assert.ok(item.steps.length >= 3 && item.steps.every(step => /^[A-Z].*[.]$/.test(step) && step.length < 95), `${item.id}: steps`);
    if (item.art !== '-') for (const step of [1, 2]) assert.ok(fs.existsSync(new URL(`../img/${item.art}-${step}.svg`, import.meta.url)), `${item.id}: drawing ${step}`);
  }
});
test('Every movement is complete, used, and can be recognised', () => {
  for (const [id, movement] of Object.entries(MOVEMENTS)) {
    assert.ok(withMovement(id).length, `${id} has no exercise`);
    assert.ok(movement.avoid.length && movement.needs.length, id);
    const counted = !movement.timed && !movement.blind;
    if (counted) assert.ok(movement.checks.length && POSES[id], `${id} has no checks or no test pose`);
    else assert.ok(!movement.signal, `${id} isn't counted`);
    if (movement.timed && !movement.blind) assert.ok(movement.hold, `${id} doesn't say when the clock runs`);
    assert.equal(TEMPLATES.some(([name]) => name === id), counted && !movement.manual, `${id}: template`);
    assert.match(filming(id), /^Put the phone .* to your side|in front of you/);
  }
});
test('No drawing is left over', () => {
  const used = new Set(EXERCISES.flatMap(item => [1, 2].map(step => `${item.art}-${step}.svg`)));
  assert.deepEqual(fs.readdirSync(new URL('../img/', import.meta.url)).filter(name => name.endsWith('.svg') && !used.has(name)), []);
});
test('The exercises people ask for are there', () => {
  for (const [typed, id] of [['leg press', 'leg-press'], ['leg curl', 'lying-leg-curl'], ['preacher curl', 'preacher-curl'], ['chest flies', 'dumbbell-fly'], ['cable fly', 'cable-crossover'], ['pec deck', 'pec-deck'], ['lat pulldown', 'lat-pulldown'], ['rdl', 'romanian-deadlift'], ['dumbell curl', 'dumbbell-curl'], ['hip thrust', 'hip-thrust'], ['pushups', 'push-up'], ['butterfly', 'pec-deck'], ['calves', 'standing-calf-raise'], ['triceps rope', 'rope-pushdown'], ['face pull', 'face-pull']])
    assert.ok(search(typed).slice(0, 6).some(item => item.id === id), `${typed}: ${search(typed).slice(0, 6).map(item => item.id)}`);
  assert.ok(search('', { muscle: 'chest' }).every(item => item.muscle === 'chest'));
  assert.ok(search('', { gear: 'Cable' }).length > 20);
  assert.deepEqual(search('zzz'), []);
});
test('Sets saved before the library existed still have an exercise', () => {
  for (const old of ['squat', 'pushup', 'curl', 'press', 'lunge', 'deadlift']) assert.ok(exercise(old), old);
  assert.equal(exercise(null), null);
});
