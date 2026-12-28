// Follows a set: counts the reps, judges each one, and works out which movement it is. No browser code.
import { Smoother } from './body.js';
import { Counter } from './counter.js';
import { MOVEMENTS } from './movements.js';
import { TEMPLATES } from './templates.js';

const FAULT_MS = 250; // a problem has to last this long to be real
const SCALE_MS = 1500;

/** Follows one movement. `sided`: arms or legs work one at a time, so each side is counted on its own. */
export class Follower {
  constructor(movement, { sided = false, startsFar = false } = {}) {
    this.movement = MOVEMENTS[movement];
    const { signal: [key, rest], swing } = this.movement;
    this.key = key;
    this.sided = sided && ['elbow', 'knee', 'arm', 'hip', 'reach', 'wristRise'].includes(key);
    // Pressing up from the chest only counts once the person is lying down.
    this.ready = movement === 'press' ? m => m.lean > 60 : () => true;
    const make = () => new Counter({ rest, swing, startsFar: startsFar || !!this.movement.startsFar });
    this.counters = this.sided ? ['L', 'R'].map(side => [key.replace(/(Rise)?$/, side + '$1'), make()]) : [[key, make()]];
    this.reps = [];
    this.frames = [];
    this.scale = null;
    this.origin = {};
    this.faultSince = {};
  }

  /** Heights in the picture are judged by the size of the body, which is averaged because it jitters. */
  #value(key, m, time) {
    if (!key.endsWith('Rise')) return m[key];
    if (m.torso === null || m.torso < 0.03) return null;
    this.scale = this.scale === null ? m.torso : this.scale + (m.torso - this.scale) * (1 - Math.exp(-(time - this.scaleAt) / SCALE_MS));
    this.scaleAt = time;
    const y = m[key.replace(/([LR]?)Rise$/, 'Y$1')];
    if (y === null) return null;
    // Measured from where it began, so a change in scale can't look like a movement.
    this.origin[key] ??= y;
    return (this.origin[key] - y) / this.scale;
  }

  /** @param m smoothed measurements, or null when nobody is seen */
  update(m, time) {
    if (m) this.frames.push({ m, time });
    while (this.frames.length && time - this.frames[0].time > 16_000) this.frames.shift();
    let finished = null;
    for (const [key, counter] of this.counters) {
      const rep = counter.update(m ? this.#value(key, m, time) : null, time, !!m && this.ready(m));
      if (!rep) continue;
      // Both arms moving together count once.
      const twin = this.reps.at(-1);
      if (this.sided && twin && twin.side !== key && Math.min(rep.end, twin.end) - Math.max(rep.start, twin.start) > (rep.end - rep.start) * 0.5) continue;
      rep.side = key;
      this.#judge(rep);
      this.reps.push(rep);
      finished = rep;
    }
    const moving = this.counters.find(([, counter]) => counter.phase === 'moving')?.[1];
    if (!moving) this.faultSince = {};
    return {
      moving: !!moving,
      progress: Math.max(...this.counters.map(([, counter]) => counter.progress)),
      faults: moving && m ? this.#faults(m, moving.rep.start, time) : [],
      rep: finished,
    };
  }

  #at(time) {
    return this.frames.reduce((best, frame) => Math.abs(frame.time - time) < Math.abs(best.time - time) ? frame : best).m;
  }

  static #wrong(check, m, start) {
    const value = m[check.key];
    if (value === null || value === undefined) return false;
    if (check.at === 'drift') return start[check.key] !== null && Math.abs(value - start[check.key]) > check.max;
    return value > (check.max ?? Infinity) || value < (check.min ?? -Infinity);
  }

  /** Problems happening right now. The same rule as the verdict, so a warning always means a failed check. */
  #faults(m, startTime, time) {
    const start = this.#at(startTime);
    return this.movement.checks.filter(check => {
      if (check.at !== 'always' && check.at !== 'drift') return false;
      if (!Follower.#wrong(check, m, start)) return void delete this.faultSince[check.id];
      return time - (this.faultSince[check.id] ??= time) >= FAULT_MS;
    }).map(check => check.id);
  }

  #judge(rep) {
    const start = this.#at(rep.start), hardest = this.#at(rep.hard);
    const during = this.frames.filter(frame => frame.time >= rep.start && frame.time <= rep.end);
    rep.results = {};
    for (const check of this.movement.checks) {
      let good = null;
      if (check.at === 'range') {
        const best = Math.max(0, ...this.reps.map(other => other.range));
        good = best ? rep.range >= best * check.min : null;
      } else if (check.at === 'hard') {
        good = hardest[check.key] === null ? null : !Follower.#wrong(check, hardest, start);
      } else if (during.some(frame => frame.m[check.key] !== null)) {
        good = true;
        let since = null;
        for (const { m, time } of during) {
          if (!Follower.#wrong(check, m, start)) since = null;
          else if (time - (since ??= time) >= FAULT_MS) good = false;
        }
      }
      rep.results[check.id] = good;
    }
    this.#verdict(rep);
  }

  #verdict(rep) {
    const failed = this.movement.checks.find(check => rep.results[check.id] === false);
    rep.good = !failed;
    rep.cue = failed?.cue ?? null;
  }

  /** All reps, with the range of the early ones judged against the best rep of the whole set. */
  finish() {
    const ranges = this.reps.map(rep => rep.range).sort((a, b) => a - b);
    const best = ranges[Math.floor((ranges.length - 1) * 0.85)];
    const check = this.movement.checks.find(({ at }) => at === 'range');
    if (check && this.reps.length > 1) for (const rep of this.reps) {
      rep.results.range = rep.range >= best * check.min;
      this.#verdict(rep);
    }
    return this.reps;
  }

  summary() {
    const reps = this.finish();
    const checks = this.movement.checks.map(check => {
      const judged = reps.filter(rep => rep.results[check.id] !== null);
      return { ...check, judged: judged.length, good: judged.filter(rep => rep.results[check.id]).length };
    });
    const worst = checks.filter(check => check.good < check.judged).sort((a, b) => a.good / a.judged - b.good / b.judged)[0] ?? null;
    return { reps: reps.length, good: reps.filter(rep => rep.good).length, checks, worst };
  }
}

