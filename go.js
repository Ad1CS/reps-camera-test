// The workout that's going on: every exercise with its sets, ticked off one by one, and the summary at the end.
import { $, make } from './dom.js';
import { exercise as find } from './library.js';
import { isBlind, isTimed } from './movements.js';
import { thumb } from './art.js';
import { pickExercise } from './browse.js';
import { confirm } from './dialog.js';
import { inWords, statsOf, toGroups } from './friends-data.js';
import { records } from './insights.js';
import { showFacts } from './done.js';
import { setList } from './log.js';
import { shape } from './shape.js';
import { startRest, stopRest } from './rest.js';
import { logSet, numbers, parseReps, parseTime, setText } from './setlog.js';
import { clock, convert, parseWeight, save, settings, stepWeight } from './settings.js';
import { shareCard } from './card.js';
import { shareButton } from './share.js';
import { fanfare, unlock } from './voice.js';
import * as store from './store.js';
import * as workouts from './workouts.js';

const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 13 4.5 4.5L19 7.5"/></svg>';
const CAMERA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7h11v10h-11zM14.5 10.5l6-3v9l-6-3"/></svg>';
let going = null, sets = [], timer = 0, typed = {}, finished = null;

const doneOf = item => sets.filter(set => set.workout === going.id && find(set.exercise)?.id === item.exercise).reverse();
/** The sets of the last time this exercise was done, in order. */
function before(item) {
  const older = sets.filter(set => set.workout !== going.id && find(set.exercise)?.id === item.exercise);
  if (!older.length) return [];
  const day = new Date(older[0].createdAt).toDateString();
  return older.filter(set => new Date(set.createdAt).toDateString() === day).reverse();
}

const MINUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>', PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>';
/** A number with a minus and a plus, big enough for tired hands. */
function pad(input, unit, step) {
  const button = (icon, way) => { const node = make('button', { innerHTML: icon }); node.setAttribute('aria-label', `${way < 0 ? 'Less' : 'More'}: ${input.getAttribute('aria-label')}`); node.addEventListener('click', () => { input.value = step(input.value, way); input.dispatchEvent(new Event('input')); }); return node; };
  return make('div', { className: 'pad' }, button(MINUS, -1), input, button(PLUS, 1), make('small', { textContent: unit }));
}

/** One set. The next one to do (`now`) is large, the others are lines of a table. */
function line(item, k, done, last, now, film) {
  const exercise = find(item.exercise), timed = isTimed(exercise.movement), minutes = exercise.area === 'cardio', set = done[k], key = `${item.exercise} ${k}`;
  const old = last[Math.min(k, last.length - 1)], model = done.at(-1) ?? old;
  const kept = typed[key] ?? {}, same = model && model.unit === settings.unit;
  const field = (name, value, label, mode) => {
    const input = make('input', { type: 'text', value, autocomplete: 'off', maxLength: 6, disabled: !!set });
    input.inputMode = mode;
    input.setAttribute('aria-label', `${label}, set ${k + 1}`);
    input.addEventListener('focus', () => input.select());
    input.addEventListener('input', () => { (typed[key] ??= {})[name] = input.value; input.classList.remove('wrong'); });
    return input;
  };
  const amount = set ? timed ? clock(set.seconds) : set.reps.length : kept.amount ?? (timed ? clock(old?.seconds ?? item.goal) : item.goal);
  const weight = field('weight', set ? set.weight || '' : kept.weight ?? (same && model.weight ? model.weight : ''), `Weight in ${settings.unit}`, 'decimal'), much = field('amount', amount, timed ? 'Time' : 'Reps', 'numeric');
  weight.placeholder = '–';
  const tick = make('button', now ? { className: 'tick button', textContent: 'Save set' } : { className: 'tick', innerHTML: CHECK });
  tick.setAttribute('aria-pressed', !!set);
  tick.setAttribute('aria-label', set ? `Undo set ${k + 1} of ${exercise.name}` : `Set ${k + 1} of ${exercise.name} done`);
  tick.addEventListener('click', async () => {
    unlock();
    if (set) {
      if (set.video !== false) return void (location.hash = `set-${set.id}`);
      await store.remove(set.id);
    } else {
      const kilos = parseWeight(weight.value), value = timed ? parseTime(much.value, minutes) : parseReps(much.value);
      weight.classList.toggle('wrong', kilos === null);
      much.classList.toggle('wrong', value === null);
      if (kilos === null || value === null) return;
      tick.disabled = true;
      await logSet({ exercise: item.exercise, weight: kilos, workout: going.id, ...(timed ? { seconds: value } : { reps: value }) });
      delete typed[key];
      startRest();
    }
    await draw();
  });
  if (now) {
    const amountStep = (value, way) => timed ? clock(Math.max(5, (parseTime(value, minutes) ?? 0) + way * (minutes ? 60 : 5))) : Math.max(1, (parseReps(value) ?? 0) + way);
    return make('li', { className: 'now' }, make('p', {}, make('b', { textContent: `Set ${k + 1} of ${Math.max(item.sets, k + 1)}` }), make('span', { textContent: old ? `Last time ${setText(old)}` : 'First time' })),
      make('div', { className: 'pads' }, pad(weight, settings.unit, (value, way) => stepWeight(parseWeight(value) ?? 0, way, settings.unit) || ''), pad(much, timed ? 'time' : 'reps', amountStep)),
      make('div', { className: 'two' }, ...(film ? [film] : []), tick));
  }
  return make('li', { className: set ? 'did' : '' }, make('span', { textContent: k + 1 }), make('span', { textContent: old ? setText(old).replace(` ${old.unit}`, '') : '–' }), weight, much, tick);
}

