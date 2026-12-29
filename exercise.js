// One exercise: how it's done, what goes wrong, which muscles work and what you've lifted.
import { me } from './account.js';
import { $, make } from './dom.js';
import { exercise as find } from './library.js';
import { MOVEMENTS, filming, isBlind, isTimed } from './movements.js';
import { bodies, drawing, muscleNames } from './art.js';
import { heaviest } from './edit.js';
import { dayName } from './log.js';
import { setText } from './setlog.js';
import { save } from './settings.js';
import { unlock } from './voice.js';
import { figure } from './player.js';
import * as store from './store.js';

let current = null;

const turnedBefore = () => { try { return localStorage.getItem('reps-turned') === 'yes'; } catch { return false; } };

/** Starts the animation. Called once the page is visible, because the figure needs to know its size. */
export function playExercise() {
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

/** @returns false if there is no such exercise */
export async function openExercise(id) {
  const item = current = find(id);
  if (!item) return false;
  const movement = MOVEMENTS[item.movement];
  const page = $('exercise');
  page.querySelector('h1').textContent = page.querySelector('.nav > b').textContent = item.name;
  const [main, ...others] = muscleNames(item);
  $('exMuscles').textContent = `${main}, ${item.gear.toLowerCase()}`;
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

  const sets = (await store.all()).filter(set => find(set.exercise)?.id === item.id);
  $('exHistory').hidden = !sets.length;
  if (sets.length) {
    const [best] = isTimed(item.movement) ? [...sets].sort((a, b) => (b.seconds ?? 0) - (a.seconds ?? 0)) : heaviest(sets);
    const line = (set, label) => make('a', { className: 'row', href: `#set-${set.id}` }, make('span', { textContent: label }), make('b', { textContent: setText(set) }));
    $('exHistory').querySelector('.group').replaceChildren(...(best ? [line(best, isTimed(item.movement) ? 'Longest' : 'Heaviest')] : []), ...sets.slice(0, 5).map(set => line(set, dayName(set.createdAt))));
  }
  return true;
}

$('exRecord').addEventListener('click', () => { save({ exercise: current.id }); location.hash = 'new'; });
$('exPractise').addEventListener('click', () => { unlock(); location.hash = `practise-${current.id}`; });
