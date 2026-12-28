// Works out which exercise is being done and counts its reps. No browser code, so it can be tested on its own.
//
// Every exercise has its own rep counter running from the start. When a counter finishes a rep, the movement
// in that rep is scored against all exercises; the counter's exercise wins only if it clearly fits best.
// That way no rep is lost while the exercise is still unknown, and unclear movements stay unknown.
import { EXERCISES, Coach } from './form.js';

export const IDS = Object.keys(EXERCISES);
const SURE = 0.6;     // lowest score that counts as a match
const MARGIN = 0.15;  // how far ahead of the runner-up it has to be
const MAX_REP_MS = 15_000;

/** 0 at `from`, 1 at `to`, straight line between. Works in both directions. */
const ramp = (value, from, to) => Math.max(0, Math.min(1, (value - from) / (to - from)));

/** The low and high end of a measurement, ignoring the wildest tenth on each side. */
function ends(frames, key) {
  const values = frames.map(frame => frame[key]).filter(value => value !== null && value !== undefined).sort((a, b) => a - b);
  if (values.length < 3) return null;
  return { low: values[Math.floor((values.length - 1) * 0.1)], high: values[Math.ceil((values.length - 1) * 0.9)] };
}

/** How well a stretch of movement fits each exercise, 0 to 1. Each is only as good as its weakest sign. */
export function score(frames) {
  const none = { low: 0, high: 0 };
  const knee = ends(frames, 'knee'), hip = ends(frames, 'hip'), elbow = ends(frames, 'elbow');
  const upperArm = ends(frames, 'upperArm') ?? none, lean = ends(frames, 'lean') ?? none;
  const wrist = ends(frames, 'wristUp'), split = ends(frames, 'split') ?? none;
  const drop = range => range ? range.high - range.low : 0;

  const legsStill = ramp(drop(knee), 50, 28);
  const upright = ramp(lean.low, 52, 38);
  const hipsStill = ramp(drop(hip), 65, 40);
  const kneesBend = ramp(drop(knee), 14, 28);
  const splitFeet = ramp(split.high, 0.3, 0.5);
  // In a deadlift the hips close much further than the knees; in a squat both close together.
  const hinge = knee && hip ? knee.low - hip.low : 0;

  return {
    squat: Math.min(kneesBend, upright, 1 - splitFeet, ramp(hinge, 48, 32)),
    lunge: Math.min(kneesBend, upright, splitFeet),
    deadlift: hip ? Math.min(ramp(drop(hip), 40, 65), ramp(hinge, 26, 42), 1 - splitFeet, wrist ? ramp(wrist.low, -0.12, -0.28) : 0.5) : 0,
    pushup: elbow ? Math.min(ramp(lean.low, 38, 52), ramp(drop(elbow), 10, 20), legsStill, hipsStill) : 0,
    curl: elbow && wrist ? Math.min(ramp(drop(elbow), 28, 48), upright, legsStill, hipsStill, ramp(wrist.high, 0.2, 0.08)) : 0,
    press: elbow && wrist ? Math.min(ramp(drop(elbow), 18, 34), upright, legsStill, hipsStill, ramp(wrist.high, 0.1, 0.24), ramp(upperArm.high, 85, 110)) : 0,
  };
}

/** The best match, or null with the reason to stay quiet: too weak or too close to call. */
export function classify(frames) {
  const ranked = Object.entries(score(frames)).sort((a, b) => b[1] - a[1]);
  const [[id, best], [, second]] = ranked;
  return { exercise: best >= SURE && best - second >= MARGIN ? id : null, confidence: best };
}

/** Follows a set live. `choice` is an exercise id, or null to detect it. */
export class SetTracker {
  constructor(choice = null) {
    this.choice = choice;
    this.exercise = choice;
    this.coaches = Object.fromEntries((choice ? [choice] : IDS).map(id => [id, new Coach(id)]));
    this.votes = Object.fromEntries(IDS.map(id => [id, []]));
    this.frames = [];
  }

  /** @returns {{ exercise, count, state, rep, justFound }} `rep` is set on the frame a rep of the exercise ends. */
  update(measured, time) {
    this.frames.push({ ...measured, time, seen: !!measured });
    let rep = null, justFound = false;
    const states = {};
    for (const [id, coach] of Object.entries(this.coaches)) {
      states[id] = coach.update(measured, time);
      const done = states[id].rep;
      if (!done) continue;
      if (done.end - done.start > MAX_REP_MS) {
        coach.reps.pop();
        continue;
      }
      if (id === this.exercise) rep = done;
      if (!this.choice) this.#vote(id, done);
    }
    if (!this.exercise) {
      const found = this.#leader();
      if (found) {
        this.exercise = found;
        justFound = true;
        rep = this.coaches[found].reps.at(-1);
      }
    }
    return { exercise: this.exercise, count: this.exercise ? this.coaches[this.exercise].reps.length : 0, state: this.exercise ? states[this.exercise] : null, rep, justFound };
  }

  #vote(id, rep) {
    let from = this.frames.length;
    while (from > 0 && this.frames[from - 1].time >= rep.start - 900) from--; // include the starting position
    const { exercise, confidence } = classify(this.frames.slice(from).filter(frame => frame.seen));
    this.votes[id].push(exercise === id ? confidence : 0);
  }

  /** Average fit over an exercise's own reps, so one odd rep doesn't decide. */
  confidence(id) {
    const votes = this.votes[id];
    return votes.length ? votes.reduce((a, b) => a + b, 0) / votes.length : 0;
  }

  #leader() {
    const [best] = IDS.map(id => [id, this.confidence(id), this.votes[id].length]).sort((a, b) => b[1] - a[1] || b[2] - a[2]);
    return best[1] >= SURE ? best[0] : null;
  }

  /** The final word on a set, once all of it has been seen. */
  result() {
    const exercise = this.choice ?? this.#leader();
    return {
      exercise,
      confidence: this.choice ? 1 : exercise ? this.confidence(exercise) : 0,
      reps: exercise ? this.coaches[exercise].reps : [],
    };
  }
}

/** Counts a recorded set again, for example after the exercise was corrected. */
export function recount(frames, choice = null) {
  const tracker = new SetTracker(choice);
  for (const { time, seen, ...measured } of frames) tracker.update(seen ? measured : null, time);
  return tracker.result();
}
