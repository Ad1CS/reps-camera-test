// Practising an exercise with the camera: nothing is recorded, every rep is judged and corrected.
import * as camera from './camera.js';
import { $, make } from './dom.js';
import { exercise as find } from './library.js';
import { MOVEMENTS } from './movements.js';
import { SetTracker } from './follow.js';
import { placement } from './placement.js';
import { BodyArt } from './bodyart.js';
import { colourOf, hexOf } from './colours.js';
import { angleLabel, showRail } from './record.js';
import { showReps } from './repbar.js';
import { save, settings } from './settings.js';
import { clank, hush, say, unlock } from './voice.js';

const ICONS = {
  ok: '<svg viewBox="0 0 24 24"><path d="M4 13l5 5L20 6"/></svg>',
  bad: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  open: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/></svg>',
};
/** Which lines on the body turn red for each problem. */
const TORSO = [[11, 12], [11, 23], [12, 24], [23, 24]];
const LEGS = [[23, 25], [24, 26], [25, 27], [26, 28]];
const WRONG_LINES = { chest: TORSO, still: TORSO, line: [...TORSO, ...LEGS], elbows: [[11, 13], [12, 14]], hinge: LEGS, depth: LEGS };
const FEEDBACK_MS = 2400;

const art = new BodyArt(camera.ctx);
let exercise, movement, tracker, lastRep = null;

function message(text, kind = '') {
  const box = $('message');
  if (box.textContent !== text) box.textContent = text;
  if (box.className !== kind) box.className = kind;
}

function showChecks(results) {
  const html = movement.checks.map(check => {
    const result = results?.[check.id];
    const [cls, state] = result === true ? ['ok', 'good'] : result === false ? ['bad', 'needs work'] : ['open', 'not judged yet'];
    return `<li class="${cls}" aria-label="${check.label}: ${state}">${ICONS[cls]}${check.label}</li>`;
  }).join('');
  if ($('checks').innerHTML !== html) $('checks').innerHTML = html;
}

function showScore() {
  const { reps } = tracker.follower;
  $('score').textContent = reps.length ? `${reps.filter(rep => rep.good).length} good` : 'Practice';
  $('count').textContent = reps.length;
  showReps($('liveReps'), reps, { animate: true });
}

function reset() {
  tracker = new SetTracker(exercise.movement, exercise);
  lastRep = null;
  art.reset();
  showChecks(null);
  showScore();
  message('');
}

/** A placement problem has to last a moment before it's mentioned, and stays up long enough to read. */
let shown = null, candidate = null, candidateSince = 0;
function steady(problem, now) {
  if (problem !== candidate) [candidate, candidateSince] = [problem, now];
  if (candidate !== shown && now - candidateSince > (shown ? 900 : 500)) shown = candidate;
  return shown;
}

function onFrame({ points, measured, now }) {
  const { state, measured: smooth, rep } = tracker.update(measured, now);
  const problem = steady(placement(points, measured, exercise.movement), now);
  if (rep) {
    art.burst(now, rep.good);
    clank(rep.good);
  }
  art.draw(points, now, { colour: hexOf(exercise), movement: exercise.movement, wrong: state.faults.flatMap(fault => WRONG_LINES[fault] ?? []), labels: points ? angleLabel(exercise.movement, points, smooth) : [] });
  showRail(exercise.movement, state);
  if (rep) {
    lastRep = { good: rep.good, cue: rep.cue, at: now };
    showChecks(rep.results);
    showScore();
    say(rep.good ? 'Good' : rep.cue, { always: true });
  }
  if (state.moving && state.faults.length) {
    const { cue } = movement.checks.find(check => check.id === state.faults[0]);
    message(cue, 'fix');
    return say(cue);
  }
  if (lastRep && now - lastRep.at < FEEDBACK_MS) return message(lastRep.good ? 'Good rep' : lastRep.cue, lastRep.good ? 'good' : 'fix');
  if (problem) return message(problem);
  message(tracker.follower.reps.length || state.moving ? '' : 'Start when you’re ready');
}

// ---------- After the set ----------

function finish() {
  const { reps, good, checks, worst } = tracker.follower.summary();
  if (!reps) return void (location.hash = `exercise-${exercise.id}`);
  camera.stop();
  $('summaryTitle').textContent = good === reps ? (reps === 1 ? '1 good rep' : reps === 2 ? 'Both reps were good' : `All ${reps} reps were good`) : `${good} of ${reps} reps were good`;
  $('summaryText').textContent = worst ? `Work on this first: ${worst.cue[0].toLowerCase()}${worst.cue.slice(1)}.` : 'Every check passed. Keep the same form as the weight goes up.';
  $('summaryChecks').replaceChildren(...checks.map(check => make('li', {}, make('span', { textContent: check.label }),
    make('b', { textContent: check.judged ? `${check.good} of ${check.judged}` : 'Couldn’t be seen' }))));
  $('copySummary').textContent = 'Copy details';
  $('summary').showModal();
}

async function copyDetails() {
  const { reps, good, checks } = tracker.follower.summary();
  const text = [
    `${exercise.name}: ${good} good of ${reps}`,
    ...checks.map(check => `${check.label}: ${check.good}/${check.judged}`),
    `Range of each rep (${movement.signal[0]}): ${tracker.follower.reps.map(rep => rep.range < 5 ? rep.range.toFixed(2) : Math.round(rep.range)).join(', ')}`,
    `Camera: ${camera.settings.facing === 'user' ? 'front' : 'back'}, ${camera.settings.model}, ${camera.settings.delegate}`,
  ].join('\n');
  try {
    await navigator.clipboard.writeText(text);
    $('copySummary').textContent = 'Copied';
  } catch {
    $('copySummary').textContent = 'Copying was blocked';
  }
}

/** @returns false if there is no such exercise */
export function open(id, onError) {
  exercise = find(id);
  if (!exercise) return false;
  movement = MOVEMENTS[exercise.movement];
  $('liveName').textContent = exercise.name;
  $('score').className = '';
  $('live').dataset.colour = colourOf(exercise);
  $('count').hidden = $('liveReps').hidden = false;
  $('countdown').hidden = true;
  showVoice();
  reset();
  camera.start({
    onFrame, onError, onRestart: reset,
    onBusy: busy => { $('flip').disabled = $('finish').disabled = busy; },
  });
  return true;
}

function showVoice() {
  $('voice').textContent = settings.voice ? 'Voice on' : 'Voice off';
  $('voice').setAttribute('aria-pressed', settings.voice);
}

export function close() {
  hush();
  if ($('summary').open) $('summary').close();
}

$('finish').addEventListener('click', finish);
$('voice').addEventListener('click', () => {
  hush();
  save({ voice: !settings.voice });
  showVoice();
  say('Voice on', { always: true });
});
$('again').addEventListener('click', () => {
  $('summary').close('again');
  unlock();
  window.dispatchEvent(new HashChangeEvent('hashchange'));
});
$('summaryDone').addEventListener('click', () => $('summary').close());
$('summary').addEventListener('close', () => {
  if ($('summary').returnValue !== 'again' && location.hash.startsWith('#practise-')) location.hash = `exercise-${exercise.id}`;
  $('summary').returnValue = '';
});
$('copySummary').addEventListener('click', copyDetails);
