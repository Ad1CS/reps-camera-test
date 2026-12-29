// Turns saved sets into what is shared with friends, and what friends share into words. No browser code.
import { MUSCLES, exercise as find } from './library.js';
import { isTimed } from './movements.js';
import { records, streak } from './insights.js';
import { measureOf } from './shape.js';
import { clock, convert, count, formatNumber } from './settings.js';

const DAY = 86_400_000;

/** A set was filmed if there's a video and the camera's count was kept, without reps added by hand. */
export const isFilmed = set => set.video !== false && (set.seconds ? !!set.hold : set.reps.length > 0 && !set.reps.some(rep => rep.manual));

const inKilos = set => Math.round(convert(set.weight || 0, set.unit, 'kg') * 1000) / 1000;
/** The most ever done before and with these sets: kilos if any were lifted, else the longest time or the most reps. */
function mostEver(id, list, latest, all) {
  const measure = measureOf(list), value = { kilos: inKilos, seconds: set => Math.round(set.seconds ?? 0), reps: set => set.reps.length }[measure];
  return Math.max(0, ...all.filter(set => set.createdAt <= latest && find(set.exercise)?.id === id).map(value));
}

/**
 * The sets as the server wants them: grouped by exercise, in kilos, without videos or measurements. `top` is the most
 * ever done in the exercise, so the shape can show how close to it each set was.
 */
export function toGroups(sets, all) {
  const groups = new Map();
  let latest = 0;
  for (const set of [...sets].sort((a, b) => a.createdAt - b.createdAt)) {
    const item = find(set.exercise), timed = item && isTimed(item.movement);
    if (!item || !(timed ? set.seconds : set.reps.length)) continue;
    if (!groups.has(item.id)) groups.set(item.id, []);
    const best = records(set, all)[0]?.kind;
    latest = Math.max(latest, set.createdAt);
    groups.get(item.id).push({ kilos: inKilos(set), reps: timed ? 0 : set.reps.length, seconds: timed ? Math.max(1, Math.round(set.seconds)) : 0, filmed: isFilmed(set), ...(best ? { best } : {}) });
  }
  return [...groups].map(([exercise, list]) => ({ exercise, top: mostEver(exercise, list, latest, all), sets: list }));
}

/** "Chest and triceps": the muscles that did the most. */
export function nameOf(sets) {
  const work = {};
  for (const set of sets) { const item = find(set.exercise); if (item) work[item.muscle] = (work[item.muscle] ?? 0) + 1; }
  const top = Object.keys(work).sort((a, b) => work[b] - work[a]).slice(0, 2).map(muscle => MUSCLES[muscle]);
  return top.length === 2 ? `${top[0]} and ${top[1].toLowerCase()}` : top[0] ?? 'Workout';
}

/**
 * Everything about a workout that can be shared. `key` is 'workout-<when it started>', or 'day-<midnight>' for the
 * sets of a day that don't belong to a finished workout. Null if there's nothing in it.
 */
export function collect(key, all, past) {
  const [kind, number] = key.split('-'), id = Number(number), known = new Set(past.map(workout => workout.id));
  const sets = all.filter(set => kind === 'workout' ? set.workout === id : new Date(set.createdAt).setHours(0, 0, 0, 0) === id && !known.has(set.workout)).sort((a, b) => a.createdAt - b.createdAt);
  const groups = toGroups(sets, all);
  if (!groups.length) return null;
  const entry = past.find(workout => workout.id === id), at = kind === 'workout' ? id : sets[0].createdAt, minutes = ((entry?.ended ?? sets.at(-1).createdAt) - at) / 60_000;
  return { at, title: (entry?.name ?? nameOf(sets)).slice(0, 60), minutes: Math.min(24 * 60, sets.length > 1 || entry ? Math.max(1, Math.round(minutes)) : 0), groups };
}