// ---------- Recognising the movement ----------

/** What is compared, and how much of a difference counts as "one step" apart. */
const FEATURES = [['knee', 26], ['hip', 26], ['elbow', 26], ['arm', 26], ['lean', 18], ['reach', 0.16], ['hands', 0.3], ['knees', 0.2], ['split', 0.22]];

/** The low and high end of every measurement during a movement, ignoring the wildest tenth on each side. */
export function describe(frames) {
  return FEATURES.flatMap(([key]) => {
    const values = frames.map(m => m[key]).filter(value => value !== null && value !== undefined).sort((a, b) => a - b);
    if (values.length < Math.max(4, frames.length * 0.4)) return [null, null];
    return [values[Math.floor((values.length - 1) * 0.1)], values[Math.ceil((values.length - 1) * 0.9)]].map(v => Math.round(v * 1000) / 1000);
  });
}

function distance(a, b) {
  let sum = 0, weight = 0;
  for (let i = 0; i < FEATURES.length; i++) {
    const step = FEATURES[i][1], [lowA, highA, lowB, highB] = [a[2 * i], a[2 * i + 1], b[2 * i], b[2 * i + 1]];
    // Seeing something in one and not in the other says a little about the camera angle, nothing about the movement.
    if (lowA === null || lowB === null) { sum += 0.5; weight += 0.5; continue; }
    const clip = value => Math.min(Math.abs(value) / step, 3) ** 2;
    // How much something moves matters more than exactly where it is.
    sum += clip(lowA - lowB) * 0.5 + clip(highA - highB) * 0.5 + clip((highA - lowA) - (highB - lowB)) * 1.2;
    weight += 2.2;
  }
  return Math.sqrt(sum / weight);
}

/** All movements from best to worst match. `fit` is 1 for identical, below about 0.4 for something else. */
export function classify(frames) {
  const seen = describe(frames), best = {};
  for (const [movement, ...template] of TEMPLATES) {
    const fit = Math.exp(-(distance(seen, template) ** 2) * 0.9);
    if (!(best[movement] > fit)) best[movement] = fit;
  }
  return Object.entries(best).map(([movement, fit]) => ({ movement, fit })).sort((a, b) => b.fit - a.fit);
}

const SURE = 0.6, MARGIN = 0.07;
const CLEAR = 0.4, CLEAR_MARGIN = 0.2; // a weaker match is fine if nothing else comes close

