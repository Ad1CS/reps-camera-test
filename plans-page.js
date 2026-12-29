// The Workouts tab: what to train today, your own workouts, the ready-made plans, and making your own.
import { $, arrow, make } from './dom.js';
import { MUSCLES, exercise as find } from './library.js';
import { isTimed } from './movements.js';
import { thumb } from './art.js';
import { pickExercise } from './browse.js';
import { confirm } from './dialog.js';
import { suggest, tired } from './progress-data.js';
import { setText } from './setlog.js';
import { count } from './settings.js';
import { unlock } from './voice.js';
import * as store from './store.js';
import * as workouts from './workouts.js';

const MAIN = ['push', 'pull', 'legs', 'upper', 'lower', 'full-a', 'full-b'];
let current = null, draft = null;

const parts = items => [...new Set(items.map(({ exercise }) => find(exercise)?.muscle).filter(Boolean))];
const words = list => list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;

function row(plan) {
  const first = find(plan.items[0]?.exercise);
  return make('a', { className: 'item', href: `#workout-${plan.id}` }, thumb(first), make('span', {}, make('b', { textContent: plan.name }), make('span', { textContent: `${count(plan.items.length, 'exercise')}, about ${workouts.minutes(plan.items)} min` })), arrow());
}

export async function openWorkouts() {
  const sets = await store.all(), own = workouts.own();
  // Your own workouts count too, once there are enough of them to choose from.
  const best = suggest(own.length > 1 ? own : workouts.PLANS.filter(plan => MAIN.includes(plan.id)), sets);
  const state = tired(sets), rested = best ? parts(best.items).filter(muscle => !(state[muscle]?.level > 0.3)) : [];
  $('today').replaceChildren(...(best ? [make('a', { className: 'card', href: `#workout-${best.id}` },
    make('span', {}, make('small', { textContent: 'Today' }), make('b', { textContent: best.name }),
      make('span', { textContent: !sets.length ? 'A good place to start.' : rested.length ? `Your ${words(rested.slice(0, 3).map(muscle => MUSCLES[muscle].toLowerCase()))} ${rested.length > 1 || /s$/.test(rested[0]) ? 'are' : 'is'} rested.` : 'The most rested muscles you have.' })),
    thumb(find(best.items[0].exercise)))] : []));
  $('mine').replaceChildren(...(own.length ? own.map(row) : [make('p', { className: 'note', textContent: 'Make your own, or open a plan and change it.' })]));
  $('plans').replaceChildren(...workouts.PLANS.map(row));
}

/** @returns false if it doesn't exist */
export async function openWorkout(id) {
  current = workouts.byId(id);
  if (!current) return false;
  const sets = await store.all(), page = $('workout'), mine = workouts.own().some(item => item.id === id);
  page.querySelector('h1').textContent = page.querySelector('.nav > b').textContent = current.name;
  $('workoutAbout').textContent = `${current.about ? `${current.about} ` : ''}About ${workouts.minutes(current.items)} minutes.`;
  $('workoutEdit').textContent = mine ? 'Edit' : 'Change';
  $('workoutItems').replaceChildren(...current.items.map(item => {
    const exercise = find(item.exercise), last = sets.find(set => find(set.exercise)?.id === item.exercise);
    return make('a', { className: 'item', href: `#exercise-${item.exercise}` }, thumb(exercise), make('span', {}, make('b', { textContent: exercise.name }), make('span', { textContent: `${workouts.goalText(item)}${last ? `, last time ${setText(last)}` : ''}` })));
  }));
  $('workoutStart').textContent = workouts.active() ? 'Go to your workout' : 'Start workout';
  return true;
}
$('workoutStart').addEventListener('click', () => {
  unlock();
  if (!workouts.active()) workouts.begin(current);
  location.hash = 'go';
});
$('workoutEdit').addEventListener('click', () => { location.hash = `edit-${current.id}`; });

// ---------- Making and changing ----------

const NUMBER = (value, low, high) => Math.max(low, Math.min(high, value));
function showItems() {
  $('editItems').replaceChildren(...draft.items.map((item, i) => {
    const exercise = find(item.exercise), timed = isTimed(exercise.movement), big = timed && item.goal >= 120;
    const button = (text, label, act) => { const node = make('button', { textContent: text }); node.setAttribute('aria-label', label); node.addEventListener('click', () => { act(); showItems(); }); return node; };
    const field = (label, value, change) => make('span', { className: 'pair' }, button('−', `Fewer ${label}`, () => change(-1)), make('b', { textContent: value }), button('+', `More ${label}`, () => change(1)));
    return make('div', { className: 'group plan' },
      make('div', { className: 'row' }, thumb(exercise), make('b', { textContent: exercise.name }),
        make('span', { className: 'pair' }, ...(i ? [button('↑', `Move ${exercise.name} up`, () => { draft.items.splice(i - 1, 0, ...draft.items.splice(i, 1)); })] : []), button('✕', `Remove ${exercise.name}`, () => { draft.items.splice(i, 1); }))),
      make('div', { className: 'row two' }, make('span', {}, 'Sets', field('sets', item.sets, by => { item.sets = NUMBER(item.sets + by, 1, 12); })),
        make('span', {}, timed ? 'Time' : 'Reps', field(timed ? 'time' : 'reps', timed ? big ? `${Math.round(item.goal / 60)} min` : `${item.goal} s` : item.goal, by => { item.goal = timed ? NUMBER(item.goal + by * (item.goal + by >= 120 ? 60 : 5), 5, 7200) : NUMBER(item.goal + by, 1, 100); }))));
  }));
  $('editNote').textContent = draft.items.length ? `About ${workouts.minutes(draft.items)} minutes.` : 'Add a few exercises to get started.';
}
export function openEdit(id) {
  const from = id === 'new' ? null : workouts.byId(id);
  if (id !== 'new' && !from) return false;
  const mine = from && workouts.own().some(item => item.id === id);
  draft = { id: mine ? from.id : `own-${Date.now()}`, name: from ? mine ? from.name : `My ${from.name.toLowerCase()}` : '', items: structuredClone(from?.items ?? []) };
  $('edit').querySelector('.nav > b').textContent = mine ? 'Edit workout' : 'New workout';
  $('editName').value = draft.name;
  $('editDelete').hidden = !mine;
  showItems();
  return true;
}
$('editAdd').addEventListener('click', async () => {
  const id = await pickExercise();
  if (!id) return;
  if (draft.items.some(item => item.exercise === id)) return void ($('editNote').textContent = 'That exercise is already in there.');
  const { movement, area } = find(id);
  draft.items.push({ exercise: id, sets: area === 'cardio' ? 1 : 3, goal: isTimed(movement) ? area === 'cardio' ? 600 : 30 : 10 });
  showItems();
});
$('editSave').addEventListener('click', () => {
  if (!draft.items.length) return void ($('editNote').textContent = 'Add at least one exercise first.');
  workouts.saveOwn({ ...draft, name: $('editName').value.trim() || 'My workout' });
  location.hash = `workout-${draft.id}`;
});
$('editDelete').addEventListener('click', async () => {
  if (!await confirm('Delete this workout?', 'Sets you did with it stay in your log.', 'Delete')) return;
  workouts.removeOwn(draft.id);
  location.hash = 'workouts';
});
