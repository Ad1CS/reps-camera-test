// The training log: this week at a glance, then every workout with its videos.
import { $, make } from './dom.js';
import { MUSCLES, exercise as find } from './library.js';
import { thumb } from './art.js';
import { count, formatNumber, settings } from './settings.js';
import { numbers, setText } from './setlog.js';
import { past } from './workouts.js';
import { me } from './account.js';
import { sharePill } from './share.js';
import { totals, weekStart } from './edit.js';
import { records, streak, week as daysOf } from './insights.js';
import { figure } from './player.js';
import * as store from './store.js';

const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 13 4.5 4.5L19 7.5"/></svg>';
let pictures = [], trained = [[], []];

export function dayName(time) {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  const date = new Date(time), thisYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', ...(thisYear ? {} : { year: 'numeric' }) });
}

function clip(set, best) {
  const link = make('a', { href: `#set-${set.id}`, className: set.video === false ? 'plain' : '' });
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

/** The seven days, with the trained ones ticked. */
function showDays(days) {
  const today = (new Date().getDay() + 6) % 7, name = (i, weekday) => new Date(2024, 0, i + 1).toLocaleDateString(undefined, { weekday });
  $('days').replaceChildren(...days.map((sets, i) => {
    const day = make('li', { className: `${sets.length ? 'on' : ''} ${i === today ? 'today' : ''}` }, make('i', { innerHTML: sets.length ? CHECK : '' }), name(i, 'narrow'));
    day.setAttribute('aria-label', `${name(i, 'long')}: ${sets.length ? count(sets.length, 'set') : 'no sets'}`);
    return day;
  }));
}

export async function openLog() {
  const sets = await store.all();
  pictures.forEach(URL.revokeObjectURL);
  pictures = [];
  $('empty').hidden = sets.length > 0;
  $('week').hidden = $('heroStats').hidden = !sets.length;

  const week = sets.filter(set => set.createdAt >= weekStart(Date.now())), row = streak(sets);
  const { reps, volume } = totals(week, settings.unit), done = week.map(set => find(set.exercise)).filter(Boolean);
  trained = [[...new Set(done.map(item => item.muscle))], [...new Set(done.flatMap(item => item.others))]];
  $('hero').querySelector('h1').textContent = sets.length ? 'This week' : 'No sets yet';
  $('heroText').textContent = sets.length && !week.length ? `Last workout: ${dayName(sets[0].createdAt)}` : '';
  $('heroStats').replaceChildren(...numbers([[week.length, week.length === 1 ? 'set' : 'sets'],
    ...(week.length ? [[formatNumber(reps), reps === 1 ? 'rep' : 'reps']] : []), ...(volume ? [[formatNumber(volume), `${settings.unit} lifted`]] : []), ...(row > 1 ? [[row, 'weeks in a row']] : [])]));
  showDays(daysOf(sets));

  const days = group(sets, set => new Date(set.createdAt).toDateString()), best = new Set(sets.slice(0, 200).filter(set => records(set, sets).length).map(set => set.id));
  const names = new Map(past().map(workout => [workout.id, workout]));
  $('history').replaceChildren(...[...days.values()].map(day => {
    const workouts = [...new Set(day.map(set => set.workout))].filter(id => names.has(id)).map(id => make('a', { className: 'did', href: `#finished-${id}`, textContent: names.get(id).name }));
    const inOrder = [...day].reverse();
    const byExercise = group(inOrder, set => find(set.exercise)?.id ?? '');
    return make('section', { className: 'day' },
      make('header', {}, make('h2', { textContent: dayName(day[0].createdAt) }), make('span', { textContent: count(day.length, 'set') })), ...(workouts.length ? [make('p', { className: 'dids' }, ...workouts)] : []),
      // Sets that aren't part of a workout can be shared as a day, for a week.
      ...(me() && Date.now() - day[0].createdAt < 7 * 86_400_000 && day.some(set => !names.has(set.workout)) ? [sharePill(`day-${new Date(day[0].createdAt).setHours(0, 0, 0, 0)}`)] : []),
      ...[...byExercise.values()].map(list => {
        const item = find(list[0].exercise);
        const top = list.reduce((best, set) => set.weight > best.weight || (set.weight === best.weight && (set.seconds ?? set.reps.length) > (best.seconds ?? best.reps.length)) ? set : best);
        const text = make('span', {}, make('b', { textContent: item?.name ?? 'Unknown exercise' }), make('span', { textContent: list.length > 1 ? `Best: ${setText(top)}` : '' }));
        return make('div', { className: 'done' },
          make('a', { href: item ? `#exercise-${item.id}` : `#set-${list[0].id}` }, thumb(item), text),
          make('div', { className: 'clips' }, ...list.map(set => clip(set, best.has(set.id)))));
      }));
  }));
}

/** The body next to the numbers, with this week's muscles in red. */
export function playLog() {
  const [main] = trained, label = main.length ? `Trained this week: ${main.map(muscle => MUSCLES[muscle].toLowerCase()).join(', ')}` : 'No muscles trained this week';
  $('heroMove').hidden = false;
  figure().stand($('heroMove'), ...trained, label, works => { $('heroMove').classList.toggle('ready', works); $('heroMove').hidden = !works; });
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
