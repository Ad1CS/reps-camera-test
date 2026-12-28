// One exercise: how it's done, what goes wrong, which muscles work and what you've lifted.
import { $, make } from './dom.js';
import { exercise as find } from './library.js';
import { MOVEMENTS, filming } from './movements.js';
import { bodies, drawing, muscleNames } from './art.js';
import { heaviest } from './edit.js';
import { dayName, setText } from './log.js';
import { save } from './settings.js';
import { unlock } from './voice.js';
import { Player } from './player.js';
import * as store from './store.js';

let current = null, shownFor = null, player = null;

const turnedBefore = () => { try { return localStorage.getItem('reps-turned') === 'yes'; } catch { return false; } };

/** Starts the animation. Called once the page is visible, because the figure needs to know its size. */
export function playExercise() {
  if (!player) {
    player = new Player($('exMove'), works => { $('exMove').classList.toggle('ready', works); $('exMove').hidden = !works; $('exHint').hidden = !works || turnedBefore(); });
    $('exMove').addEventListener('turned', () => { $('exHint').hidden = true; try { localStorage.setItem('reps-turned', 'yes'); } catch { /* shown again next time */ } });
  }
  $('exMove').hidden = false;
  $('exMove').classList.remove('ready');
  if (shownFor) player.show(shownFor);
}
export const stopExercise = () => player?.stop();

/** @returns false if there is no such exercise */
export async function openExercise(id) {
  const item = current = find(id);
  if (!item) return false;
  const movement = MOVEMENTS[item.movement];
  const page = $('exercise');
  page.querySelector('h1').textContent = page.querySelector('.nav > b').textContent = item.name;
  const [main, ...others] = muscleNames(item);
  $('exMuscles').textContent = `${main}, ${item.gear.toLowerCase()}`;
  $('exArt').replaceChildren(drawing(item, 1), drawing(item, 2));
  $('exSteps').replaceChildren(...item.steps.map(step => make('li', { textContent: step })));
  $('exAvoid').replaceChildren(...movement.avoid.flatMap(([wrong, fix]) => [make('dt', { textContent: wrong }), make('dd', { textContent: fix })]));
  $('exBody').innerHTML = bodies([item.muscle], item.others);
  $('exKey').replaceChildren(make('span', { className: 'main', textContent: main }), ...others.map(name => make('span', { textContent: name })));
  $('exFilm').textContent = filming(item.movement);
  $('exFaint').hidden = !movement.faint;

  shownFor = item;
  const sets = (await store.all()).filter(set => find(set.exercise)?.id === item.id);
  $('exHistory').hidden = !sets.length;
  if (sets.length) {
    const [best] = heaviest(sets);
    const line = (set, label) => make('a', { className: 'row', href: `#set-${set.id}` }, make('span', { textContent: label }), make('b', { textContent: setText(set) }));
    $('exHistory').querySelector('.group').replaceChildren(...(best ? [line(best, 'Heaviest')] : []), ...sets.slice(0, 5).map(set => line(set, dayName(set.createdAt))));
  }
  return true;
}

$('exRecord').addEventListener('click', () => { save({ exercise: current.id }); location.hash = 'new'; });
$('exPractise').addEventListener('click', () => { unlock(); location.hash = `practise-${current.id}`; });