/** The same workout always gets the same id, so sharing it again changes the post instead of adding one. */
export async function postId(person, key) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${person} ${key}`))).slice(0, 16);
  hash[6] = (hash[6] & 15) | 128;
  hash[8] = (hash[8] & 63) | 128;
  const hex = [...hash].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Kilos in the unit of this phone. Plates come in quarters, so 102.058 kg reads as 225 lb and not 224.99. */
export function weightText(kilos, unit) {
  const value = convert(kilos, 'kg', unit), quarter = Math.round(value * 4) / 4;
  return `${formatNumber(Math.abs(value - quarter) < 0.02 ? quarter : Math.round(value * 10) / 10)} ${unit}`;
}
/** "80 kg × 8", "12 reps" or "1:30" */
export function liftText({ kilos, reps, seconds }, unit) {
  if (seconds) return kilos ? `${weightText(kilos, unit)}, ${clock(seconds)}` : clock(seconds);
  return kilos ? `${weightText(kilos, unit)} × ${reps}` : count(reps, 'rep');
}
const score = ({ kilos, reps, seconds }) => seconds || kilos * 1000 + reps;
export const topSet = sets => sets.reduce((best, set) => score(set) > score(best) ? set : best);
/** "4 sets, best 80 kg × 8" */
export const setsText = (sets, unit) => sets.length === 1 ? liftText(sets[0], unit) : `${sets.length} sets, best ${liftText(topSet(sets), unit)}`;

/** Three numbers for a workout, as [name, value]. The last one is how long it took, if `minutes` is given. */
export function statsOf(groups, unit, minutes = 0) {
  const sets = groups.flatMap(group => group.sets), sum = value => sets.reduce((total, set) => total + value(set), 0), weighted = sets.filter(set => set.kilos), held = sets.filter(set => set.seconds);
  const most = weighted.length ? ['Heaviest set', liftText(weighted.reduce((best, set) => score(set) > score(best) ? set : best), unit)] : held.length === sets.length ? ['Longest', clock(Math.max(...held.map(set => set.seconds)))] : ['Most reps', formatNumber(Math.max(...sets.map(set => set.reps)))];
  const lifted = Math.round(convert(sum(set => set.kilos * set.reps), 'kg', unit));
  const last = minutes ? ['Time', `${formatNumber(minutes)} min`] : lifted ? ['Lifted', `${formatNumber(lifted)} ${unit}`] : held.length ? ['Time', clock(sum(set => set.seconds))] : ['Reps', formatNumber(sum(set => set.reps))];
  return [most, ['Sets', formatNumber(sets.length)], last];
}
/** The sets in words, for people who can't see the shape. */
export const inWords = (groups, unit) => groups.map(({ exercise, sets }) => `${exerciseName(exercise)}: ${setsText(sets, unit)}`).join('. ');

export const bestsOf = groups => groups.flatMap(({ exercise, sets }) => sets.filter(set => set.best).slice(-1).map(set => ({ exercise, ...set })));
/** Exercises this version of the app doesn't know yet still get a readable name. */
export const exerciseName = id => find(id)?.name ?? `${id[0].toUpperCase()}${id.slice(1).replaceAll('-', ' ')}`;

/** "now", "5 min", "3 h", "2 d", then the date */
export function ago(time, now = Date.now()) {
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h`;
  if (now - time < 7 * DAY) return `${Math.floor((now - time) / DAY)} d`;
  return new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(new Date(time).getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) });
}
/** "Today", "Yesterday" or a short date, for lists with little room. */
export function shortDay(time, now = Date.now()) {
  const midnight = at => new Date(at).setHours(0, 0, 0, 0), days = Math.round((midnight(now) - midnight(time)) / DAY);
  if (days < 2) return days < 1 ? 'Today' : 'Yesterday';
  return new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(new Date(time).getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) });
}
export const weeksInARow = (days, now) => streak(days.map(createdAt => ({ createdAt })), now);
export const place = n => `${n}${[11, 12, 13].includes(n % 100) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
/** The places on a list sorted by score. Equal scores share a place. */
export const places = rows => rows.map(row => 1 + rows.filter(other => other.score > row.score).length);

/** Finds the invite in whatever was pasted: the code, or a message with the link in it. */
export function inviteCode(text) {
  const clean = String(text).trim(), linked = clean.match(/#join-([\w-]+)/)?.[1] ?? (/^[\w\s-]{1,40}$/.test(clean) ? clean : clean.match(/\b[2-9A-Z]{5}-[2-9A-Z]{5}\b/i)?.[0] ?? '');
  const code = linked.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length === 10 ? `${code.slice(0, 5)}-${code.slice(5)}` : null;
}
