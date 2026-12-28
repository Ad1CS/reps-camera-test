// The training log: this week at a glance, then every workout with its videos.
import { $, make } from './dom.js';
import { exercise as find } from './library.js';
import { bodies, thumb } from './art.js';
import { count, formatNumber, formatWeight, settings } from './settings.js';
import { totals, weekStart } from './edit.js';
import * as store from './store.js';

let pictures = [];

export function dayName(time) {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  const date = new Date(time), thisYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', ...(thisYear ? {} : { year: 'numeric' }) });
}
export const setText = set => set.weight ? `${formatWeight(set.weight, set.unit)} × ${set.reps.length}` : count(set.reps.length, 'rep');

function clip(set) {
  const link = make('a', { href: `#set-${set.id}` });
  link.setAttribute('aria-label', `Set: ${setText(set)}`);
  if (set.thumb) {
    const url = URL.createObjectURL(set.thumb);
    pictures.push(url);
    link.append(make('img', { src: url, alt: '' }));
  }
  link.append(make('span', { textContent: setText(set) }));
  return link;
}

export async function openLog() {
  const sets = await store.all();
  pictures.forEach(URL.revokeObjectURL);
  pictures = [];
  $('empty').hidden = sets.length > 0;

  const week = sets.filter(set => set.createdAt >= weekStart(Date.now()));
  $('week').hidden = !sets.length;
  if (sets.length) {
    const done = week.map(set => find(set.exercise)).filter(Boolean);
    const main = [...new Set(done.map(item => item.muscle))];
    $('weekBody').innerHTML = bodies(main, done.flatMap(item => item.others));
    const { reps, volume } = totals(week, settings.unit);
    $('weekNumbers').replaceChildren(...[[count(week.length, 'set'), 'This week'], [formatNumber(reps), 'Reps'], [`${formatNumber(volume)} ${settings.unit}`, 'Total weight']]
      .map(([number, label]) => make('div', {}, make('dt', { textContent: label }), make('dd', { textContent: number }))));
  }

  const days = group(sets, set => new Date(set.createdAt).toDateString());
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
          make('div', { className: 'clips' }, ...list.map(clip)));
      }));
  }));
}

function group(list, key) {
  const groups = new Map();
  for (const item of list) {
    const name = key(item);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(item);
  }
  return groups;
}
