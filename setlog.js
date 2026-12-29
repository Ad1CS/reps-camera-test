// Sets that are written down instead of filmed, and how sets are put into words.
import { $, make } from './dom.js';
import { exercise as find } from './library.js';
import { isTimed } from './movements.js';
import { clock, count, formatWeight, settings } from './settings.js';
import * as store from './store.js';

/** "1:30", "90" or "1.5"? Seconds, or minutes for a plain number when `minutes` is true. Null if it makes no sense. */
export function parseTime(text, minutes = false) {
  const clean = String(text).trim(), parts = clean.match(/^(\d{1,3}):([0-5]?\d)$/);
  const seconds = parts ? Number(parts[1]) * 60 + Number(parts[2]) : /^\d{1,4}$/.test(clean) ? Number(clean) * (minutes ? 60 : 1) : NaN;
  return seconds > 0 && seconds <= 6 * 3600 ? seconds : null;
}
export const parseReps = text => /^\d{1,3}$/.test(String(text).trim()) && Number(text) > 0 && Number(text) <= 500 ? Number(text) : null;

/** What was done in a set: "80 kg × 8", "12 reps", "0:45" or "20 kg, 0:45". */
export function setText(set) {
  if (set.seconds) return set.weight ? `${formatWeight(set.weight, set.unit)}, ${clock(set.seconds)}` : clock(set.seconds);
  return set.weight ? `${formatWeight(set.weight, set.unit)} × ${set.reps.length}` : count(set.reps.length, 'rep');
}

/** Saves a set without a video. */
export async function logSet({ exercise, weight = 0, unit = settings.unit, reps = 0, seconds = 0, workout = null }) {
  const set = { id: crypto.randomUUID(), createdAt: Date.now(), exercise, movement: find(exercise).movement, confidence: 1, chosen: true, weight, unit, reps: Array.from({ length: reps }, () => ({ manual: true })), ...(seconds ? { seconds } : {}), ...(workout ? { workout } : {}), video: false, thumb: null };
  await store.add(set, null);
  store.protect();
  return set;
}

// ---------- The sheet for one quick set ----------

let resolve = null, timed = false, minutes = false, watch = 0, startedAt = 0;
const step = by => { const now = timed ? parseTime($('logValue').value, minutes) ?? 0 : parseReps($('logValue').value) ?? 0; show(Math.max(timed ? 5 : 1, now + by * (timed ? minutes ? 60 : 5 : 1))); };
const show = value => { $('logValue').value = timed ? clock(value) : value; };
function stopWatch() {
  clearInterval(watch);
  watch = 0;
  $('logWatch').textContent = 'Start stopwatch';
}

/** Asks how many reps, or how long. Resolves to { reps } or { seconds }, or null if cancelled. */
export function askSet(id, last = null) {
  const item = find(id);
  timed = isTimed(item.movement);
  minutes = item.movement === 'cardio' && item.area === 'cardio';
  $('logTitle').textContent = item.name;
  $('logText').textContent = last ? `Last time: ${setText(last)}` : timed ? 'How long did you go?' : 'How many reps did you do?';
  $('logUnit').textContent = timed ? '' : 'reps';
  $('logWatch').hidden = !timed;
  stopWatch();
  show(timed ? last?.seconds ?? (minutes ? 600 : 30) : last?.reps.length || 10);
  $('logSheet').showModal();
  return new Promise(done => { resolve = done; });
}
$('logLess').addEventListener('click', () => step(-1));
$('logMore').addEventListener('click', () => step(1));
$('logValue').addEventListener('focus', () => { stopWatch(); $('logValue').select(); });
$('logWatch').addEventListener('click', () => {
  if (watch) return stopWatch();
  startedAt = performance.now();
  $('logWatch').textContent = 'Stop';
  show(0);
  watch = setInterval(() => show((performance.now() - startedAt) / 1000), 200);
});
$('logSave').addEventListener('click', () => {
  const value = timed ? parseTime($('logValue').value, minutes) : parseReps($('logValue').value);
  if (value === null) return void ($('logText').textContent = timed ? 'Enter a time like 1:30.' : 'Enter a number of reps.');
  const answer = resolve;
  resolve = null;
  $('logSheet').close();
  answer?.(timed ? { seconds: value } : { reps: value });
});
$('logSheet').addEventListener('close', () => { stopWatch(); resolve?.(null); resolve = null; });

/** Big numbers with a small word under each. */
export const numbers = list => list.map(([number, label]) => make('div', {}, make('dt', { textContent: label }), make('dd', { textContent: number })));
