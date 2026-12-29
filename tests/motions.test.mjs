import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EXERCISES } from '../library.js';
import { MOTIONS, POSES, fit, frameAt, position } from '../motions.js';
import { Skeleton, dot, length, lerp, norm, sub, add } from '../pose.js';

const data = fs.readFileSync(new URL('../figure.bin', import.meta.url)), size = data.readUInt32LE(0);
const skeleton = new Skeleton(JSON.parse(data.subarray(4, 4 + size).toString()));
const STEPS = 40, all = EXERCISES.map(({ id, gear }) => ({ id, gear, frames: Array.from({ length: STEPS + 1 }, (_, i) => frameAt(MOTIONS[id], i / STEPS, skeleton, i / STEPS * 0.42)) }));
/** Runs a check on every exercise and lists all that fail, instead of stopping at the first. */
const none = check => { const wrong = all.map(item => [item.id, check(item)]).filter(([, problem]) => problem); assert.deepEqual(wrong.map(([id, problem]) => `${id}: ${problem}`), []); };
const worst = (frames, value) => Math.max(...frames.map(value));
const angle = (a, b, c) => Math.acos(Math.max(-1, Math.min(1, dot(norm(sub(a, b)), norm(sub(c, b)))))) * 180 / Math.PI;
/** Distance from a point to a line between two points. */
const apart = (p, a, b) => { const d = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), d) / dot(d, d))); return length(sub(p, add(a, d, t))); };

const HOLDS = EXERCISES.filter(({ id }) => MOTIONS[id].holds).map(({ id }) => id);
test('Every exercise moves', () => {
  assert.deepEqual(EXERCISES.filter(({ id }) => !MOTIONS[id]).map(({ id }) => id), []);
  none(({ id, frames }) => { if (HOLDS.includes(id)) return false; const far = Math.max(...Object.keys(frames[0].points).filter(name => frames[0].points[name].length === 3).map(name => Math.max(...frames.map(frame => length(sub(frames[0].points[name], frame.points[name])))))); return far < 0.06 && `only ${far.toFixed(3)} m`; });
});
test('All numbers are real numbers', () => none(({ frames }) => frames.some(({ matrices, things }) => !matrices.every(Number.isFinite) || things.some(({ model }) => !model.every(Number.isFinite))) && 'not a number'));
test('Hands and feet reach where they should be', () => none(({ frames }) => { const miss = worst(frames, frame => frame.short); return miss > 0.02 && `${miss.toFixed(3)} m short`; }));
test('Nothing jumps from one moment to the next', () => none(({ id, frames }) => {
  // Running, throwing and jumping are simply faster.
  const fast = MOTIONS[id].cycle || MOTIONS[id].lasts ? 0.26 : 0.075, turned = fast > 0.1 ? 0.5 : 0.8;
  for (let i = 1; i < frames.length; i++) for (const name of ['elbowL', 'elbowR', 'kneeL', 'kneeR', 'gripL', 'gripR', 'ankleL', 'ankleR', 'head', 'hips', 'toeL', 'toeR']) {
    const far = length(sub(frames[i].points[name], frames[i - 1].points[name]));
    if (far > fast) return `${name} jumps ${far.toFixed(2)} m at ${(i / STEPS).toFixed(2)}`;
  }
  // Bones may turn quickly, but not flip over.
  for (let i = 1; i < frames.length; i++) for (let b = 0; b < skeleton.bones.length; b++) {
    const row = k => [0, 1, 2].map(r => frames[k].matrices[b * 12 + r * 4 + 0]);
    const other = k => [0, 1, 2].map(r => frames[k].matrices[b * 12 + r * 4 + 1]);
    if (dot(row(i), row(i - 1)) < turned || dot(other(i), other(i - 1)) < turned) return `${skeleton.bones[b]} flips at ${(i / STEPS).toFixed(2)}`;
  }
}));
test('Joints bend as far as people can', () => none(({ frames }) => {
  for (const { points: p } of frames) for (const s of ['L', 'R']) {
    const elbow = angle(p['shoulder' + s], p['elbow' + s], p['wrist' + s]), knee = angle(p['hip' + s], p['knee' + s], p['ankle' + s]);
    if (elbow < 28) return `elbow ${elbow.toFixed(0)}°`;
    if (knee < 38) return `knee ${knee.toFixed(0)}°`;
  }
}));
test('Feet stay above the floor', () => none(({ frames }) => { const low = Math.min(...frames.flatMap(({ points: p }) => ['toeL', 'toeR', 'heelL', 'heelR'].map(name => p[name][1]))); return low < -0.035 && `${low.toFixed(3)} m`; }));
test('Both hands stay on the bar', () => none(({ gear, frames, id }) => {
  if (!['Barbell', 'Smith machine'].includes(gear)) return false;
  if (id === 'zercher-squat') return false; // it rests on the elbows
  const wide = frames.map(({ points: p }) => length(sub(p.gripL, p.gripR))), change = Math.max(...wide) - Math.min(...wide);
  const tilt = worst(frames, ({ points: p }) => Math.abs(p.gripL[1] - p.gripR[1]));
  return (change > 0.03 && `grip changes by ${change.toFixed(3)} m`) || (tilt > 0.03 && 'the bar is not level');
}));
test('Bars and weights don’t pass through the head or the body', () => none(({ gear, frames, id }) => {
  // Exercises where one bar connects both hands.
  if (!['Barbell', 'Smith machine'].includes(gear) && !['lat-pulldown', 'wide-lat-pulldown', 'wide-cable-row', 'cable-reverse-curl', 'underhand-pulldown', 'straight-arm-pulldown', 'triceps-pushdown', 'reverse-pushdown', 'cable-curl', 'cable-upright-row', 'cable-front-raise', 'cable-shrug', 'lying-cable-extension', 'cable-preacher-curl', 'machine-preacher-curl', 'machine-curl'].includes(id)) return false;
  if (/^trap-bar|^zercher/.test(id)) return false; // you stand inside it, or hold it in your elbows
  for (const [i, { points: p, pose }] of frames.entries()) {
    if (pose.hands.L.empty || pose.hands.R.empty || pose.hands.L.open) continue;
    const middle = lerp(p.head, p.top, 0.55), far = apart(middle, p.gripL, p.gripR);
    if (far < 0.115) return `${far.toFixed(3)} m from the middle of the head at ${(i / STEPS).toFixed(2)}`;
    const spine = apart(lerp(p.gripL, p.gripR, 0.5), p.hips, p.neck);
    if (spine < 0.1) return `${spine.toFixed(3)} m from the spine at ${(i / STEPS).toFixed(2)}`;
  }
}));
test('The camera shows the whole movement', () => {
  for (const { id } of EXERCISES) {
    const camera = fit(MOTIONS[id], skeleton, 1);
    assert.ok(camera.zoom > 0.6 && camera.zoom < 3 && camera.at.every(Number.isFinite), `${id}: ${JSON.stringify(camera)}`);
  }
});

