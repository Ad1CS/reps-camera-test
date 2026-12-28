// Screens and navigation:
// # (sets), #new, #record, #set-<id>, #learn, #squat (guide), #squat-check (camera coach), #settings, #speed.
import { EXERCISES } from './form.js';
import { drawFigure, viewBox } from './figure.js';
import * as camera from './camera.js';
import * as coach from './coach.js';
import * as speed from './speed.js';
import * as record from './record.js';
import * as review from './review.js';
import { openNew, openSets, openSettings } from './sets.js';
import { unlock } from './voice.js';

const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PAUSE = '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z" fill="currentColor"/></svg>';

// ---------- Moving figures ----------

const REP_MS = 3400;
let animated = null; // { svg, id, fault, started, paused }

/** One rep: down, a short hold at the hardest point, back up, a short rest. */
function position(t) {
  const ease = v => (1 - Math.cos(v * Math.PI)) / 2;
  if (t < 0.4) return ease(t / 0.4);
  if (t < 0.55) return 1;
  if (t < 0.88) return ease(1 - (t - 0.55) / 0.33);
  return 0;
}

function animate(svg, id, fault = null) {
  svg.setAttribute('viewBox', viewBox(id));
  animated = { svg, id, fault, elapsed: 0, last: null, paused: still };
  // At rest, show the hardest point: that's where form goes right or wrong.
  svg.innerHTML = drawFigure(id, still ? 1 : 0, { fault });
  showPause();
}

function tick(now) {
  if (animated && !animated.paused) {
    animated.elapsed += animated.last === null ? 0 : Math.min(now - animated.last, 100);
    animated.svg.innerHTML = drawFigure(animated.id, position((animated.elapsed % REP_MS) / REP_MS), { fault: animated.fault });
  }
  if (animated) animated.last = now;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

function showPause() {
  $('pause').innerHTML = animated?.paused ? PLAY : PAUSE;
  $('pause').setAttribute('aria-label', animated?.paused ? 'Play the demo' : 'Pause the demo');
}
$('pause').addEventListener('click', () => { animated.paused = !animated.paused; showPause(); });
$('heroFigure').addEventListener('click', () => { if (animated) animated.paused = !animated.paused; });

// ---------- Guide ----------

function openGuide(id) {
  const exercise = EXERCISES[id];
  $('guideName').textContent = exercise.name;
  $('guideWorks').textContent = exercise.works;
  $('phoneText').textContent = exercise.camera.text;
  $('guideNote').textContent = exercise.note ?? '';
  $('startCheck').textContent = `Check my ${exercise.name.toLowerCase()}`;
  $('startCheck').href = `#${id}-check`;
  drawPhoneMap(exercise.camera.angle);

  const ways = [{ id: null, title: 'Right way' }, ...exercise.mistakes];
  $('ways').replaceChildren(...ways.map(way => {
    const button = document.createElement('button');
    button.textContent = way.title;
    button.addEventListener('click', () => showWay(id, way));
    way.button = button;
    return button;
  }));
  $('ways').scrollLeft = 0;
  showWay(id, ways[0]);
}

function showWay(id, way) {
  for (const button of $('ways').children) button.setAttribute('aria-pressed', button === way.button);
  $('demo').classList.toggle('wrong', !!way.id);
  $('demoFigure').setAttribute('aria-label', `${EXERCISES[id].name}: ${way.title.toLowerCase()}`);
  animate($('demoFigure'), id, way.id);
  const make = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  if (way.id) {
    $('wayText').replaceChildren(make('h2', way.title), make('p', way.fix));
  } else {
    const list = document.createElement('ol');
    list.append(...EXERCISES[id].steps.map(step => make('li', step)));
    $('wayText').replaceChildren(list);
  }
}

/** Seen from above: the person looks down the page, the phone stands at the right angle to them. */
function drawPhoneMap(angle) {
  const a = angle * Math.PI / 180, x = Math.sin(a) * 40, y = Math.cos(a) * 40;
  $('phoneMap').setAttribute('aria-label', angle === 90 ? 'Phone directly to your side' : 'Phone halfway between your front and your side');
  $('phoneMap').innerHTML = `
    <g transform="translate(-14 -16)">
      <path d="M${x} ${y}L-19 ${angle === 90 ? -19 : 6}L${angle === 90 ? '-19 19' : '6 -19'}Z" fill="#f7c600"/>
      <ellipse rx="18" ry="9" fill="#17191c"/><circle r="8" fill="#b97a56"/><path d="M-4 7 0 13 4 7Z" fill="#b97a56"/>
      <g transform="translate(${x * 1.12} ${y * 1.12}) rotate(${-angle})"><rect x="-9" y="-3" width="18" height="6" rx="2" fill="#17191c"/></g>
    </g>`;
}

// ---------- Navigation ----------

const SCREENS = ['sets', 'learn', 'new', 'guide', 'live', 'set', 'settings', 'problem'];
const TABS = ['sets', 'learn', 'settings'];
const YELLOW_TOP = ['sets', 'new', 'guide'];

function show(name) {
  for (const id of SCREENS) $(id).hidden = id !== name;
  $('tabs').hidden = !TABS.includes(name);
  for (const tab of $('tabs').children) {
    if (tab.dataset.tab === name) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  document.querySelector('meta[name=theme-color]').content = YELLOW_TOP.includes(name) ? '#f7c600' : '#ffffff';
  scrollTo(0, 0);
}

function showProblem(text) {
  $('problemText').textContent = text;
  show('problem');
}

function showLive(controls, name) {
  for (const id of ['recordControls', 'coachControls', 'speedControls']) $(id).hidden = id !== controls;
  document.title = name;
  show('live');
}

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
  animated = null;

  const [id, action] = hash.split('-');
  try {
    if (hash === 'new') {
      document.title = 'New set';
      openNew();
      show('new');
    } else if (hash === 'record') {
      showLive('recordControls', 'Record a set');
      record.open(showProblem);
    } else if (hash.startsWith('set-')) {
      const found = await review.open(hash.slice(4));
      if (mine !== turn) return;
      if (!found) return void location.replace('#');
      document.title = 'Your set';
      show('set');
    } else if (hash === 'learn') {
      document.title = 'Learn the form';
      show('learn');
    } else if (hash === 'settings') {
      document.title = 'Settings';
      await openSettings();
      if (mine === turn) show('settings');
    } else if (hash === 'speed') {
      showLive('speedControls', 'Speed test');
      speed.open(showProblem);
    } else if (EXERCISES[id] && action === 'check') {
      showLive('coachControls', `${EXERCISES[id].name} check`);
      coach.open(id, showProblem);
    } else if (EXERCISES[id]) {
      document.title = `${EXERCISES[id].name} form`;
      show('guide');
      openGuide(id);
    } else {
      document.title = 'Reps';
      const any = await openSets();
      if (mine !== turn) return;
      show('sets');
      if (!any) animate($('heroFigure'), 'squat');
    }
  } catch (error) {
    console.error(error);
    if (mine === turn) showProblem(error.message ?? 'Something went wrong. Please try again.');
  }
}

$('startCheck').addEventListener('click', unlock);
$('leave').addEventListener('click', () => {
  const [id, action] = location.hash.slice(1).split('-');
  location.hash = action === 'check' ? id : id === 'record' ? 'new' : 'settings';
});
$('retry').addEventListener('click', route);
addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(error => console.warn('Offline use unavailable', error));
