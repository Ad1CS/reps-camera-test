// What good form looks like for each exercise: the demo figure's movement, the words, and the
// checks the camera coach makes. No browser code here, so all of it can be tested on its own.

const rad = degrees => degrees * Math.PI / 180;
const mix = (a, b, t) => a + (b - a) * t;

// ---------- The demo figure ----------
// Seen from the side, facing right. Metres, y up. `down` goes from 0 (start) to 1 (hardest point).

const LEG = 0.43, TORSO = 0.5, UPPER = 0.29, FORE = 0.27, FLOOR_TO_ANKLE = 0.08;

/** A point `length` away from `from`, `degrees` from straight up, positive leaning forward. */
const up = (from, degrees, length) => ({ x: from.x + Math.sin(rad(degrees)) * length, y: from.y + Math.cos(rad(degrees)) * length });

/** The middle joint of a two-part limb. `bend` picks the side it folds to. */
function middle(a, c, first, second, bend) {
  const dx = c.x - a.x, dy = c.y - a.y;
  const d = Math.min(Math.hypot(dx, dy), first + second - 1e-4) || 1e-4;
  const along = (first ** 2 - second ** 2 + d ** 2) / (2 * d);
  const out = Math.sqrt(Math.max(first ** 2 - along ** 2, 0)) * bend;
  const ux = dx / Math.hypot(dx, dy), uy = dy / Math.hypot(dx, dy);
  return { x: a.x + ux * along - uy * out, y: a.y + uy * along + ux * out };
}

/** A person standing on both feet: angles are how far each part leans from vertical. */
function standing({ shin = 0, thigh = 0, lean = 0 }) {
  const ankle = { x: 0, y: FLOOR_TO_ANKLE };
  const knee = up(ankle, shin, LEG);
  const hip = up(knee, -thigh, LEG);
  const shoulder = up(hip, lean, TORSO);
  return { ankle, knee, hip, shoulder };
}

function hang(body, upperArm = 0, elbowBend = 0) {
  const elbow = up(body.shoulder, 180 - upperArm, UPPER);
  const wrist = up(elbow, 180 - upperArm - elbowBend, FORE);
  return { ...body, elbow, wrist };
}

function reach(body, wrist, bend) {
  return { ...body, wrist, elbow: middle(body.shoulder, wrist, UPPER, FORE, bend) };
}

const FIGURES = {
  squat(down, fault) {
    const deep = fault === 'depth' ? 0.5 : 1;
    const body = standing({ shin: 26 * down * deep, thigh: 76 * down * deep, lean: mix(4, fault === 'chest' ? 66 : 38, down) });
    const bar = up(body.shoulder, -60, 0.07);
    return { ...reach(body, { x: bar.x + 0.03, y: bar.y - 0.02 }, 1), load: bar, loadType: 'plate' };
  },
  pushup(down, fault) {
    const ankle = { x: 0, y: 0.11 };
    const height = mix(0.585, fault === 'depth' ? 0.49 : 0.35, down);
    const length = LEG * 2 + TORSO;
    const tilt = 90 - Math.asin((height - ankle.y) / length) * 180 / Math.PI;
    const shoulder = up(ankle, tilt, length);
    const hip = up(ankle, tilt, LEG * 2);
    if (fault === 'line') hip.y -= 0.17;
    const knee = { x: mix(ankle.x, hip.x, 0.5), y: mix(ankle.y, hip.y, 0.5) };
    return reach({ ankle, knee, hip, shoulder, toes: true }, { x: 1.29, y: 0.03 }, -1);
  },
  curl(down, fault) {
    const body = standing({ lean: fault === 'lean' ? mix(0, -24, down) : 1 });
    return { ...hang(body, fault === 'elbow' ? mix(3, 58, down) : 4, mix(6, fault === 'top' ? 85 : 138, down)), loadType: 'dumbbell' };
  },
  press(down, fault) {
    const body = standing({ lean: fault === 'lean' ? mix(0, -25, down) : 0 });
    const elbow = mix(45, fault === 'lockout' ? 129 : 170, down);
    const distance = Math.sqrt(UPPER ** 2 + FORE ** 2 - 2 * UPPER * FORE * Math.cos(rad(elbow)));
    const wrist = up(body.shoulder, mix(38, 2, Math.min(down * 1.6, 1)), distance);
    return { ...reach(body, wrist, -1), loadType: 'dumbbell' };
  },
  lunge(down, fault) {
    const deep = fault === 'depth' ? 0.38 : 1;
    const ankle = { x: 0, y: FLOOR_TO_ANKLE }, backAnkle = { x: -0.8, y: 0.2 };
    const hip = { x: mix(-0.3, -0.42, down * deep), y: mix(0.88, 0.5, down * deep) };
    const body = {
      ankle, hip, backAnkle, backToes: true,
      knee: middle(hip, ankle, LEG, LEG, 1), backKnee: middle(hip, backAnkle, LEG, LEG, 1),
      shoulder: up(hip, mix(2, fault === 'chest' ? 48 : 6, down), TORSO),
    };
    return { ...hang(body, 0, 4), loadType: 'dumbbell' };
  },
  deadlift(down, fault) {
    const squatted = fault === 'hinge';
    const body = standing({
      shin: mix(0, squatted ? 34 : 12, down), thigh: mix(0, squatted ? 78 : 64, down), lean: mix(0, squatted ? 48 : 80, down),
    });
    const wrist = { x: mix(body.shoulder.x + 0.05, 0.16, down), y: body.shoulder.y - 0.553 };
    return { ...reach(body, wrist, 1), loadType: 'plate', round: fault === 'back' ? down : 0 };
  },
};

