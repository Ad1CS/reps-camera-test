// The form check: watches one exercise through the camera, says what to fix and sums up the set.
import * as camera from './camera.js';
import { EXERCISES, Coach, JOINTS as J, measure } from './form.js';
import { settings, save } from './settings.js';
import { placement } from './placement.js';
import { say, hush, unlock } from './voice.js';

const $ = id => document.getElementById(id);
const ICONS = {
  ok: '<svg viewBox="0 0 24 24"><path d="M4 13l5 5L20 6"/></svg>',
  bad: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  open: '<svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg>',
};
/** Which lines on the body turn red for each problem. */
const TORSO = [[11, 12], [11, 23], [12, 24], [23, 24]];
const UPPER_LEGS = [[23, 25], [24, 26]];
const LEGS = [...UPPER_LEGS, [25, 27], [26, 28]];
const WRONG_LINES = { chest: TORSO, lean: TORSO, line: [...TORSO, ...LEGS], elbow: [[11, 13], [12, 14]], hinge: LEGS, knees: LEGS };
const FEEDBACK_MS = 2600;

let id, exercise, coach, lastRep = null, reached = false, details = [];

function message(text, kind = '') {
  const box = $('message');
  if (box.textContent !== text) box.textContent = text;
  if (box.className !== kind) box.className = kind;
}

function showChecks(results) {
  const html = exercise.checks.map(check => {
    const result = results?.[check.id];
    const [cls, icon, spokenState] = result === true ? ['ok', 'ok', 'good'] : result === false ? ['bad', 'bad', 'needs work'] : ['', 'open', 'not judged yet'];
    return `<li class="${cls}" aria-label="${check.label}: ${spokenState}">${ICONS[icon]}${check.label}</li>`;
  }).join('');
  if ($('checks').innerHTML !== html) $('checks').innerHTML = html;
}

function showScore() {
  const { reps, good } = coach.summary();
  $('score').textContent = reps ? `${good} good of ${reps}` : '';
}

function reset() {
  coach = new Coach(id);
  lastRep = null;
  reached = false;
  shown = candidate = null;
  details = [];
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

function onFrame({ points, world, now }) {
  const measured = world ? measure(world, points.map(point => point.visibility)) : null;
  const state = coach.update(measured, now);
  const problem = steady(placement(points, measured, exercise), now);

  if (points) {
    const side = points[J.kneeL].visibility + points[J.elbowL].visibility >= points[J.kneeR].visibility + points[J.elbowR].visibility ? 'L' : 'R';
    const labels = state.value ? [[J[exercise.target.joint + side], `${Math.round(state.value)}°`]] : [];
    camera.drawBody(points, { wrong: state.faults.flatMap(fault => WRONG_LINES[fault] ?? []), labels });
  }

  const depth = $('depth');
  depth.hidden = !state.seen || state.phase === 'waiting';
  depth.firstElementChild.style.transform = `scaleY(${state.progress.toFixed(3)})`;
  depth.classList.toggle('reached', state.progress >= 1);

  if (state.rep) {
    lastRep = { ...state.rep, at: now };
    details.push(state.rep);
    showChecks(state.rep.results);
    showScore();
    say(state.rep.good ? 'Good' : state.rep.cue, { always: true });
  }

  if (state.phase === 'moving') {
    const fault = exercise.checks.find(check => state.faults.includes(check.id));
    if (state.progress >= 1) reached = true;
    if (fault) {
      message(fault.cue, 'fix');
      say(fault.cue);
    } else if (reached) message(exercise.checks[0].label, 'good');
    else message('Keep going');
    return;
  }
  reached = false;
  if (lastRep && now - lastRep.at < FEEDBACK_MS) return message(lastRep.good ? 'Good rep' : lastRep.cue, lastRep.good ? 'good' : 'fix');
  if (problem) return message(problem);
  if (state.phase === 'waiting') return message(exercise.start);
  message(coach.reps.length ? 'Next rep' : 'Ready. Start your first rep');
}

// ---------- After the set ----------

function finish() {
  const { reps, good, checks, worst } = coach.summary();
  if (!reps) return void (location.hash = id);
  camera.stop();
  $('summaryTitle').textContent = good === reps ? (reps === 1 ? '1 good rep' : reps === 2 ? 'Both reps were good' : `All ${reps} reps were good`) : `${good} of ${reps} reps were good`;
  const mistake = worst && exercise.mistakes.find(item => item.id === worst.id);
  $('summaryText').textContent = worst
    ? `Work on this first: ${lower(worst.cue)}. ${mistake?.fix ?? ''}`
    : exercise.note ?? 'Every check passed. Keep the same form as the weight goes up.';
  $('summaryChecks').replaceChildren(...checks.map(check => {
    const row = document.createElement('li');
    const label = document.createElement('span'), count = document.createElement('b');
    label.textContent = check.label;
    count.textContent = check.judged ? `${check.good} of ${check.judged}` : 'Not seen from this angle';
    row.append(label, count);
    if (check.judged) {
      const bar = document.createElement('i');
      bar.style.setProperty('--share', check.good / check.judged);
      row.append(bar);
    }
    return row;
  }));
  $('copySummary').textContent = 'Copy details';
  $('summary').showModal();
}

const lower = text => text[0].toLowerCase() + text.slice(1);

async function copyDetails() {
  const { reps, good, checks } = coach.summary();
  const text = [
    `${exercise.name}: ${good} good of ${reps}`,
    ...checks.map(check => `${check.label}: ${check.good}/${check.judged}`),
    `${exercise.target.label} at the hardest point: ${details.map(rep => `${rep.angle}°`).join(', ')}`,
    `Camera: ${camera.settings.facing === 'user' ? 'front' : 'back'}, ${camera.settings.model}, ${camera.settings.delegate}`,
  ].join('\n');
  try {
    await navigator.clipboard.writeText(text);
    $('copySummary').textContent = 'Copied';
  } catch {
    $('copySummary').textContent = 'Copying was blocked';
  }
}

export function open(newId, onError) {
  id = newId;
  exercise = EXERCISES[id];
  $('liveName').textContent = exercise.name;
  $('depth').classList.toggle('rising', id === 'press' || id === 'curl');
  $('count').hidden = true;
  showVoice();
  reset();
  camera.start({
    onFrame, onError, onRestart: reset,
    onBusy: busy => { $('flip').disabled = $('finish').disabled = busy; },
  });
}

function showVoice() {
  $('voice').textContent = settings.voice ? 'Voice on' : 'Voice off';
  $('voice').setAttribute('aria-pressed', settings.voice);
}

export function close() {
  hush();
  if ($('summary').open) $('summary').close();
}

$('flip').addEventListener('click', camera.flip);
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
$('done').addEventListener('click', () => $('summary').close());
$('summary').addEventListener('close', () => {
  if ($('summary').returnValue !== 'again' && location.hash.endsWith('-check')) location.hash = id;
  $('summary').returnValue = '';
});
$('copySummary').addEventListener('click', copyDetails);