/** Follows a set live. Give it a movement, or null to recognise it. */
export class SetTracker {
  constructor(movement = null, options = {}) {
    this.chosen = movement;
    this.movement = movement;
    this.smoother = new Smoother();
    this.followers = Object.fromEntries((movement ? [movement] : Object.keys(MOVEMENTS)).map(id => [id, new Follower(id, options)]));
    this.raw = [];
    this.seen = [];
    this.votes = {};
  }

  get follower() { return this.movement ? this.followers[this.movement] : null; }

  /** @param measured from body.js, or null when nobody is seen */
  update(measured, time) {
    this.raw.push([time, measured]);
    const m = this.smoother.update(measured, time);
    if (m) this.seen.push({ m, time });
    const states = {};
    let rep = null, justFound = false;
    for (const [id, follower] of Object.entries(this.followers)) {
      states[id] = follower.update(m, time);
      if (!states[id].rep) continue;
      if (id === this.movement) rep = states[id].rep;
      if (!this.chosen) this.#vote(id, states[id].rep);
    }
    // Keeps checking after every rep, so a wrong first guess corrects itself during the set.
    if (!this.chosen && Object.values(states).some(state => state.rep)) {
      const [first] = this.guesses();
      if (first?.sure && first.movement !== this.movement) {
        this.movement = first.movement;
        justFound = true;
        rep = this.follower.reps.at(-1) ?? null;
      }
    }
    return { movement: this.movement, count: this.follower?.reps.length ?? 0, state: this.movement ? states[this.movement] : null, measured: m, rep, justFound };
  }

  #vote(id, rep) {
    const frames = this.seen.filter(({ time }) => time >= rep.start - 700).map(({ m }) => m);
    if (frames.length < 8) return;
    const match = classify(frames).find(({ movement }) => movement === id);
    (this.votes[id] ??= []).push(match?.fit ?? 0);
  }

  /** What it might be, best first. The first is `sure` when it fits well and nothing else comes close. */
  guesses() {
    const list = Object.entries(this.votes).map(([movement, fits]) => {
      const { reps } = this.followers[movement];
      return { movement, fit: fits.reduce((a, b) => a + b, 0) / fits.length, count: fits.length, began: reps[0]?.start ?? Infinity };
    });
    if (!list.length) return [];
    // One rep that fits perfectly says less than five that fit well: the right movement explains most of the set.
    const most = Math.max(0, ...list.filter(({ fit }) => fit >= SURE).map(({ count }) => count));
    for (const item of list) item.fit *= Math.min(1, item.count / (most * 0.6 || 1));
    list.sort((a, b) => b.fit - a.fit);
    // A curl and a pushdown trace the same path; they differ in which end you start from. The movement that
    // began first is the right one, because the other only fits from halfway through the first rep.
    const [key] = MOVEMENTS[list[0].movement].signal;
    const rivals = list.filter(({ movement, fit }) => MOVEMENTS[movement].signal[0] === key && list[0].fit - fit < 0.16);
    const first = rivals.reduce((best, item) => item.began < best.began - 250 ? item : best, list[0]);
    if (first !== list[0]) { list.splice(list.indexOf(first), 1); list.unshift(first); }
    const next = list.find(item => item !== first && (!rivals.includes(item) || Math.abs(item.began - first.began) < 250));
    const lead = next ? first.fit - next.fit : 1;
    first.sure = (first.fit >= SURE && lead >= MARGIN) || (first.fit >= CLEAR && lead >= CLEAR_MARGIN);
    return list;
  }

  /** The final word on a set, once all of it has been seen. */
  result() {
    const guesses = this.chosen ? [] : this.guesses();
    const movement = this.chosen ?? (guesses[0]?.sure ? guesses[0].movement : null);
    return {
      movement,
      confidence: this.chosen ? 1 : guesses[0]?.fit ?? 0,
      reps: movement ? this.followers[movement].finish() : [],
      maybe: guesses.filter(({ movement, fit }) => fit > (MOVEMENTS[movement].faint ? 0.7 : 0.25)).slice(0, 4).map(guess => guess.movement),
    };
  }
}

/** Counts a recorded set again, for example after the exercise was corrected. `raw` is SetTracker's own record. */
export function recount(raw, movement, options) {
  const tracker = new SetTracker(movement, options);
  for (const [time, measured] of raw) tracker.update(measured, time);
  return tracker.result();
}
