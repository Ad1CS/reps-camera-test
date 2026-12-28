// The list of saved sets, the New set screen and Settings.
import { EXERCISES } from './form.js';
import { drawFigure, viewBox } from './figure.js';
import { clock, count, formatNumber, formatWeight, parseWeight, save, settings, stepWeight } from './settings.js';
import { heaviest, totals, weekStart } from './edit.js';
import { duration, title } from './overlay.js';
import { choices, confirm } from './dialog.js';
import { unlock } from './voice.js';
import { settings as cameraSettings } from './camera.js';
import * as store from './store.js';

const $ = id => document.getElementById(id);
const UNITS = { kg: 'kg', lb: 'lb' };
const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4 8 8-8 8"/></svg>';
const make = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
let pictures = [];

// ---------- Your sets ----------

function dayName(time) {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return new Date(time).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
}

function row(set, detail) {
  const link = make('a', { href: `#set-${set.id}` });
  let picture;
  if (set.thumb) {
    const url = URL.createObjectURL(set.thumb);
    pictures.push(url);
    picture = make('img', { className: 'shot', src: url, alt: '' });
  } else {
    picture = make('span', { className: 'shot' });
  }
  const text = make('span', {}, make('strong', { textContent: set.exercise ? title(set) : 'Pick the exercise' }),
    make('span', { className: 'result', textContent: `${formatWeight(set.weight, set.unit)}, ${count(set.reps.length, 'rep')}` }),
    make('span', { textContent: detail }));
  link.append(picture, text);
  link.insertAdjacentHTML('beforeend', ARROW);
  return make('li', {}, link);
}

/** @returns whether there are any sets, so the welcome figure knows to move. */
export async function openSets() {
  const sets = await store.all();
  pictures.forEach(URL.revokeObjectURL);
  pictures = [];
  $('welcome').hidden = sets.length > 0;
  $('week').hidden = !sets.length;
  const history = $('history');
  history.replaceChildren();
  if (!sets.length) return false;

  const week = totals(sets.filter(set => set.createdAt >= weekStart(Date.now())), settings.unit);
  $('weekNumbers').replaceChildren(...[[week.sets, week.sets === 1 ? 'set' : 'sets'], [week.reps, week.reps === 1 ? 'rep' : 'reps'], [week.volume, `${settings.unit} lifted`]]
    .map(([number, label]) => make('div', {}, make('dt', { textContent: label }), make('dd', { textContent: formatNumber(number) }))));

  let day = null, list = null;
  for (const set of sets) {
    const name = dayName(set.createdAt);
    if (name !== day) {
      day = name;
      list = make('ul', { className: 'rows' });
      history.append(make('h2', { textContent: name }), list);
    }
    const time = new Date(set.createdAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    list.append(row(set, set.reps.length ? `${time}, ${clock(duration(set))} long` : time));
  }
  const best = heaviest(sets);
  if (best.length > 1 || sets.length > 3) {
    const bests = make('ul', { className: 'rows' });
    for (const set of best) bests.append(row(set, new Date(set.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })));
    if (best.length) history.append(make('h2', { textContent: 'Heaviest sets' }), bests);
  }
  return true;
}

// ---------- Learn ----------

$('list').innerHTML = Object.entries(EXERCISES).map(([id, exercise]) => `
  <li><a href="#${id}">
    <svg class="tile" viewBox="${viewBox(id)}" aria-hidden="true">${drawFigure(id, 1, { angle: false })}</svg>
    <span><strong>${exercise.name}</strong>${exercise.works}</span>${ARROW}
  </a></li>`).join('');

// ---------- New set ----------

export function fillExercises(select, first) {
  select.replaceChildren(new Option(first, ''), ...Object.entries(EXERCISES).map(([id, { name }]) => new Option(name, id)));
}
fillExercises($('newExercise'), 'Work it out');

function showWeight() {
  const weight = parseWeight($('weight').value);
  $('weightHint').textContent = weight === null ? 'Enter a number from 0 to 999' : weight ? settings.unit : 'Bodyweight';
  $('weightHint').classList.toggle('wrong', weight === null);
  $('openCamera').disabled = weight === null;
}
const putWeight = weight => { $('weight').value = weight ? String(weight) : ''; showWeight(); };

function showTip() {
  const exercise = EXERCISES[$('newExercise').value];
  $('newTip').textContent = exercise ? exercise.camera.text
    : 'Works with squats, push-ups, curls, shoulder presses, lunges and deadlifts. Stand at an angle to the phone, 2 to 3 metres away, with your whole body in the picture.';
}

export function openNew() {
  putWeight(settings.weight);
  $('newExercise').value = settings.exercise;
  $('sound').checked = settings.sound;
  choices($('unit'), UNITS, settings.unit, unit => { save({ unit }); showWeight(); });
  showTip();
}
$('weight').addEventListener('input', showWeight);
$('weight').addEventListener('keydown', event => { if (event.key === 'Enter') $('weight').blur(); });
$('less').addEventListener('click', () => putWeight(stepWeight(parseWeight($('weight').value) ?? 0, -1, settings.unit)));
$('more').addEventListener('click', () => putWeight(stepWeight(parseWeight($('weight').value) ?? 0, 1, settings.unit)));
$('newExercise').addEventListener('change', showTip);
$('openCamera').addEventListener('click', () => {
  save({ weight: parseWeight($('weight').value), exercise: $('newExercise').value, sound: $('sound').checked });
  unlock();
  location.hash = 'record';
});

// ---------- Settings ----------

export async function openSettings() {
  choices($('settingsUnit'), UNITS, settings.unit, unit => save({ unit }));
  $('settingsVoice').checked = settings.voice;
  choices($('settingsModel'), { Fast: 'Fast', Accurate: 'Accurate' }, settings.model, model => { save({ model }); cameraSettings.model = model; });
  $('install').hidden = matchMedia('(display-mode: standalone)').matches || !!navigator.standalone;
  const sets = await store.all();
  const bytes = sets.reduce((sum, set) => sum + (set.size ?? 0), 0);
  $('storageText').textContent = sets.length ? `${count(sets.length, 'set')}, using ${bytes < 1e9 ? `${formatNumber(Math.max(1, Math.round(bytes / 1e6)))} MB` : `${formatNumber(Math.round(bytes / 1e8) / 10)} GB`}.` : 'No sets yet.';
  $('deleteAll').hidden = !sets.length;
}
$('settingsVoice').addEventListener('change', () => { save({ voice: $('settingsVoice').checked }); unlock(); });
$('deleteAll').addEventListener('click', async () => {
  if (!await confirm('Delete all sets?', 'Every set and video is removed from this page for good. Videos you saved to Photos are kept.', 'Delete all')) return;
  await store.removeAll();
  openSettings();
});
