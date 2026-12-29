// Numbers for the Progress page: strength over time, weeks, which muscles are rested, and totals. No browser code.
import { exercise as find } from './library.js';
import { isTimed } from './movements.js';
import { convert } from './settings.js';
import { oneRep } from './insights.js';
import { weekStart } from './edit.js';

const HOUR = 3_600_000, DAY = 24 * HOUR;
const dayOf = time => new Date(time).setHours(0, 0, 0, 0);

/** What to follow for an exercise: the time of a hold, the strength with a weight, or simply the reps. */
export function measureOf(sets) {
  if (sets.some(set => set.seconds)) return 'time';
  return sets.some(set => set.weight && oneRep(set)) ? 'strength' : 'reps';
}
/** The best value of every day, oldest first: [{ day, value, set }]. Weights are given in `unit`. */
export function history(sets, unit) {
  const kind = measureOf(sets), best = new Map();
  for (const set of sets) {
    const value = kind === 'time' ? set.seconds ?? 0 : kind === 'strength' ? convert(oneRep(set) ?? 0, set.unit, unit) : set.reps.length;
    const day = dayOf(set.createdAt);
    if (value > (best.get(day)?.value ?? 0)) best.set(day, { day, value, set });
  }
  return [...best.values()].sort((a, b) => a.day - b.day);
}

/** Sets in each of the last `count` weeks, oldest first: [{ start, sets }]. */
export function weeks(sets, count = 8, now = Date.now()) {
  const list = [];
  for (let at = weekStart(now), i = 0; i < count; i++) { list.unshift({ start: at, sets: 0 }); at = weekStart(at - 3 * DAY); }
  for (const set of sets) { const week = list.find(({ start }) => start === weekStart(set.createdAt)); if (week) week.sets++; }
  return list;
}

/**
 * How tired each muscle still is, from 1 right after hard work to 0 when rested. More sets need longer, up to
 * three days. Muscles that only helped count for less.
 */
export function tired(sets, now = Date.now()) {
  const work = {};
  for (const set of sets) {
    const item = find(set.exercise), ago = now - set.createdAt;
    if (!item || ago < 0 || ago > 4 * DAY) continue;
    for (const [muscle, share] of [[item.muscle, 1], ...item.others.map(other => [other, 0.35])]) {
      const entry = work[muscle] ??= { sets: 0, last: 0 };
      entry.sets += share;
      entry.last = Math.max(entry.last, set.createdAt);
    }
  }
  return Object.fromEntries(Object.entries(work).map(([muscle, { sets: done, last }]) => {
    const needs = Math.min(72, 20 + done * 7) * HOUR;
    return [muscle, { level: Math.max(0, 1 - (now - last) / needs), ready: last + needs }];
  }).filter(([, { level }]) => level > 0.02));
}

/** The plan whose main muscles are the most rested, and not used for the longest time. */
export function suggest(plans, sets, now = Date.now()) {
  const state = tired(sets, now), last = {};
  for (const set of sets) { const item = find(set.exercise); if (item) last[item.muscle] = Math.max(last[item.muscle] ?? 0, set.createdAt); }
  const score = plan => {
    const muscles = plan.items.map(({ exercise }) => find(exercise)?.muscle).filter(Boolean);
    return muscles.reduce((sum, muscle) => sum + 1 - 2 * (state[muscle]?.level ?? 0) + Math.min(7, (now - (last[muscle] ?? now - 7 * DAY)) / DAY) * 0.06, 0) / muscles.length;
  };
  return plans.map(plan => [score(plan), plan]).sort((a, b) => b[0] - a[0])[0]?.[1] ?? null;
}

/** Things to compare the total weight with, in kilos. */
const THINGS = [[70, 'a washing machine', 'washing machines'], [250, 'a grand piano', 'grand pianos'], [1300, 'a small car', 'small cars'], [6000, 'an elephant', 'elephants'], [13_000, 'a city bus', 'city buses'], [42_000, 'an empty Boeing 737', 'empty Boeing 737s'], [150_000, 'a blue whale', 'blue whales']];
export function total(sets) {
  const kilos = sets.reduce((sum, set) => sum + convert(set.weight, set.unit, 'kg') * set.reps.length, 0), fits = THINGS.filter(([size]) => kilos >= size).at(-1);
  if (!fits) return { kilos, text: '' };
  const times = Math.floor(kilos / fits[0]);
  return { kilos, text: times === 1 ? `About as much as ${fits[1]}` : `About as much as ${times} ${fits[2]}` };
}
