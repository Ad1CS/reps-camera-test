// The training log: the last seven days at a glance, then every workout with its shape, its numbers and its videos.
import { $, make } from './dom.js';
import { exercise as find } from './library.js';
import { count, settings } from './settings.js';
import { numbers, setText } from './setlog.js';
import { inWords, nameOf, statsOf, toGroups } from './friends-data.js';
import { past } from './workouts.js';
import { me } from './account.js';
import { sharePill } from './share.js';
import { shape } from './shape.js';
import { lastDays, records, streak } from './insights.js';
import * as store from './store.js';

const PAGE = 12, DAY = 86_400_000;
let pictures = [], shown = PAGE;
/** The workouts whose sets are unfolded. They stay that way when you come back. */
const open = new Set();

export function dayName(time) {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / DAY);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  const date = new Date(time), thisYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, { weekday: 'long', ...(days < 7 ? {} : { day: 'numeric', month: 'long' }), ...(thisYear || days < 7 ? {} : { year: 'numeric' }) });
}

/** A set with a video, as a small picture. */
function clip(set) {
  const link = make('a', { href: `#set-${set.id}` });
  link.setAttribute('aria-label', `Video: ${find(set.exercise)?.name ?? 'set'}, ${setText(set)}`);
  if (set.thumb) {
    const url = URL.createObjectURL(set.thumb);
    pictures.push(url);
    link.append(make('img', { src: url, alt: '' }));
  }
  link.append(make('span', { textContent: setText(set) }));
  return link;
}

/** Every set with its weight, grouped by exercise. Each leads to its own page. */
export function setList(sets, all) {
  return make('dl', { className: 'all-sets' }, ...[...group(sets, set => find(set.exercise)?.id ?? '')].flatMap(([id, list]) => [
    make('dt', {}, id ? make('a', { href: `#exercise-${id}`, textContent: find(id).name }) : 'Unknown exercise'),
    chips(list, all)]));
}
export const chips = (sets, all) => make('dd', {}, ...sets.map(set => {
  const best = records(set, all).length > 0, link = make('a', { href: `#set-${set.id}`, className: best ? 'best' : '', textContent: setText(set) });
  if (best) link.setAttribute('aria-label', `${setText(set)}, a personal best`);
  return link;
}));

function card({ id, workout, sets }, all) {
  const inOrder = [...sets].reverse(), groups = toGroups(inOrder, all), clips = inOrder.filter(set => set.video !== false), at = inOrder[0].createdAt;
  const title = make('h2'), name = workout?.name ?? nameOf(sets), minutes = workout ? Math.max(1, Math.round((workout.ended - workout.id) / 60_000)) : 0;
  title.append(workout ? make('a', { href: `#finished-${workout.id}`, textContent: name }) : name);
  const node = make('article', { className: 'day' }, make('header', {}, make('b', { textContent: dayName(at) }), make('span', { textContent: minutes ? `${minutes} min` : '' })), title);
  if (groups.length) node.append(shape(groups, { words: inWords(groups, settings.unit) }), make('dl', { className: 'stats three' }, ...numbers(statsOf(groups, settings.unit))));
  if (clips.length) node.append(make('div', { className: 'clips' }, ...clips.map(clip)));

  const holder = make('div'), toggle = make('button');
  const draw = () => { const on = open.has(id); toggle.textContent = on ? 'Hide sets' : 'Show sets'; toggle.setAttribute('aria-expanded', on); holder.replaceChildren(...(on ? [setList(inOrder, all)] : [])); };
  toggle.addEventListener('click', () => { if (!open.delete(id)) open.add(id); draw(); });
  draw();
  // For a week, a workout or the other sets of a day can still be shared from here.
  const key = workout ? `workout-${workout.id}` : `day-${new Date(at).setHours(0, 0, 0, 0)}`;
  node.append(holder, make('footer', { className: 'acts' }, toggle, ...(me() && Date.now() - at < 7 * DAY && groups.length ? [sharePill(key)] : [])));
  return node;
}

function showWeek(sets, sessions) {
  const days = lastDays(sets), most = Math.max(...days.map(list => list.length), 1), recent = sessions.filter(({ sets: [last] }) => days.some(list => list.includes(last))).length, row = streak(sets), now = new Date();
  $('weekText').replaceChildren(...(recent ? [make('b', { textContent: count(recent, 'workout') }), ` in the last seven days${row > 1 ? `, ${row} weeks in a row` : ''}`] : ['No workouts in the last seven days. The last one was ', make('b', { textContent: dayName(sets[0].createdAt) })]));
  $('days').replaceChildren(...days.map((list, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i), bar = make('i');
    bar.style.height = `${list.length ? 10 + 34 * list.length / most : 2}px`;
    const day = make('li', { className: list.length ? i === 6 ? 'now' : 'on' : '' }, bar, make('span', { textContent: date.toLocaleDateString(undefined, { weekday: 'narrow' }) }));
    day.setAttribute('aria-label', `${date.toLocaleDateString(undefined, { weekday: 'long' })}: ${list.length ? count(list.length, 'set') : 'no sets'}`);
    return day;
  }));
}

export async function openLog() {
  const all = await store.all();
  pictures.forEach(URL.revokeObjectURL);
  pictures = [];
  $('empty').hidden = all.length > 0;
  $('week').hidden = !all.length;

  // Every finished workout, and the other sets of each day together.
  const finished = new Map(past().map(workout => [workout.id, workout]));
  const sessions = [...group(all, set => finished.has(set.workout) ? set.workout : `day ${new Date(set.createdAt).toDateString()}`)].map(([id, sets]) => ({ id, workout: finished.get(id), sets }));
  if (all.length) showWeek(all, sessions);
  const draw = () => {
    const more = make('button', { className: 'button plain', textContent: 'Show older workouts' });
    more.addEventListener('click', () => { shown += PAGE; draw(); });
    $('history').replaceChildren(...sessions.slice(0, shown).map(session => card(session, all)), ...(sessions.length > shown ? [make('div', { className: 'stack' }, more)] : []));
  };
  draw();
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