function card(item, i, items) {
  const exercise = find(item.exercise), done = doneOf(item), last = before(item), timed = isTimed(exercise.movement), current = items.find(other => doneOf(other).length < other.sets) === item;
  const film = make('button', current ? { className: 'button plain', textContent: 'Film it' } : { className: 'film', innerHTML: CAMERA }), more = make('button', { textContent: 'Add set' }), less = make('button', { textContent: done.length >= item.sets || item.sets === 1 ? 'Remove exercise' : 'Remove set' });
  film.setAttribute('aria-label', `Film a set of ${exercise.name}`);
  film.addEventListener('click', () => { const model = done.at(-1) ?? last[0]; unlock(); save({ exercise: item.exercise, ...(model ? { weight: model.weight, unit: model.unit } : {}) }); location.hash = 'new'; });
  const change = work => { work(); workouts.setActive(going); draw(); };
  more.addEventListener('click', () => change(() => { item.sets = Math.max(item.sets, done.length) + 1; }));
  less.addEventListener('click', async () => {
    if (item.sets > 1 && done.length < item.sets) return change(() => { item.sets--; });
    if (done.length && !await confirm('Remove this exercise?', 'Its sets stay in your log.', 'Remove')) return;
    change(() => { going.items = going.items.filter(other => other !== item); });
  });
  const node = make('section', { className: `part exercise-card${current ? ' current' : ''}` },
    make('header', {}, make('a', { href: `#exercise-${item.exercise}` }, thumb(exercise), make('span', {}, make('b', { textContent: exercise.name }), make('span', { textContent: workouts.goalText(item) }))), ...(isBlind(exercise.movement) || current ? [] : [film])),
    make('ol', { className: 'sets' }, make('li', { className: 'head' }, ...['Set', 'Last time', settings.unit, timed ? 'Time' : 'Reps', ''].map(text => make('span', { textContent: text }))),
      ...Array.from({ length: Math.max(item.sets, done.length) }, (_, k) => line(item, k, done, last, current && k === done.length, isBlind(exercise.movement) ? null : film))),
    make('footer', {}, more, less));
  node.classList.toggle('complete', done.length >= item.sets);
  return node;
}