export function figure(exercise, down, fault = null) {
  return FIGURES[exercise](down, fault);
}

// ---------- Measuring a body ----------

export const JOINTS = {
  shoulderL: 11, shoulderR: 12, elbowL: 13, elbowR: 14, wristL: 15, wristR: 16,
  hipL: 23, hipR: 24, kneeL: 25, kneeR: 26, ankleL: 27, ankleR: 28,
};
const J = JOINTS;
const SEEN = 0.5;

const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
const length = v => Math.hypot(v[0], v[1], v[2]);
const between = (u, v) => {
  const cos = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (length(u) * length(v) || 1);
  return Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
};
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });

export const jointAngle = (a, b, c) => between(sub(a, b), sub(c, b));

/**
 * Turns body points (metres, y pointing down, from the tracking library) into the numbers the checks use.
 * Arms and legs are averaged over the sides that can be seen; from the side, one hides the other.
 */
export function measure(world, visibility) {
  const sides = [['L', 0], ['R', 0]].map(([side]) => {
    const at = name => world[J[name + side]];
    const seen = name => visibility[J[name + side]] >= SEEN;
    return {
      arm: seen('shoulder') && seen('elbow') && seen('wrist') ? jointAngle(at('shoulder'), at('elbow'), at('wrist')) : null,
      knee: seen('hip') && seen('knee') && seen('ankle') ? jointAngle(at('hip'), at('knee'), at('ankle')) : null,
      hip: seen('shoulder') && seen('hip') && seen('knee') ? jointAngle(at('shoulder'), at('hip'), at('knee')) : null,
      line: seen('shoulder') && seen('hip') && seen('ankle') ? jointAngle(at('shoulder'), at('hip'), at('ankle')) : null,
      upperArm: seen('hip') && seen('shoulder') && seen('elbow') ? jointAngle(at('hip'), at('shoulder'), at('elbow')) : null,
    };
  });
  const values = key => sides.map(side => side[key]).filter(value => value !== null);
  const mean = key => { const v = values(key); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

  const shoulders = mid(world[J.shoulderL], world[J.shoulderR]);
  const hips = mid(world[J.hipL], world[J.hipR]);
  const across = sub(world[J.shoulderL], world[J.shoulderR]);
  const width = (a, b) => Math.hypot(world[a].x - world[b].x, world[a].z - world[b].z);
  const allSeen = names => names.every(name => visibility[J[name]] >= SEEN);
  return {
    elbow: mean('arm'),
    knee: mean('knee'),
    straightestKnee: values('knee').length ? Math.max(...values('knee')) : null,
    hip: mean('hip'),
    line: mean('line'),
    upperArm: mean('upperArm'),
    lean: between(sub(shoulders, hips), [0, -1, 0]),
    /** 1 when facing the camera, 0 when side-on. */
    facing: Math.abs(across[0]) / (Math.hypot(across[0], across[2]) || 1),
    /** How far the wrists are above the shoulders, in metres. */
    wristUp: wristUp(world, visibility),
    /** How far one foot is in front of the other, in metres. Feet simply being wide apart don't count. */
    split: allSeen(['ankleL', 'ankleR']) ? splitStance(world) : null,
    kneeGap: allSeen(['kneeL', 'kneeR', 'ankleL', 'ankleR']) ? width(J.kneeL, J.kneeR) / Math.max(width(J.ankleL, J.ankleR), 0.05) : null,
  };
}

function splitStance(world) {
  const hip = sub(world[J.hipL], world[J.hipR]), feet = sub(world[J.ankleL], world[J.ankleR]);
  const size = Math.hypot(hip[0], hip[2]) || 1;
  return Math.abs(feet[0] * hip[2] - feet[2] * hip[0]) / size;
}

function wristUp(world, visibility) {
  const heights = ['L', 'R'].filter(side => visibility[J['wrist' + side]] >= SEEN && visibility[J['shoulder' + side]] >= SEEN)
    .map(side => world[J['shoulder' + side]].y - world[J['wrist' + side]].y);
  return heights.length ? heights.reduce((a, b) => a + b, 0) / heights.length : null;
}

// ---------- The exercises ----------
// `effort` goes from about 180 at rest down towards the hardest point, so every exercise counts the same way.
//   rest: at or above this you are in the starting position
//   begin: below this a rep has started
//   goal: reach this for full movement (drives the depth bar)
// All limits are what the tracker reports, not true angles: it reads a straight arm (175°) as about 160°
// and a fully bent one (42°) as about 75°.
// A check returns true (good), false (needs work) or null (can't be judged from this camera angle).

const FAULT_MS = 250;
const at = (rep, key) => rep.hardest[key];
/** True when a problem lasted long enough to be real and not a tracking wobble. */
const lasted = (rep, bad, ms = FAULT_MS) => {
  let since = null;
  for (const frame of rep.frames) {
    if (!bad(frame)) since = null;
    else if (since === null) since = frame.time;
    else if (frame.time - since >= ms) return true;
  }
  return false;
};

export const EXERCISES = {
  squat: {
    name: 'Squat',
    works: 'Thighs and glutes',
    needs: ['hip', 'knee', 'ankle'],
    camera: { angle: 45, text: 'Place the phone at hip height, 2 to 3 metres away. Turn so it sees you at an angle, halfway between front and side.' },
    start: 'Stand tall, feet shoulder width apart',
    effort: m => m.knee, rest: 152, begin: 138, goal: 105, target: { joint: 'knee', label: 'Knee' },
    steps: [
      'Stand with your feet shoulder width apart, toes turned out slightly.',
      'Take a breath, tighten your stomach and sit your hips down and back.',
      'Go down until your thighs are level with the floor. Keep your heels down.',
      'Push the floor away and stand up tall.',
    ],
    checks: [
      { id: 'depth', label: 'Thighs level', cue: 'Go lower', test: rep => at(rep, 'knee') <= 108 },
      { id: 'chest', label: 'Chest up', cue: 'Lift your chest', test: rep => !lasted(rep, f => f.lean > 48), live: m => m.lean <= 48 },
      { id: 'knees', label: 'Knees over toes', cue: 'Push your knees out',
        test: rep => rep.hardest.facing < 0.5 || rep.hardest.kneeGap === null ? null : !lasted(rep, f => f.kneeGap !== null && f.kneeGap < 0.75) },
    ],
    mistakes: [
      { id: 'depth', title: 'Stopping too high', fix: 'Lower the weight and go down until your thighs are level.' },
      { id: 'chest', title: 'Chest falls forward', fix: 'Look straight ahead and keep the bar over the middle of your feet.' },
    ],
  },
  pushup: {
    name: 'Push-up',
    works: 'Chest, shoulders and triceps',
    needs: ['shoulder', 'elbow', 'wrist', 'hip'],
    camera: { angle: 90, text: 'Put the phone on the floor, leaning upright, 2 metres away. Turn side-on so it sees you from head to feet.' },
    start: 'Hold the top of a push-up',
    effort: m => m.elbow, rest: 142, begin: 136, goal: 100, target: { joint: 'elbow', label: 'Elbow' },
    ready: m => m.lean > 50,
    steps: [
      'Put your hands under your shoulders, a little wider than your body.',
      'Make one straight line from your head to your heels. Squeeze your glutes.',
      'Lower your chest until your elbows bend to a right angle.',
      'Push back up until your arms are straight.',
    ],
    checks: [
      { id: 'depth', label: 'Chest low', cue: 'Go lower', test: rep => at(rep, 'elbow') <= 105 },
      { id: 'line', label: 'Body straight', cue: 'Keep your body straight',
        test: rep => rep.hardest.line === null ? null : !lasted(rep, f => f.line !== null && f.line < 160), live: m => m.line === null || m.line >= 160 },
    ],
    mistakes: [
      { id: 'line', title: 'Hips sag', fix: 'Squeeze your glutes and stomach. If you can’t hold it, put your knees down.' },
      { id: 'depth', title: 'Only going halfway', fix: 'Do fewer, or raise your hands onto a bench, and go all the way down.' },
    ],
  },
  curl: {
    name: 'Bicep curl',
    works: 'Front of the upper arms',
    needs: ['shoulder', 'elbow', 'wrist', 'hip'],
    camera: { angle: 45, text: 'Place the phone at chest height, 2 metres away. Turn so it sees you at an angle and both elbows are visible.' },
    start: 'Stand tall, arms straight down',
    effort: m => m.elbow, rest: 142, begin: 125, goal: 85, target: { joint: 'elbow', label: 'Elbow' },
    steps: [
      'Stand tall with your arms straight and palms facing forward.',
      'Pin your elbows to your sides.',
      'Bend your elbows and bring the weight up to your shoulders.',
      'Lower it slowly until your arms are straight again.',
    ],
    checks: [
      { id: 'top', label: 'Full bend', cue: 'Curl all the way up', test: rep => at(rep, 'elbow') <= 90 },
      { id: 'elbow', label: 'Elbows still', cue: 'Keep your elbows at your sides', test: rep => !lasted(rep, f => f.upperArm > 44), live: m => m.upperArm === null || m.upperArm <= 44 },
      { id: 'lean', label: 'No swinging', cue: 'Stop leaning back', test: rep => !lasted(rep, f => f.lean > 16), live: m => m.lean <= 16 },
    ],
    mistakes: [
      { id: 'lean', title: 'Swinging your back', fix: 'Use a lighter weight. Only your forearms should move.' },
      { id: 'elbow', title: 'Elbows drift forward', fix: 'Imagine holding a towel between each elbow and your side.' },
    ],
  },
  press: {
    name: 'Shoulder press',
    works: 'Shoulders and triceps',
    needs: ['shoulder', 'elbow', 'wrist', 'hip'],
    camera: { angle: 45, text: 'Place the phone at chest height, 2 to 3 metres away. Leave space above you so it still sees your hands overhead.' },
    start: 'Hold the weight at your shoulders',
    // Counted by how high the hands are: overhead, the arms often cover the face and the elbow angle gets shaky.
    effort: m => m.wristUp === null ? null : 100 - 200 * m.wristUp, rest: 62, begin: 54, goal: 36, target: { joint: 'elbow', label: 'Elbow' },
    ready: m => m.wristUp > -0.15,
    steps: [
      'Hold the weight at shoulder height, hands just wider than your shoulders.',
      'Squeeze your glutes and stomach so your back stays still.',
      'Press straight up until your arms are straight, with the weight above your head.',
      'Lower it back to your shoulders with control.',
    ],
    checks: [
      { id: 'lockout', label: 'Arms straight', cue: 'Press all the way up', test: rep => at(rep, 'elbow') >= 135 },
      { id: 'lean', label: 'Back still', cue: 'Stop leaning back', test: rep => !lasted(rep, f => f.lean > 16), live: m => m.lean <= 16 },
    ],
    mistakes: [
      { id: 'lean', title: 'Leaning back', fix: 'Squeeze your glutes and pull your ribs down. Use less weight if it keeps happening.' },
      { id: 'lockout', title: 'Stopping short', fix: 'Finish with straight arms and your ears between your biceps.' },
    ],
  },
  lunge: {
    name: 'Lunge',
    works: 'Thighs, glutes and balance',
    needs: ['hip', 'knee', 'ankle'],
    camera: { angle: 90, text: 'Place the phone at hip height, 2 to 3 metres away. Turn side-on so it sees both legs.' },
    start: 'Stand tall, side-on to the phone',
    effort: m => m.knee, rest: 146, begin: 132, goal: 105, target: { joint: 'knee', label: 'Front knee' },
    steps: [
      'Take a long step, so both knees have room to bend.',
      'Lower straight down until both knees are bent to about a right angle.',
      'Keep your body upright and your front heel on the floor.',
      'Push through your front foot to come back up.',
    ],
    checks: [
      { id: 'depth', label: 'Both knees bent', cue: 'Go lower', test: rep => at(rep, 'straightestKnee') <= 110 },
      { id: 'chest', label: 'Body upright', cue: 'Stay upright', test: rep => !lasted(rep, f => f.lean > 28), live: m => m.lean <= 28 },
    ],
    mistakes: [
      { id: 'depth', title: 'Not low enough', fix: 'Lower your back knee until it’s just above the floor.' },
      { id: 'chest', title: 'Leaning over', fix: 'Drop straight down, as if you were in a lift, instead of moving forward.' },
    ],
  },
  deadlift: {
    name: 'Deadlift',
    works: 'Back of the legs, glutes and back',
    needs: ['shoulder', 'hip', 'knee', 'ankle'],
    camera: { angle: 90, text: 'Place the phone at hip height, 2 to 3 metres away. Turn side-on so it sees you from head to feet.' },
    start: 'Stand tall, holding the weight',
    startsLow: true,
    effort: m => m.hip, rest: 150, begin: 135, goal: 95, target: { joint: 'hip', label: 'Hip' },
    steps: [
      'Stand with the bar over the middle of your feet, touching your shins.',
      'Push your hips back and grip the bar. Keep your back flat and arms straight.',
      'Push the floor away and keep the bar close to your legs.',
      'Finish standing tall. Don’t lean back.',
    ],
    checks: [
      { id: 'reach', label: 'Down to the bar', cue: 'Bend further at the hips', test: rep => at(rep, 'hip') <= 105 },
      { id: 'hinge', label: 'Hips back', cue: 'Push your hips back, not down', test: rep => !lasted(rep, f => f.knee !== null && f.knee < 92), live: m => m.knee === null || m.knee >= 92 },
    ],
    note: 'The camera can’t see whether your back is rounded. Film yourself from the side or ask someone to watch, and start light. Big plates can also hide your knees, so “Hips back” may be missed.',
    mistakes: [
      { id: 'back', title: 'Rounded back', fix: 'Lift your chest and tighten your stomach before the bar moves. The camera can’t check this one.', unchecked: true },
      { id: 'hinge', title: 'Squatting it up', fix: 'Start with your hips higher than your knees and push them back.' },
    ],
  },
};

// ---------- Following a set ----------

const SMOOTH_MS = 90;
const READY_MS = 400;
const SHORTEST_REP_MS = 350;
const LOST_MS = 1200;

/**
 * Follows one exercise from frame to frame. Feed it `update(measurements, time)`; it returns
 * { phase, progress, faults, rep } where `rep` is set on the frame a rep is finished.
 */
export class Coach {
  constructor(id) {
    this.exercise = EXERCISES[id];
    this.reps = [];
    this.phase = 'waiting';
    this.smooth = null;
    this.readySince = null;
    this.lastSeen = null;
    this.rep = null;
  }

  update(raw, time) {
    const { exercise } = this;
    const effortSeen = raw && exercise.effort(raw) !== null && Number.isFinite(exercise.effort(raw))
      && raw[exercise.target.joint] !== null;
    if (!effortSeen) {
      // A short dropout is normal; a long one means the person left, so an unfinished rep is dropped.
      if (this.lastSeen === null || time - this.lastSeen > LOST_MS) {
        this.phase = 'waiting';
        this.rep = null;
        this.readySince = null;
        this.smooth = null;
      }
      return { phase: this.phase, progress: 0, faults: [], seen: false };
    }
    const m = this.#smoothed(raw, time);
    this.lastSeen = time;
    const effort = exercise.effort(m);
    const progress = Math.max(0, Math.min(1, (exercise.rest - effort) / (exercise.rest - exercise.goal)));
    let finished = null;

    if (this.phase === 'waiting') {
      const ready = effort >= exercise.rest && (exercise.ready?.(m) ?? true);
      // A deadlift starts at the bottom, holding the bar.
      const low = exercise.startsLow && effort < exercise.begin;
      if (!low) this.lowSince = null;
      else if ((this.lowSince ??= time) <= time - READY_MS) {
        this.phase = 'moving';
        this.rep = { started: this.lowSince, hardestAt: time, frames: [], hardest: m, least: effort };
      }
      if (!ready) this.readySince = null;
      else if ((this.readySince ??= time) <= time - READY_MS) this.phase = 'rest';
    } else if (this.phase === 'rest') {
      if (effort < exercise.begin) {
        this.phase = 'moving';
        this.rep = { started: time, hardestAt: time, frames: [], hardest: m, least: effort };
      }
    }
    if (this.phase === 'moving') {
      this.rep.frames.push({ ...m, time });
      if (effort < this.rep.least) {
        this.rep.least = effort;
        this.rep.hardest = m;
        this.rep.hardestAt = time;
      }
      if (effort >= exercise.rest) {
        this.phase = 'rest';
        if (time - this.rep.started >= SHORTEST_REP_MS) {
          finished = { ...this.#judge(this.rep), start: this.rep.started, hard: this.rep.hardestAt, end: time };
          this.reps.push(finished);
        }
        this.rep = null;
      }
    }
    const faults = this.phase === 'moving' ? this.#liveFaults(m, time) : [];
    return { phase: this.phase, progress, faults, rep: finished, seen: true, value: m[exercise.target.joint] };
  }

  /** Problems happening right now. Same rule as the final verdict, so a warning always means a failed check. */
  #liveFaults(m, time) {
    const since = (this.rep.faultSince ??= {});
    return this.exercise.checks.filter(check => {
      if (!check.live || check.live(m)) return void delete since[check.id];
      return time - (since[check.id] ??= time) >= FAULT_MS;
    }).map(check => check.id);
  }

  #judge(rep) {
    const results = Object.fromEntries(this.exercise.checks.map(check => [check.id, check.test(rep)]));
    const failed = this.exercise.checks.find(check => results[check.id] === false);
    return { results, good: !failed, cue: failed?.cue ?? null, angle: Math.round(rep.hardest[this.exercise.target.joint]) };
  }

  #smoothed(raw, time) {
    if (!this.smooth) return (this.smooth = { ...raw });
    const weight = 1 - Math.exp(-(time - this.lastSeen) / SMOOTH_MS);
    for (const key of Object.keys(raw)) {
      const before = this.smooth[key];
      this.smooth[key] = raw[key] === null || before === null ? raw[key] : before + (raw[key] - before) * weight;
    }
    return { ...this.smooth };
  }

  summary() {
    const { exercise, reps } = this;
    const checks = exercise.checks.map(check => {
      const judged = reps.filter(rep => rep.results[check.id] !== null);
      return { ...check, judged: judged.length, good: judged.filter(rep => rep.results[check.id]).length };
    });
    const worst = checks.filter(check => check.judged && check.good < check.judged)
      .sort((a, b) => a.good / a.judged - b.good / b.judged)[0] ?? null;
    return { reps: reps.length, good: reps.filter(rep => rep.good).length, checks, worst };
  }
}
