// The training log: this week at a glance, then every workout with its videos.
import { $, make } from './dom.js';
import { EXERCISES, exercise as find } from './library.js';
import { thumb } from './art.js';
import { COLOURS, colourOf } from './colours.js';
import { count, formatNumber, formatWeight, settings } from './settings.js';
import { totals, weekStart } from './edit.js';
import { records, streak, week as daysOf } from './insights.js';
import { figure } from './player.js';
import * as store from './store.js';

const PARTS = { yellow: 'Legs', blue: 'Chest', green: 'Back', orange: 'Shoulders', pink: 'Arms', cyan: 'Core' };
let pictures = [], star = null;

export function dayName(time) {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  const date = new Date(time), thisYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', ...(thisYear ? {} : { year: 'numeric' }) });
}
export const setText = set => set.weight ? `${formatWeight(set.weight, set.unit)} × ${set.reps.length}` : count(set.reps.length, 'rep');

function clip(set, best) {
  const link = make('a', { href: `#set-${set.id}` });
  link.setAttribute('aria-label', `Set: ${setText(set)}${best ? ', a personal best' : ''}`);
  if (set.thumb) {
    const url = URL.createObjectURL(set.thumb);
    pictures.push(url);
    link.append(make('img', { src: url, alt: '' }));
  }
  if (best) link.append(make('em', { textContent: 'Best' }));
  link.append(make('span', { textContent: setText(set) }));
  return link;
}

/** The colour most sets of a list have. */
function mainColour(sets) {
  const sums = {};
  for (const set of sets) { const colour = colourOf(find(set.exercise)); sums[colour] = (sums[colour] ?? 0) + 1; }
  return Object.entries(sums).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'yellow';
}

/** The week as a barbell: every day you trained is a plate, bigger with more sets. */
function weekBar(days) {
  const today = (new Date().getDay() + 6) % 7, wide = 343, slot = 41, first = 48;
  const name = i => new Date(2024, 0, i + 1).toLocaleDateString(undefined, { weekday: 'narrow' });
  const plates = days.map((sets, i) => {
    const x = first + i * slot, high = 46 + Math.min(sets.length, 10) * 5;
    const mark = sets.length ? `<g class="slide"><rect x="${x}" y="${56 - high / 2}" width="29" height="${high}" rx="7" fill="${COLOURS[mainColour(sets)]}" stroke="#111" stroke-width="2.6"/><text x="${x + 14.5}" y="57">${sets.length}</text></g>`
      : i > today ? '' : `<circle cx="${x + 14.5}" cy="56" r="3" fill="#111"/>`;
    return `${mark}<text class="day${i === today ? ' today' : ''}" x="${x + 14.5}" y="124">${name(i)}</text>`;
  });
  return `<svg viewBox="0 0 ${wide} 132" role="img" aria-label="${count(days.filter(day => day.length).length, 'day')} trained this week"><rect class="steel" x="-20" y="51" width="52" height="10"/><rect class="steel" x="26" y="45" width="${wide}" height="22"/><rect class="steel" x="24" y="34" width="14" height="44" rx="5"/>${plates.join('')}</svg>`;
}

export async function openLog() {
  const sets = await store.all();
  pictures.forEach(URL.revokeObjectURL);
  pictures = [];
  $('empty').hidden = sets.length > 0;
  $('week').hidden = !sets.length;

  const week = sets.filter(set => set.createdAt >= weekStart(Date.now())), row = streak(sets);
  star = find(sets.find(set => find(set.exercise))?.exercise) ?? EXERCISES.find(item => item.id === 'back-squat');
  $('log').dataset.colour = colourOf(star);
  $('hero').querySelector('h1').textContent = !sets.length ? 'No sets yet' : row > 1 ? `${row} weeks in a row` : week.length ? `${count(week.length, 'set')} this week` : 'Nothing yet this week';
  const { reps, volume } = totals(week, settings.unit);
  $('heroText').textContent = !sets.length ? '' : week.length ? `${row > 1 ? `${count(week.length, 'set')} this week, ` : ''}${count(reps, 'rep')}${volume ? `${row > 1 ? ',' : ' and'} ${formatNumber(volume)} ${settings.unit} lifted` : ''}` : `Last workout: ${dayName(sets[0].createdAt).toLowerCase()}`;
  if (sets.length) {
    $('weekBar').innerHTML = weekBar(daysOf(sets));
    $('parts').replaceChildren(...Object.entries(PARTS).map(([colour, name]) => {
      const n = week.filter(set => find(set.exercise) && colourOf(find(set.exercise)) === colour).length;
      const part = make('span', { className: n ? 'on' : '' }, make('i'), `${name}${n ? ` ${n}` : ''}`);
      part.dataset.colour = colour;
      return part;
    }));
  }

  const days = group(sets, set => new Date(set.createdAt).toDateString()), best = new Set(sets.slice(0, 200).filter(set => records(set, sets).length).map(set => set.id));
  $('history').replaceChildren(...[...days.values()].map(day => {
    const inOrder = [...day].reverse();
    const byExercise = group(inOrder, set => find(set.exercise)?.id ?? '');
    return make('section', { className: 'day' },
      make('header', {}, make('h2', { textContent: dayName(day[0].createdAt) }), make('span', { textContent: count(day.length, 'set') })),
      ...[...byExercise.values()].map(list => {
        const item = find(list[0].exercise);
        const top = list.reduce((best, set) => set.weight > best.weight || (set.weight === best.weight && set.reps.length > best.reps.length) ? set : best);
        const text = make('span', {}, make('b', { textContent: item?.name ?? 'Unknown exercise' }), make('span', { textContent: list.length > 1 ? `Best: ${setText(top)}` : '' }));
        return make('div', { className: 'done' },
          make('a', { href: item ? `#exercise-${item.id}` : `#set-${list[0].id}` }, thumb(item), text),
          make('div', { className: 'clips' }, ...list.map(set => clip(set, best.has(set.id)))));
      }));
  }));
}

/** The figure does the exercise you did last. */
export function playLog() {
  $('heroMove').hidden = false;
  figure().exercise($('heroMove'), star, works => { $('heroMove').classList.toggle('ready', works); $('heroMove').hidden = !works; }, { controls: false });
}
$('heroMove').addEventListener('click', () => { if (star) location.hash = `exercise-${star.id}`; });

function group(list, key) {
  const groups = new Map();
  for (const item of list) {
    const name = key(item);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(item);
  }
  return groups;
}
