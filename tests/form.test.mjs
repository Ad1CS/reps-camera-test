// Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISES, JOINTS, Coach, figure, measure } from '../form.js';

/** Turns the demo figure into the body points the tracking library would report, seen from `angle` degrees. */
function body(pose, { angle, noise = 0, hideFar = false, kneesIn = 0 }) {
  const world = [], visibility = [];
  const put = (name, point, side) => {
    const far = side < 0;
    const width = { shoulder: 0.18, elbow: 0.2, wrist: 0.2, hip: 0.1, knee: 0.14 - kneesIn, ankle: 0.14 }[name];
    const z = side * width, a = angle * Math.PI / 180, jitter = () => (Math.random() - 0.5) * 2 * noise;
    const index = JOINTS[name + (far ? 'R' : 'L')];
    world[index] = { x: point.x * Math.sin(a) + z * Math.cos(a) + jitter(), y: -point.y + jitter(), z: point.x * Math.cos(a) - z * Math.sin(a) + jitter() };
    visibility[index] = hideFar && far ? 0.1 : 0.95;
  };
  for (const side of [1, -1]) {
    for (const name of ['shoulder', 'elbow', 'wrist', 'hip']) put(name, pose[name], side);
    put('knee', side < 0 && pose.backKnee || pose.knee, side);
    put('ankle', side < 0 && pose.backAnkle || pose.ankle, side);
  }
  return [world, visibility];
}

function perform(id, { fault = null, reps = 4, seconds = 2.4, fps = 15, view = {}, coach = new Coach(id), start = 0 } = {}) {
  const options = { angle: EXERCISES[id].camera.angle, ...view };
  let time = start;
  const feed = down => { coach.update(measure(...body(figure(id, down, fault), options)), time); time += 1000 / fps; };
  for (let i = 0; i < fps; i++) feed(0);
  for (let r = 0; r < reps; r++) {
    for (let i = 0; i <= seconds * fps; i++) feed((1 - Math.cos(i / (seconds * fps) * Math.PI * 2)) / 2);
    for (let i = 0; i < fps / 3; i++) feed(0);
  }
  return { coach, summary: coach.summary(), time };
}

for (const id of Object.keys(EXERCISES)) {
  const { name, mistakes, checks } = EXERCISES[id];
  test(`${name}: correct form passes every check`, () => {
    const { summary, coach } = perform(id);
    assert.equal(summary.reps, 4);
    assert.equal(summary.good, 4, JSON.stringify(coach.reps));
  });
  test(`${name}: still right with shaky tracking and the far side hidden`, () => {
    for (let run = 0; run < 10; run++) {
      const { summary, coach } = perform(id, { view: { noise: 0.012, hideFar: EXERCISES[id].camera.angle === 90 } });
      assert.equal(summary.reps, 4);
      assert.ok(summary.good >= 3, JSON.stringify(coach.reps));
    }
  });
  test(`${name}: counts slow and quick reps at 12 checks a second`, () => {
    for (const seconds of [1.2, 5]) assert.equal(perform(id, { seconds, fps: 12 }).summary.reps, 4, `${seconds} s reps`);
  });
  for (const mistake of mistakes) {
    test(`${name}: "${mistake.title}" is ${mistake.unchecked ? 'described as not checkable' : 'caught'}`, () => {
      if (mistake.unchecked) return assert.match(mistake.fix, /can’t check/);
      assert.ok(checks.some(check => check.id === mistake.id));
      const { summary, coach } = perform(id, { fault: mistake.id });
      assert.equal(summary.reps, 4, 'faulty reps still count as reps');
      assert.ok(coach.reps.every(rep => rep.results[mistake.id] === false), JSON.stringify(coach.reps));
      for (const check of checks) if (check.id !== mistake.id) {
        assert.ok(coach.reps.every(rep => rep.results[check.id] !== false), `${check.id} was blamed too: ${JSON.stringify(coach.reps)}`);
      }
      assert.equal(summary.worst.id, mistake.id);
    });
  }
}

test('Squat: knees caving in is caught from the front, and not judged from the side', () => {
  assert.ok(perform('squat', { view: { angle: 0, kneesIn: 0.07 } }).coach.reps.every(rep => rep.results.knees === false));
  assert.ok(perform('squat', { view: { angle: 90, kneesIn: 0.07 } }).coach.reps.every(rep => rep.results.knees === null));
});

test('Standing still or walking about counts nothing', () => {
  const coach = new Coach('squat');
  for (let t = 0; t < 10_000; t += 66) coach.update(measure(...body(figure('squat', 0.12 * Math.abs(Math.sin(t / 300))), { angle: 45, noise: 0.01 })), t);
  assert.equal(coach.summary().reps, 0);
});

test('Leaving the picture halfway drops the unfinished rep, and counting goes on afterwards', () => {
  const coach = new Coach('squat');
  const first = perform('squat', { coach, reps: 1 });
  let time = first.time;
  for (let d = 0; d <= 1; d += 0.1) coach.update(measure(...body(figure('squat', d), { angle: 45 })), time += 66);
  for (let i = 0; i < 30; i++) coach.update(null, time += 66);
  assert.equal(coach.phase, 'waiting');
  perform('squat', { coach, reps: 2, start: time });
  assert.equal(coach.summary().reps, 3);
});

test('Push-up: standing up with straight arms is not the starting position', () => {
  const { coach } = perform('curl', { coach: new Coach('pushup'), reps: 2 });
  assert.equal(coach.summary().reps, 0);
});

test('A live warning always means that check fails for the rep', () => {
  for (const id of Object.keys(EXERCISES)) for (const { id: fault } of EXERCISES[id].mistakes) {
    const coach = new Coach(id);
    let warned = new Set(), time = 0;
    for (let r = 0; r < 6; r++) for (let i = 0; i < 40; i++) {
      const down = i < 32 ? (1 - Math.cos(i / 32 * Math.PI * 2)) / 2 : 0;
      const state = coach.update(measure(...body(figure(id, down, fault), { angle: EXERCISES[id].camera.angle, noise: 0.02 })), time += 66);
      state.faults.forEach(f => warned.add(f));
      if (state.rep) { for (const f of warned) assert.equal(state.rep.results[f], false, `${id} ${f}`); warned = new Set(); }
    }
    assert.ok(coach.reps.length >= 5, id);
  }
});