async function draw() {
  const all = await store.all();
  if (!going) return;
  sets = all;
  $('goItems').replaceChildren(...going.items.map(card));
  $('go').querySelector('h1').textContent = going.name;
  const groups = going.items.map(plannedShape), total = sets.filter(set => set.workout === going.id).length, planned = groups.reduce((sum, group) => sum + group.sets.length, 0);
  $('goShape').hidden = !groups.length;
  $('goShape').replaceChildren(shape(groups, { high: 104, words: `${total} of ${planned} sets done` }));
}
/** The sets of an exercise for the shape: the ones that are done, then pale ones as heavy as the last time. */
function plannedShape(item) {
  const done = doneOf(item), last = before(item), timed = isTimed(find(item.exercise).movement), [mine = { exercise: item.exercise, top: 0, sets: [] }] = toGroups(done, sets), [then] = last.length ? toGroups(last, sets) : [];
  const next = Array.from({ length: Math.max(0, item.sets - mine.sets.length) }, (_, i) => { const model = last[Math.min(mine.sets.length + i, last.length - 1)] ?? done.at(-1); return { kilos: model ? convert(model.weight || 0, model.unit, 'kg') : 0, reps: timed ? 0 : item.goal, seconds: timed ? item.goal : 0, next: true }; });
  return { ...mine, top: Math.max(mine.top, then?.top ?? 0), sets: [...mine.sets, ...next] };
}
const showTime = () => { if (going) $('goTime').textContent = clock((Date.now() - going.id) / 1000); };

/** @returns false if no workout is going on */
export async function openGo() {
  going = workouts.active();
  if (!going) return false;
  await draw();
  showTime();
  clearInterval(timer);
  timer = setInterval(showTime, 1000);
  return true;
}
export function closeGo() { clearInterval(timer); going = null; }

$('goAdd').addEventListener('click', async () => {
  const id = await pickExercise();
  if (!id || !going) return;
  if (!going.items.some(item => item.exercise === id)) {
    const { movement, area } = find(id);
    going.items.push({ exercise: id, sets: area === 'cardio' ? 1 : 3, goal: isTimed(movement) ? area === 'cardio' ? 600 : 30 : 10 });
    workouts.setActive(going);
  }
  await draw();
  $('goItems').lastElementChild.scrollIntoView({ block: 'center' });
});
$('goCancel').addEventListener('click', async () => {
  const some = sets.some(set => set.workout === going.id);
  if (!await confirm('Discard this workout?', some ? 'The sets you’ve done stay in your log.' : 'Nothing has been logged yet.', 'Discard')) return;
  stopRest();
  workouts.cancel();
  location.hash = 'workouts';
});
$('goFinish').addEventListener('click', async () => {
  const { id } = going, some = sets.filter(set => set.workout === id).length, planned = going.items.reduce((sum, item) => sum + item.sets, 0);
  if (!some) return $('goCancel').click();
  if (some < planned && !await confirm('Finish now?', `You’ve done ${some} of ${planned} sets.`, 'Finish')) return;
  stopRest();
  workouts.finish(going);
  location.hash = `finished-${id}`;
});

/** The line above the tabs while a workout is going on. */
export function showGoing(visible) {
  const now = visible && workouts.active();
  $('going').hidden = !now;
  if (now) $('going').querySelector('span').textContent = now.name;
}

// ---------- The summary ----------

/** @returns false if there's no such workout */
export async function openFinished(id) {
  const all = await store.all(), entry = workouts.past().find(item => item.id === Number(id)), mine = all.filter(set => set.workout === Number(id)).reverse();
  if (!mine.length) return false;
  const minutes = Math.max(1, Math.round(((entry?.ended ?? mine.at(-1).createdAt) - Number(id)) / 60_000)), groups = toGroups(mine, all);
  const best = mine.flatMap(set => records(set, all).map(({ title, text }) => [`${find(set.exercise).name}: ${title.toLowerCase()}`, text, 'best']));
  const day = new Date(Number(id)).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  finished = { name: entry?.name ?? 'Workout', day, stats: statsOf(groups, settings.unit, minutes), groups, unit: settings.unit };
  $('finished').querySelector('h1').textContent = finished.name;
  $('finishedDay').textContent = day;
  $('finishedShape').replaceChildren(...(groups.length ? [shape(groups, { high: 150, words: inWords(groups, settings.unit) })] : []));
  $('finishedStats').replaceChildren(...(groups.length ? numbers(finished.stats) : []));
  showFacts($('finishedFacts'), best.slice(0, 4));
  $('finishedFacts').parentElement.hidden = !best.length;
  await shareButton($('finishedPost'), `workout-${id}`);
  $('finishedList').replaceChildren(setList(mine, all));
  // Fresh out of the gym, not when looking at it again later.
  if (best.length && entry && Date.now() - entry.ended < 4000) fanfare();
  return true;
}
$('finishedShare').addEventListener('click', async () => {
  $('finishedShare').disabled = true;
  try { await shareCard(finished); } finally { $('finishedShare').disabled = false; }
});
