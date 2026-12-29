// One exercise: how it's done, what goes wrong, which muscles work and what you've lifted.
import { ask, me } from './account.js';
import { $, make } from './dom.js';
import { exercise as find } from './library.js';
import { MOVEMENTS, filming, isBlind, isTimed } from './movements.js';
import { bodies, drawing, muscleNames } from './art.js';
import { lineChart } from './charts.js';
import { liftText, places } from './friends-data.js';
import { rank } from './friends.js';
import { chips } from './log.js';
import { setText } from './setlog.js';
import { history, measureOf } from './progress-data.js';
import { clock, formatNumber, save, settings } from './settings.js';
import { unlock } from './voice.js';
import { figure } from './player.js';
import * as store from './store.js';

let current = null, strength = null;

const turnedBefore = () => { try { return localStorage.getItem('reps-turned') === 'yes'; } catch { return false; } };

/** Starts the animation. Called once the page is visible, because the figure needs to know its size. */
export function playExercise() {
  showStrength();
  $('exMove').hidden = false;
  $('exMove').classList.remove('ready');
  $('exArt').replaceChildren();
  const item = current;
  figure().exercise($('exMove'), item, works => {
    $('exMove').classList.toggle('ready', works);
    $('exMove').hidden = !works;
    $('exHint').hidden = !works || turnedBefore();
    // Phones that can't show it get two drawings instead.
    if (!works && item === current) $('exArt').replaceChildren(drawing(item, 1), drawing(item, 2));
  });
}
$('exMove').addEventListener('turned', () => { $('exHint').hidden = true; try { localStorage.setItem('reps-turned', 'yes'); } catch { /* shown again next time */ } });

const short = time => new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
/** How strong you've become. Drawn once the page is visible, because it needs to know its width. */
function showStrength() {
  const { list, kind } = strength;
  if (list.length < 2) return;
  const heavy = kind === 'strength', unit = heavy ? settings.unit : kind === 'reps' ? 'reps' : '', format = kind === 'time' ? clock : value => formatNumber(Math.round(value)), gain = Math.round(list.at(-1).value) - Math.round(list[0].value);
  $('exStrength').querySelector('h2').textContent = heavy ? 'Your strength' : kind === 'reps' ? 'Your reps' : 'Your time';
  lineChart($('exChart'), list.map(({ day, value, set }) => ({ at: day, value, label: `${short(day)}, ${setText(set)}`, short: short(day) })), { format, unit, words: `Now ${format(list.at(-1).value)} ${unit}` });
  $('exChart').querySelector('details').before(make('p', { className: 'note', textContent: `${heavy ? 'What you could probably lift once.' : 'Your best set of each day.'}${gain > 0 ? ` Up ${format(gain)}${unit ? ` ${unit}` : ''} since ${short(list[0].day)}.` : ''}` }));
}

/** The three best among your friends, if the server answers. The link to all of them is there anyway. */
async function showFriends(item) {
  $('exBoardTop').replaceChildren();
  if (!me() || !navigator.onLine) return;
  try {
    const { rows } = await ask('GET', `/boards/${item.id}`), order = places(rows);
    if (item === current && rows.length) $('exBoardTop').replaceChildren(make('ol', { className: 'ranks' }, ...rows.slice(0, 3).map((row, i) => rank(order[i], row, '', liftText(row, settings.unit), row.filmed))));
  } catch { /* only the link then */ }
}

/** @returns false if there is no such exercise */
export async function openExercise(id) {
  const item = current = find(id);
  if (!item) return false;
  const movement = MOVEMENTS[item.movement];
  const page = $('exercise');
  page.querySelector('h1').textContent = item.name;
  const [main, ...others] = muscleNames(item);
  $('exMuscles').textContent = `Trains your ${main.toLowerCase()}${others.length ? `, with help from your ${others.slice(0, 2).map(name => name.toLowerCase()).join(' and ')}` : ''}.`;
  $('exSteps').replaceChildren(...item.steps.map(step => make('li', { textContent: step })));
  $('exAvoid').replaceChildren(...movement.avoid.flatMap(([wrong, fix]) => [make('dt', { textContent: wrong }), make('dd', { textContent: fix })]));
  $('exBody').innerHTML = bodies([item.muscle], item.others);
  $('exKey').replaceChildren(make('span', { className: 'main', textContent: main }), ...others.map(name => make('span', { textContent: name })));
  const blind = isBlind(item.movement);
  $('exFriends').hidden = !me();
  $('exBoard').href = `#board-${item.id}`;
  $('exFilm').textContent = blind ? 'The camera can’t follow this one well enough. Write your sets down instead.' : filming(item.movement);
  $('exPractise').hidden = blind || isTimed(item.movement);
  $('exRecord').textContent = blind ? 'Log a set' : 'Record a set';
  $('exFaint').hidden = !movement.faint;

  const all = await store.all(), sets = all.filter(set => find(set.exercise)?.id === item.id), days = new Map();
  for (const set of sets) { const day = new Date(set.createdAt).setHours(0, 0, 0, 0); if (days.has(day)) days.get(day).push(set); else if (days.size < 4) days.set(day, [set]); }
  $('exHistory').hidden = !sets.length;
  $('exHistory').querySelector('dl').replaceChildren(...[...days].flatMap(([day, list]) => [make('dt', { textContent: short(day) }), chips(list.reverse(), all)]));
  strength = { list: history(sets, settings.unit), kind: measureOf(sets) };
  $('exStrength').hidden = strength.list.length < 2;
  showFriends(item);
  return true;
}

$('exRecord').addEventListener('click', () => { save({ exercise: current.id }); location.hash = 'new'; });
$('exPractise').addEventListener('click', () => { unlock(); location.hash = `practise-${current.id}`; });
