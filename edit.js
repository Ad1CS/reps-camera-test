// Corrections to a set, and the numbers shown about sets. Plain functions, tested on their own.
import { convert } from './settings.js';

const TYPICAL_REP = 1.6;

/** Leaves a moment before the first rep and after the last, and cuts walking to and from the phone. */
export function defaultTrim(reps, duration) {
  if (!reps.length) return { start: 0, end: duration };
  return { start: Math.max(0, reps[0].start - 1.5), end: Math.min(duration, reps.at(-1).end + 1.8) };
}

/** Adds a rep that ends at `time`. */
export function addRep(reps, time) {
  const before = reps.filter(rep => rep.end <= time), after = reps.filter(rep => rep.end > time);
  const start = Math.max(before.at(-1)?.end ?? 0, time - TYPICAL_REP);
  if (time - start < 0.2) return reps; // there is already a rep right here
  const rep = { start, hard: (start + time) / 2, end: time, manual: true };
  return [...before, rep, ...after.map(next => next.start < time ? { ...next, start: time, hard: Math.max(next.hard, time) } : next)];
}

export const removeRep = (reps, index) => reps.filter((_, i) => i !== index);

export function moveTrim(trim, edge, time, duration) {
  const shortest = Math.min(1, duration);
  return edge === 'start'
    ? { ...trim, start: Math.max(0, Math.min(time, trim.end - shortest)) }
    : { ...trim, end: Math.min(duration, Math.max(time, trim.start + shortest)) };
}

/** Monday 00:00 of the week `date` is in, local time. */
export function weekStart(date) {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() - (day.getDay() + 6) % 7);
  return day.getTime();
}

export function totals(sets, unit) {
  return {
    sets: sets.length,
    reps: sets.reduce((sum, set) => sum + set.reps.length, 0),
    volume: Math.round(sets.reduce((sum, set) => sum + convert(set.weight, set.unit, unit) * set.reps.length, 0)),
  };
}

/** The heaviest set of each exercise; more reps win a tie. */
export function heaviest(sets) {
  const best = new Map();
  for (const set of sets) {
    if (!set.exercise || !set.weight || !set.reps.length) continue;
    const current = best.get(set.exercise);
    const kilos = s => convert(s.weight, s.unit, 'kg');
    const lead = current ? kilos(set) - kilos(current) : 1;
    if (lead > 0.01 || (Math.abs(lead) <= 0.01 && set.reps.length > current.reps.length)) best.set(set.exercise, set);
  }
  return [...best.values()].sort((a, b) => convert(b.weight, b.unit, 'kg') - convert(a.weight, a.unit, 'kg'));
}
