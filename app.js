// Screens and navigation:
// Friends: #friends (feed), #boards, #board-<exercise>, #post-<id>, #person-<id>, #people, #invite, #news, #join-<code>, #signin, #code, #account.
// Everything else: # (log), #workouts, #workout-<id>, #edit-<id>, #go (the workout going on), #finished-<id>, #progress, #new, #record, #done-<id>, #set-<id>, #exercises, #exercise-<id>, #practise-<id>, #settings, #speed.
import { $, swap } from './dom.js';
import * as camera from './camera.js';
import * as record from './record.js';
import * as coach from './coach.js';
import * as speed from './speed.js';
import * as review from './review.js';
import { openLog, playLog } from './log.js';
import { openBrowse } from './browse.js';
import { openExercise, playExercise } from './exercise.js';
import { openEdit, openWorkout, openWorkouts } from './plans-page.js';
import { closeGo, openFinished, openGo, playFinished, showGoing } from './go.js';
import { openProgress, playProgress } from './progress.js';
import { stopFigure } from './player.js';
import * as done from './done.js';
import { openSetup } from './setup.js';
import { openSettings } from './prefs.js';
import { me } from './account.js';
import { leave } from './social.js';
import { openFriends, peek } from './friends.js';
import { openBoard, openInvite, openNews, openPeople, openPerson, openPost } from './people.js';
import { openAccount, openCode, openJoin, openSignIn } from './join.js';

const SCREENS = ['log', 'workouts', 'workout', 'edit', 'go', 'finished', 'progress', 'exercises', 'exercise', 'new', 'live', 'done', 'set', 'settings', 'friends', 'social', 'problem'];
const TABS = ['log', 'workouts', 'exercises', 'progress', 'friends'];
/** Pages about friends. They open at once and fill up when the server answers. The ones in the second list need an account. */
const OUTSIDE = { join: openJoin, signin: openSignIn }, INSIDE = { post: openPost, person: openPerson, board: openBoard, people: openPeople, invite: openInvite, news: openNews, code: openCode, account: openAccount };

/** How far down each screen was, so going back returns to the same place. */
const scrolled = {};
let screen = null, shownHash = '';

