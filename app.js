// Screens and navigation:
// # (log), #new, #record, #done-<id>, #set-<id>, #exercises, #exercise-<id>, #practise-<id>, #settings, #speed.
import { $ } from './dom.js';
import { EXERCISES } from './library.js';
import * as camera from './camera.js';
import * as record from './record.js';
import * as coach from './coach.js';
import * as speed from './speed.js';
import * as review from './review.js';
import { openLog, playLog } from './log.js';
import { openBrowse } from './browse.js';
import { openExercise, playExercise } from './exercise.js';
import { stopFigure } from './player.js';
import { COLOURS } from './colours.js';
import * as done from './done.js';
import { openSetup } from './setup.js';
import { openSettings } from './prefs.js';

const SCREENS = ['log', 'exercises', 'exercise', 'new', 'live', 'done', 'set', 'settings', 'problem'];
const TABS = ['log', 'exercises'];

/** How far down each screen was, so going back returns to the same place. */
const scrolled = {};
let screen = null, shownHash = '';

function show(name, { keep = false } = {}) {
  if (screen) scrolled[shownHash] = scrollY;
  for (const id of SCREENS) $(id).hidden = id !== name;
  $('tabs').hidden = !TABS.includes(name);
  for (const tab of $('tabs').children) {
    if (tab.dataset.tab === name) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  screen = name;
  shownHash = location.hash;
  scrollTo(0, keep ? scrolled[shownHash] ?? 0 : 0);
  watchTitle();
  // The bar above the page takes the colour of the stage.
  const colour = $(name).querySelector('.onstage') && COLOURS[$(name).dataset.colour];
  themes.forEach((tag, i) => { tag.content = colour || plain[i]; });
}
const themes = [...document.querySelectorAll('meta[name=theme-color]')], plain = themes.map(tag => tag.content);

/** The small title in the top bar appears once the big one has scrolled under it. */
function watchTitle() {
  const page = $(screen), bar = page.querySelector('.nav'), title = page.querySelector('h1');
  if (!bar) return;
  const edge = title && !bar.classList.contains('solid') ? title.getBoundingClientRect().bottom + scrollY - bar.offsetHeight - 6 : 4;
  bar.classList.toggle('scrolled', scrollY > edge);
}
addEventListener('scroll', watchTitle, { passive: true });

function showProblem(text) {
  $('problemText').textContent = text;
  show('problem');
}

function showLive(controls) {
  for (const id of ['recordControls', 'coachControls', 'speedControls']) $(id).hidden = id !== controls;
  show('live');
}

const NAMES = { new: 'New set', record: 'Record', exercises: 'Exercises', settings: 'Settings', speed: 'Tracking speed' };
let turn = 0;

async function route() {
  const mine = ++turn;
  const hash = decodeURIComponent(location.hash.slice(1));
  // Closing the recorder first lets it keep a recording in progress.
  record.close();
  camera.stop();
  coach.close();
  speed.close();
  review.close();
  stopFigure();
  const [, id] = hash.match(/^(?:set|done|exercise|practise)-(.+)$/) ?? [];
  document.title = NAMES[hash] ? `${NAMES[hash]}, Reps` : 'Reps';
  try {
    let found = true;
    if (hash === 'new') {
      await openSetup();
      if (mine === turn) show('new');
    } else if (hash === 'record') {
      showLive('recordControls');
      record.open(showProblem);
    } else if (hash === 'speed') {
      showLive('speedControls');
      speed.open(showProblem);
    } else if (hash.startsWith('practise-')) {
      showLive('coachControls');
      found = coach.open(id, showProblem);
    } else if (hash.startsWith('done-')) {
      found = await done.open(id);
      if (mine === turn && found) { show('done'); done.celebrate(); }
    } else if (hash.startsWith('set-')) {
      found = await review.open(id);
      if (mine === turn && found) show('set');
    } else if (hash.startsWith('exercise-')) {
      found = await openExercise(id);
      if (mine === turn && found) { show('exercise'); playExercise(); }
    } else if (hash === 'exercises') {
      openBrowse();
      show('exercises', { keep: true });
    } else if (hash === 'settings') {
      await openSettings();
      if (mine === turn) show('settings');
    } else {
      await openLog();
      if (mine === turn) { show('log', { keep: true }); playLog(); }
    }
    if (mine === turn && !found) location.replace('#');
  } catch (error) {
    console.error(error);
    if (mine === turn) showProblem(error.message || 'Something went wrong. Please try again.');
  }
}

$('leave').addEventListener('click', () => {
  const [name, ...id] = location.hash.slice(1).split('-');
  location.hash = name === 'practise' ? `exercise-${id.join('-')}` : name === 'record' ? 'new' : 'settings';
});
$('flip').addEventListener('click', camera.flip);
$('retry').addEventListener('click', route);
for (const button of document.querySelectorAll('[data-back]')) button.addEventListener('click', () => { location.hash = button.dataset.back; });
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
addEventListener('hashchange', route);
route();

// ---------- Offline use ----------

if ('serviceWorker' in navigator) {
  // A new version takes over in the background. Show it right away, unless something is being filmed or edited.
  let updating = !navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!updating && (TABS.includes(screen) || screen === null)) location.reload();
    updating = true;
  });
  navigator.serviceWorker.register('sw.js').catch(error => console.warn('Offline use unavailable', error));
  // Once everything is quiet, fetch the drawings too, so all exercises can be looked up without internet.
  navigator.serviceWorker.ready.then(async () => {
    await new Promise(resolve => setTimeout(resolve, 6000));
    if (navigator.connection?.saveData) return;
    const names = [...new Set(EXERCISES.map(item => item.art).filter(Boolean))].flatMap(art => [1, 2].map(step => `img/${art}-${step}.svg`));
    for (let i = 0; i < names.length; i += 8) {
      while (screen === 'live') await new Promise(resolve => setTimeout(resolve, 3000));
      await Promise.all(names.slice(i, i + 8).map(name => caches.match(name).then(saved => saved ?? fetch(name)).catch(() => {})));
    }
  });
}
