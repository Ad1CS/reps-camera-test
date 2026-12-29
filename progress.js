// The Progress tab: which muscles are rested, strength over time, sets per week, bests and totals.
import { $, make } from './dom.js';
import { MUSCLES, exercise as find } from './library.js';
import { thumb } from './art.js';
import { barChart, lineChart } from './charts.js';
import { heaviest } from './edit.js';
import { figure } from './player.js';
import { history, measureOf, tired, total, weeks } from './progress-data.js';
import { setText } from './setlog.js';
import { clock, convert, formatNumber, settings } from './settings.js';
import * as store from './store.js';

let sets = [], state = {};
const short = time => new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const long = time => new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

/** "this evening", "tomorrow morning" or "on Friday" */
export function when(time, now = Date.now()) {
  const date = new Date(time), days = Math.round((new Date(time).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000), hour = date.getHours();
  if (days <= 0) return hour < 12 ? 'this morning' : hour < 18 ? 'this afternoon' : 'tonight';
  if (days === 1) return hour < 5 ? 'tonight' : hour < 12 ? 'tomorrow morning' : hour < 18 ? 'tomorrow afternoon' : 'tomorrow evening';
  return `on ${date.toLocaleDateString(undefined, { weekday: 'long' })}`;
}

function showRecovery() {
  state = tired(sets);
  // Muscles that are nearly fresh again would only be noise.
  const resting = Object.entries(state).filter(([, { level }]) => level > 0.25).sort((a, b) => b[1].ready - a[1].ready);
  const ready = Object.keys(MUSCLES).filter(muscle => !['forearms', 'adductors', 'obliques', 'lowerback'].includes(muscle) && !resting.some(([name]) => name === muscle));
  $('recoveryList').replaceChildren(
    ...(resting.length ? [make('h3', { textContent: 'Tired' }), make('ul', {}, ...resting.slice(0, 5).map(([muscle, { ready: time }]) => make('li', {}, make('b', { textContent: MUSCLES[muscle] }), make('span', { textContent: `Ready ${when(time)}` }))))] : []),
    make('h3', { textContent: 'Rested' }), make('p', { textContent: ready.length ? ready.map((muscle, i) => i ? MUSCLES[muscle].toLowerCase() : MUSCLES[muscle]).join(', ') : 'Nothing yet. Take a day off.' }));
}

function showStrength() {
  const id = $('strengthPick').value, mine = sets.filter(set => find(set.exercise)?.id === id), kind = measureOf(mine), list = history(mine, settings.unit);
  if (!list.length) return $('strengthChart').replaceChildren();
  const unit = kind === 'strength' ? `${settings.unit}` : kind === 'reps' ? 'reps' : '', format = kind === 'time' ? clock : value => formatNumber(Math.round(value));
  lineChart($('strengthChart'), list.map(({ day, value, set }) => ({ at: day, value, label: `${long(day)}, ${setText(set)}`, short: short(day) })), { format, unit, words: `${find(id).name} over time, now ${format(list.at(-1).value)} ${unit}` });
  $('strengthChart').append(make('p', { className: 'note', textContent: kind === 'strength' ? 'The weight you could probably lift once, worked out from your best set of the day.' : kind === 'reps' ? 'Your best set of each day.' : 'Your longest hold of each day.' }));
}
$('strengthPick').addEventListener('change', showStrength);

export async function openProgress() {
  sets = await store.all();
  $('progressEmpty').hidden = sets.length > 0;
  $('progressBody').hidden = !sets.length;
  if (!sets.length) return;
  showRecovery();

  const known = new Map(), chosen = $('strengthPick').value;
  for (const set of sets) { const item = find(set.exercise); if (item && (set.reps.length || set.seconds)) known.set(item, (known.get(item) ?? 0) + 1); }
  $('strengthPick').replaceChildren(...[...known.keys()].sort((a, b) => known.get(b) - known.get(a)).map(item => new Option(item.name, item.id)));
  if ([...known.keys()].some(item => item.id === chosen)) $('strengthPick').value = chosen;

  const best = heaviest(sets.map(set => ({ ...set, exercise: find(set.exercise)?.id }))).slice(0, 8);
  $('bests').hidden = !best.length;
  $('bestList').replaceChildren(...best.map(set => make('a', { className: 'item', href: `#set-${set.id}` }, thumb(find(set.exercise)), make('span', {}, make('b', { textContent: find(set.exercise).name }), make('span', { textContent: `${setText(set)}, ${short(set.createdAt)}` })))));
  const { kilos, text } = total(sets);
  $('totalNumber').textContent = `${formatNumber(Math.round(convert(kilos, 'kg', settings.unit)))} ${settings.unit}`;
  $('totalText').textContent = text;
}

/** Charts and the figure need to know how wide the screen is, so they come once the page is visible. */
export function playProgress() {
  if (!sets.length) return;
  showStrength();
  barChart($('weekChart'), weeks(sets).map(({ start, sets: value }) => ({ value, label: `week of ${long(start)}`, short: short(start) })), { format: String, unit: 'sets', words: 'Sets in each of the last 8 weeks' });
  const level = (low, high) => Object.entries(state).filter(([, item]) => item.level > low && item.level <= high).map(([muscle]) => muscle);
  $('recoveryMove').hidden = false;
  figure().stand($('recoveryMove'), level(0.5, 1), level(0.25, 0.5), 'Tired muscles are red', works => { $('recoveryMove').classList.toggle('ready', works); $('recoveryMove').hidden = !works; });
}
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width && !$('progress').hidden) playProgress(); width = innerWidth; });