function show(name, { keep = false } = {}) {
  if (screen) scrolled[shownHash] = scrollY;
  for (const id of SCREENS) $(id).hidden = id !== name;
  $('tabs').hidden = !TABS.includes(name);
  showGoing(TABS.includes(name));
  for (const tab of $('tabs').children) {
    if (tab.dataset.tab === (name === 'progress' ? 'log' : name)) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  screen = name;
  shownHash = location.hash;
  scrollTo(0, keep ? scrolled[shownHash] ?? 0 : 0);
  watchTitle();
  // Safari colours its own bar above the page like the top of the page.
  document.querySelector('meta[name=theme-color]').content = { exercise: '#eff3fa', live: '#000000', set: '#f3f5f9', settings: '#f3f5f9', go: '#f3f5f9', edit: '#f3f5f9' }[name] ?? '#ffffff';
}

/** The small title in the top bar appears once the big one has scrolled under it. */
function watchTitle() {
  const page = $(screen), bar = page.querySelector('.nav'), title = [...page.querySelectorAll('h1')].find(heading => heading.offsetParent);
  if (!bar) return;
  // Where something stands above the title, the bar needs its background right away.
  const leads = title && title.getBoundingClientRect().top + scrollY < bar.offsetHeight + 24;
  const edge = leads && !bar.classList.contains('solid') ? title.getBoundingClientRect().bottom + scrollY - bar.offsetHeight - 6 : 4;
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

/** The exercise page can be reached from many places. Its back button leads to where you came from. */
function backTo(from) {
  const button = $('exercise').querySelector('.back'), [to, text] = from === 'go' || from.startsWith('workout-') || from.startsWith('finished-') ? [from, 'Workout'] : from === 'progress' ? [from, 'Progress'] : /^(board|post|person)-/.test(from) ? [from, 'Back'] : from === '' ? ['', 'Log'] : ['exercises', 'Exercises'];
  button.dataset.back = to;
  button.lastChild.textContent = text;
}

const NAMES = { workouts: 'Workouts', go: 'Workout', progress: 'Progress', new: 'New set', record: 'Record', exercises: 'Exercises', settings: 'Settings', speed: 'Tracking speed', friends: 'Friends', boards: 'Leaderboards', people: 'Your friends', news: 'News', invite: 'Invite friends', account: 'Account' };
let turn = 0, steps = 0;

async function route() {
  const mine = ++turn;
  const hash = decodeURIComponent(location.hash.slice(1)), from = decodeURIComponent(shownHash.slice(1)), first = screen === null;
  // Closing the recorder first lets it keep a recording in progress.
  record.close();
  camera.stop();
  coach.close();
  speed.close();
  review.close();
  closeGo();
  stopFigure();
  leave();
  $('toast').hidden = true;
  // Counts the steps inside the app, so "Back" knows whether there's a page of ours to go back to.
  if (history.state?.step === undefined) history.replaceState({ step: first ? 0 : steps + 1 }, '');
  steps = history.state.step;
  const [, kind, about] = hash.match(/^([a-z]+)(?:-(.+))?$/) ?? [];
  const [, id] = hash.match(/^(?:set|done|exercise|practise|workout|edit|finished)-(.+)$/) ?? [];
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
      if (mine === turn && found) { show('done'); done.start(); }
    } else if (hash.startsWith('set-')) {
      found = await review.open(id);
      if (mine === turn && found) show('set');
    } else if (hash.startsWith('exercise-')) {
      found = await openExercise(id);
      if (mine === turn && found) {
        if (first) backTo('exercises');
        else if (!/^(exercise|practise|new|record|done|set)/.test(from) || from === 'exercises') backTo(from);
        show('exercise');
        playExercise();
      }
    } else if (hash === 'workouts') {
      await openWorkouts();
      if (mine === turn) show('workouts', { keep: true });
    } else if (hash.startsWith('workout-')) {
      found = await openWorkout(id);
      if (mine === turn && found) show('workout', { keep: true });
    } else if (hash.startsWith('edit-')) {
      found = openEdit(id);
      if (found) show('edit');
    } else if (hash === 'go') {
      found = await openGo();
      if (mine === turn && found) show('go', { keep: true });
    } else if (hash.startsWith('finished-')) {
      found = await openFinished(id);
      if (mine === turn && found) { show('finished'); playFinished(); }
    } else if (hash === 'progress') {
      await openProgress();
      if (mine === turn) { show('progress'); playProgress(); }
    } else if (hash === 'exercises') {
      openBrowse();
      show('exercises', { keep: true });
    } else if (hash === 'friends' || hash === 'boards') {
      openFriends(hash === 'boards' ? 'boards' : 'feed');
      show('friends', { keep: true });
    } else if (Object.hasOwn(OUTSIDE, kind ?? '')) {
      show('social');
      OUTSIDE[kind](about);
      watchTitle();
    } else if (Object.hasOwn(INSIDE, kind ?? '')) {
      if (!me()) return swap('#friends');
      show('social');
      if (INSIDE[kind](about) === false) return swap('#friends');
      watchTitle();
    } else if (hash === 'settings') {
      await openSettings();
      if (mine === turn) show('settings');
    } else {
      await openLog();
      if (mine === turn) { show('log', { keep: true }); playLog(); }
    }
    if (mine === turn && !found) swap('#');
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
for (const button of document.querySelectorAll('[data-history]')) button.addEventListener('click', () => { if (steps > 0) history.back(); else location.hash = 'friends'; });
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
addEventListener('hashchange', route);
route();
peek();

// ---------- Offline use ----------

if ('serviceWorker' in navigator) {
  // A new version takes over in the background. Show it right away, unless something is being filmed or edited.
  let updating = !navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!updating && (TABS.includes(screen) || screen === null)) location.reload();
    updating = true;
  });
  navigator.serviceWorker.register('sw.js').catch(error => console.warn('Offline use unavailable', error));
}
