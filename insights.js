// What a set says about how it went, and how it compares with the ones before. Plain functions, tested on their own.
import { lowersFirst } from './movements.js';
import { clock, convert, formatWeight } from './settings.js';
import { weekStart } from './edit.js';

const DAY = 86_400_000;
const average = values => values.reduce((a, b) => a + b, 0) / values.length;
const kilos = set => convert(set.weight, set.unit, 'kg');

/** Seconds lifting and lowering for every rep that was measured, or null. */
export function tempo(set) {
  return set.reps.map(rep => {
    if (!rep.out || !rep.back) return null;
    const [lower, lift] = lowersFirst(set.movement) ? [rep.out, rep.back] : [rep.back, rep.out];
    return { lift, lower, speed: (rep.range ?? 1) / lift };
  });
}

/**
 * How hard the set was, from how much the lifting slowed down. Muscles that are nearly empty can't lift fast, so
 * coaches use this to judge how many reps were left. Null for sets too short to say.
 */
export function effort(set) {
  const reps = tempo(set).filter(Boolean);
  if (reps.length < 4) return null;
  const fastest = Math.max(average([reps[0].speed, reps[1].speed]), average([reps[1].speed, reps[2].speed]));
  const loss = 1 - average(reps.slice(-2).map(rep => rep.speed)) / fastest;
  if (loss >= 0.35) return { loss, level: 'hard', title: 'Close to your limit', text: `Your last reps were ${Math.round(loss * 100)}% slower. There wasn’t much left.` };
  if (loss >= 0.15) return { loss, level: 'solid', title: 'A solid effort', text: `Your last reps were ${Math.round(loss * 100)}% slower. You probably had a few left.` };
  return { loss: Math.max(0, loss), level: 'easy', title: 'Plenty left', text: 'Your last reps were as fast as your first. You could go heavier.' };
}

/** The average time to lower and to lift, in words. */
export function tempoText(set) {
  const reps = tempo(set).filter(Boolean);
  if (reps.length < 2) return null;
  const say = value => `${(Math.round(value * 10) / 10).toFixed(1)} s`;
  return { lower: say(average(reps.map(rep => rep.lower))), lift: say(average(reps.map(rep => rep.lift))) };
}

/** What you could lift once, by Epley's formula. Only sensible for short sets. */
export const oneRep = set => set.weight && set.reps.length && set.reps.length <= 12 ? set.weight * (1 + (set.reps.length - 1) / 30) : null;

/** Personal bests in this set, compared with all earlier sets of the exercise. The most impressive first. */
export function records(set, all) {
  if (!set.exercise || !(set.reps.length || set.seconds)) return [];
  const before = all.filter(other => other.id !== set.id && other.exercise === set.exercise && other.createdAt < set.createdAt && (other.reps.length || other.seconds));
  if (!before.length) return [];
  const found = [], most = Math.max(...before.map(kilos)), close = (a, b) => Math.abs(a - b) < 0.05;
  if (set.weight && kilos(set) > most + 0.05) found.push({ kind: 'weight', title: 'Heaviest yet', text: `Up from ${formatWeight(before.find(other => close(kilos(other), most)).weight, before.find(other => close(kilos(other), most)).unit)}` });
  if (set.seconds) {
    const longest = Math.max(...before.filter(other => kilos(other) >= kilos(set) - 0.05).map(other => other.seconds ?? 0), 0);
    if (longest && set.seconds > longest + 0.9) found.push({ kind: 'time', title: 'Longest yet', text: `Up from ${clock(longest)}` });
    return found;
  }
  const same = before.filter(other => kilos(other) >= kilos(set) - 0.05);
  if (same.length && set.reps.length > Math.max(...same.map(other => other.reps.length))) found.push({ kind: 'reps', title: set.weight ? 'Most reps at this weight' : 'Most reps yet', text: `Up from ${Math.max(...same.map(other => other.reps.length))}` });
  return found;
}

/** The sets of the last seven days, one list for each day, today last. */
export function lastDays(sets, now = Date.now()) {
  const days = Array.from({ length: 7 }, () => []), today = new Date(now).setHours(0, 0, 0, 0);
  for (const set of sets) {
    const ago = Math.round((today - new Date(set.createdAt).setHours(0, 0, 0, 0)) / DAY);
    if (ago >= 0 && ago < 7) days[6 - ago].push(set);
  }
  return days;
}

/** Weeks in a row with at least one set. A week that has only just begun doesn't break it. */
export function streak(sets, now = Date.now()) {
  const weeks = new Set(sets.map(set => weekStart(set.createdAt)));
  let at = weekStart(now), count = 0;
  const back = time => weekStart(time - 3 * DAY);
  if (!weeks.has(at)) at = back(at);
  while (weeks.has(at)) { count++; at = back(at); }
  return count;
}