test('A rep plays smoothly, starts and ends at rest, and lowers more slowly than it lifts', () => {
  for (const lowers of [true, false]) for (const quick of [true, false]) {
    const steps = Array.from({ length: 1001 }, (_, i) => position(i / 1000 % 1, { lowers, quick }));
    assert.ok(Math.abs(steps[0].t) < 0.001 && Math.max(...steps.map(({ t }) => t)) > 0.999);
    steps.forEach(({ t }, i) => {
      assert.ok(t >= 0 && t <= 1, `${t}`);
      if (i) assert.ok(Math.abs(t - steps[i - 1].t) < 0.015, `jumps at ${i} from ${steps[i - 1].t} to ${t}`);
    });
    const spent = what => steps.filter(({ doing }) => doing === what).length;
    if (!quick) assert.ok(spent('lower') > spent('lift') * 1.3);
  }
});
test('The poses reach, stay in one piece and repeat without a jump', () => {
  for (const [name, motion] of Object.entries(POSES)) {
    let before = frameAt(motion, 0.999, skeleton);
    for (let i = 0; i < 200; i++) {
      const frame = frameAt(motion, i / 200, skeleton);
      assert.ok(frame.short < 0.02, `${name} ${i}`);
      for (const joint of ['gripL', 'gripR', 'kneeL', 'kneeR', 'head', 'hips']) assert.ok(length(sub(frame.points[joint], before.points[joint])) < 0.09, `${name} ${joint} jumps at ${i}`);
      before = frame;
    }
  }
  for (let i = 1; i <= 1000; i++) assert.ok(Math.abs(POSES.stand.turns(i / 1000 - 1e-9) - POSES.stand.turns((i - 1) / 1000)) < 3);
  assert.equal(Math.round(POSES.stand.turns(0.9999)), 360);
});
