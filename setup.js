// Before a set: which exercise, how heavy, and where to put the phone.
import { $, arrow, make } from './dom.js';
import { MUSCLES, exercise as find } from './library.js';
import { MOVEMENTS, filming, isBlind } from './movements.js';
import { load } from './plates.js';
import { thumb } from './art.js';
import { pickExercise } from './browse.js';
import { choices } from './dialog.js';
import { askSet, logSet, setText } from './setlog.js';
import { active } from './workouts.js';
import { parseWeight, save, settings, stepWeight } from './settings.js';
import { unlock } from './voice.js';
import * as store from './store.js';

let sets = [], shownWeight = 0;
const last = () => sets.find(set => settings.exercise && find(set.exercise)?.id === find(settings.exercise)?.id);

function showWeight() {
  const weight = parseWeight($('weight').value);
  const before = last();
  const item = find(settings.exercise), { kind, svg, words } = load(item, weight ?? 0, settings.unit, { bar: settings.bar || undefined, before: shownWeight });
  if (weight !== null) shownWeight = weight;
  $('loadPicture').hidden = !svg;
  if ($('loadPicture').innerHTML !== svg) $('loadPicture').innerHTML = svg;
  $('loadPicture').dataset.kind = kind;
  $('loadWords').textContent = words;
  $('weightUnit').textContent = settings.unit;
  $('weightHint').textContent = weight === null ? 'Enter a number from 0 to 999' : before ? `Last time: ${setText(before)}` : weight ? '' : 'Bodyweight';
  $('weightHint').classList.toggle('wrong', weight === null);
  $('openCamera').disabled = $('justLog').disabled = weight === null;
}
/** The weight to begin with: last time's, or none for exercises that usually have none. */
const usual = () => last()?.weight ?? (['Bodyweight', 'Cardio machine', 'Band'].includes(find(settings.exercise)?.gear) ? 0 : settings.weight);
const putWeight = weight => { $('weight').value = weight ? String(weight) : ''; showWeight(); };

function showExercise() {
  const item = find(settings.exercise);
  $('newExercise').replaceChildren(thumb(item), make('span', {},
    make('b', { textContent: item?.name ?? 'Detect automatically' }),
    make('span', { textContent: item ? `${MUSCLES[item.muscle]}, ${item.gear.toLowerCase()}` : 'Tap to choose. The count is most reliable when you do.' })), arrow());
  const blind = !!item && isBlind(item.movement);
  $('openCamera').hidden = blind;
  $('justLog').hidden = !item;
  $('justLog').textContent = blind ? 'Log a set' : 'Just log it';
  $('justLog').classList.toggle('plain', !blind);
  $('newOptions').hidden = blind;
  $('newTip').textContent = blind ? 'The camera can’t follow this one well enough, so you write it down.' : item ? filming(item.movement) + (MOVEMENTS[item.movement].faint ? ' This movement is small, so check the count afterwards.' : '')
    : 'Put the phone 2 to 3 metres away, in front of you and off to one side. Your whole body should be in the picture.';
  const recent = [...new Set(sets.map(set => find(set.exercise)?.id).filter(Boolean))].filter(id => id !== item?.id).slice(0, 8);
  $('recent').replaceChildren(...recent.map(id => {
    const button = make('button', { textContent: find(id).name });
    button.addEventListener('click', () => choose(id));
    return button;
  }));
}

/** Changing the exercise also brings back the weight used last time. */
function choose(id) {
  save({ exercise: id });
  const before = last();
  if (before) save({ unit: before.unit });
  putWeight(usual());
  showExercise();
  showWeight();
}

export async function openSetup() {
  sets = await store.all();
  if (settings.exercise && !find(settings.exercise)) save({ exercise: '' });
  shownWeight = 0;
  putWeight(usual());
  $('sound').checked = settings.sound;
  $('byHand').checked = settings.byHand;
  choices($('timerChoice'), [[3, '3'], [5, '5'], [10, '10']], settings.countdown, countdown => save({ countdown }));
  showExercise();
}

$('newExercise').addEventListener('click', async () => {
  const id = await pickExercise({ detect: true });
  if (id !== null) choose(id);
});
$('weight').addEventListener('input', showWeight);
$('weight').addEventListener('focus', () => $('weight').select());
$('weight').addEventListener('keydown', event => { if (event.key === 'Enter') $('weight').blur(); });
$('less').addEventListener('click', () => putWeight(stepWeight(parseWeight($('weight').value) ?? 0, -1, settings.unit)));
$('more').addEventListener('click', () => putWeight(stepWeight(parseWeight($('weight').value) ?? 0, 1, settings.unit)));
$('openCamera').addEventListener('click', () => {
  save({ weight: parseWeight($('weight').value), sound: $('sound').checked, byHand: $('byHand').checked });
  unlock();
  location.hash = 'record';
});
$('justLog').addEventListener('click', async () => {
  const weight = parseWeight($('weight').value), exercise = settings.exercise;
  unlock();
  const answer = await askSet(exercise, last());
  if (!answer) return;
  save({ weight });
  const set = await logSet({ exercise, weight, workout: active()?.id, ...answer });
  location.hash = `done-${set.id}`;
});
