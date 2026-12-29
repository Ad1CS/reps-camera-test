// Records a set: countdown, video, live exercise detection and rep counting, then saves everything.
import * as camera from './camera.js';
import { $ } from './dom.js';
import { JOINTS as J } from './body.js';
import { exercise as find, withMovement } from './library.js';
import { BodyArt } from './bodyart.js';
import { showReps } from './repbar.js';
import { stopRest } from './rest.js';
import { MOVEMENTS, isTimed, lowersFirst } from './movements.js';
import { HoldTracker } from './hold.js';
import { RaisedHand, canStopByHand } from './gesture.js';
import { active, setActive } from './workouts.js';
import { SetTracker } from './follow.js';
import { placement } from './placement.js';
import { defaultTrim } from './edit.js';
import { clock, convert, formatWeight, nextCountdown, settings } from './settings.js';
import { inspect, thumbnail, tidy } from './export.js';
import { beep, clank, fanfare, hush, say, unlock } from './voice.js';
import * as store from './store.js';

const FEEDBACK_MS = 2200;
const GONE_MS = 8000; // nobody in the picture for this long after a set means it's over

const art = new BodyArt(camera.ctx);

let phase = 'idle'; // idle, countdown, recording, saving
let ready = false, chosen = null, tracker = null, recording = null, countdownTimer = 0, startedAt = 0;
let lastRep = null, shownCount = -1, onError = null, current = 0;
let hold = null, hand = new RaisedHand(), lastSeen = 0, announced = 0;
let record = 0, beaten = false; // the most reps done with at least this weight, and whether this set has passed it

function message(text, kind = '') {
  const box = $('message');
  if (box.textContent !== text) box.textContent = text;
  if (box.className !== kind) box.className = kind;
}

function showControls() {
  const shutter = $('shutter');
  shutter.className = { countdown: 'wait', recording: 'on' }[phase] ?? '';
  shutter.disabled = !ready || phase === 'saving';
  shutter.setAttribute('aria-label', { countdown: 'Cancel', recording: 'Stop recording' }[phase] ?? 'Start recording');
  $('flip').disabled = $('timer').disabled = !ready || phase !== 'idle';
  $('flip').hidden = $('timer').hidden = phase === 'recording' || phase === 'saving';
  $('timer').textContent = `${settings.countdown} s`;
  $('timer').setAttribute('aria-label', `Countdown ${settings.countdown} seconds`);
  $('leave').hidden = phase === 'recording' || phase === 'saving';
}

function showCount(count) {
  if (count === shownCount) return;
  const box = $('count');
  box.textContent = count;
  box.classList.remove('pop');
  if (count > 0 && shownCount >= 0) {
    void box.offsetWidth; // restarts the animation
    box.classList.add('pop');
  }
  shownCount = count;
}

/** The rail at the side: how far into the rep you are, in the direction the body moves. */
export function showRail(movement, state) {
  const rail = $('rail');
  rail.hidden = !state;
  if (!state) return;
  rail.classList.toggle('up', !lowersFirst(movement));
  rail.classList.toggle('full', state.moving && state.progress > 0.93);
  rail.style.setProperty('--at', state.progress.toFixed(3));
}

/** The joint this movement is counted by, with its angle, if it's an angle at all. */
export function angleLabel(movement, points, measured) {
  const [key] = MOVEMENTS[movement].signal;
  const joint = { knee: 'knee', elbow: 'elbow', hip: 'hip', arm: 'shoulder' }[key];
  if (!joint || !measured || measured[key] === null) return [];
  const side = points[J[joint + 'L']].visibility >= points[J[joint + 'R']].visibility ? 'L' : 'R';
  return [[J[joint + side], `${Math.round(measured[key])}°`]];
}

function onFrame({ points, measured, now }) {
  if (phase !== 'recording') {
    art.draw(points, now);
    if (phase !== 'idle' || !ready) return;
    const raised = settings.byHand ? hand.update(points, now) : 0;
    if (raised === 1) return startCountdown();
    message(raised ? 'Keep it up' : placement(points, measured, chosen?.movement) ?? (settings.byHand ? 'Raise one hand to start' : 'Ready when you are'));
    return;
  }
  if (points) lastSeen = now;
  $('score').textContent = clock((now - startedAt) / 1000);
  if (hold) return onHold(points, measured, now);

  const { movement, count, state, measured: smooth, rep, justFound } = tracker.update(measured, now);
  if (rep) {
    art.burst(now, rep.good);
    clank(rep.good);
  }
  art.draw(points, now, { movement, labels: movement && points ? angleLabel(movement, points, smooth) : [] });
  showRail(movement, state);
  showReps($('liveReps'), tracker.follower?.reps ?? [], { animate: true });
  if (!chosen) $('liveName').textContent = movement ? MOVEMENTS[movement].name : 'Watching…';
  showCount(count);

  if (rep) {
    lastRep = { good: rep.good, cue: rep.cue, at: now };
    const best = record > 0 && count > record && !beaten;
    if (best) {
      beaten = true;
      lastRep.best = true;
      fanfare();
    }
    const spoken = best ? `${count}. New best` : rep.good ? String(count) : `${count}. ${rep.cue}`;
    say(justFound && !chosen ? `${MOVEMENTS[movement].name}. ${spoken}` : spoken, { always: true });
  }
  // One raised hand stops it, but never in the middle of a rep.
  if (count && (now - lastSeen > GONE_MS || (settings.byHand && canStopByHand(movement) && !state?.moving && hand.update(points, now) === 1))) return finish();
  if (lastRep?.best && now - lastRep.at < FEEDBACK_MS) return message('New best', 'best');
  if (lastRep && !lastRep.good && now - lastRep.at < FEEDBACK_MS) return message(lastRep.cue, 'fix');
  const problem = placement(points, measured, movement);
  message(problem ?? (movement ? '' : 'Do a rep and I’ll work out the exercise'));
}

/** A position that is held: the count becomes a clock. */
function onHold(points, measured, now) {
  const { holding, seconds } = hold.update(measured, now), whole = Math.floor(seconds);
  art.draw(points, now, { movement: chosen.movement });
  const text = clock(holding ? seconds : hold.seconds);
  if ($('count').textContent !== text) $('count').textContent = text;
  if (holding) {
    if (whole >= announced + 10) { announced = whole - whole % 10; say(String(announced), { always: true }); }
    if (record && whole > record && !beaten) { beaten = true; fanfare(); }
    return message(beaten ? 'Longest yet' : '', beaten ? 'best' : '');
  }
  announced = 0;
  if (hold.seconds > 3 && now - lastSeen > GONE_MS) return finish();
  if (hold.seconds > 3 && settings.byHand && canStopByHand(chosen.movement) && hand.update(points, now) === 1) return finish();
  message(placement(points, measured, chosen.movement) ?? 'Get into position');
}

// ---------- Countdown and recording ----------

function startCountdown() {
  unlock();
  phase = 'countdown';
  let left = settings.countdown;
  const tick = () => {
    if (left === 0) return startRecording();
    $('countdown').hidden = false;
    $('countdown').textContent = left--;
    beep();
    countdownTimer = setTimeout(tick, 1000);
  };
  message('Get into position');
  $('score').textContent = '';
  tick();
  showControls();
}

function cancelCountdown() {
  clearTimeout(countdownTimer);
  $('countdown').hidden = true;
  phase = 'idle';
  showControls();
}

const recordingType = () => ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=h264', 'video/webm']
  .find(type => window.MediaRecorder?.isTypeSupported(type));

function startRecording() {
  $('countdown').hidden = true;
  const type = recordingType();
  if (!type) return fail('This browser can’t record video. Open this page in Safari.');
  const chunks = [];
  const recorder = new MediaRecorder(camera.currentStream(), { mimeType: type, videoBitsPerSecond: 12_000_000 });
  const stopped = new Promise(resolve => {
    recorder.addEventListener('stop', () => resolve(new Blob(chunks, { type: type.split(';')[0] })), { once: true });
  });
  recorder.addEventListener('dataavailable', event => { if (event.data.size) chunks.push(event.data); });
  // If iOS takes the camera away, keep what was filmed.
  recorder.addEventListener('stop', () => { if (phase === 'recording') finish(); });
  recorder.start(1000);
  recording = { recorder, stopped };
  hold = chosen && isTimed(chosen.movement) ? new HoldTracker(chosen.movement) : null;
  tracker = hold ? null : new SetTracker(chosen?.movement ?? null, chosen ?? undefined);
  hand = new RaisedHand();
  hand.used = true; // the hand that started it has to come down first
  announced = 0;
  lastRep = null;
  beaten = false;
  shownCount = -1;
  art.reset();
  showReps($('liveReps'), []);
  startedAt = lastSeen = performance.now();
  phase = 'recording';
  $('count').hidden = false;
  $('liveReps').hidden = !!hold;
  $('count').classList.toggle('clock', !!hold);
  $('score').className = 'on';
  if (hold) $('count').textContent = '0:00';
  else showCount(0);
  beep(1320, 0.35);
  showControls();
}

/** Stops, matches the body measurements to the video's own clock, and saves the set. */
async function finish() {
  if (phase !== 'recording') return;
  phase = 'saving';
  const visit = current;
  const { recorder, stopped } = recording;
  const stoppedAt = performance.now();
  if (recorder.state !== 'inactive') recorder.stop();
  beep(660, 0.25);
  showControls();
  message('Saving your set…');
  try {
    const raw = await stopped;
    camera.stop();
    if (!raw.size) throw new Error('Nothing was recorded. Please try again.');
    const blob = await tidy(raw);
    const { duration, width, height } = await inspect(blob);
    // The recording's last picture is from the moment it was stopped, which ties both clocks together.
    const toVideo = time => Math.max(0, time - stoppedAt + duration * 1000);
    const { movement, confidence, reps, maybe } = hold ? { movement: chosen.movement, confidence: 1, reps: [], maybe: [] } : tracker.result();
    const held = hold?.best && { start: toVideo(hold.best.start) / 1000, end: Math.min(toVideo(hold.best.end) / 1000, duration) };
    const inVideo = reps.map(rep => ({
      start: toVideo(rep.start) / 1000, hard: toVideo(rep.hard) / 1000, end: Math.min(toVideo(rep.end) / 1000, duration), good: rep.good, cue: rep.cue,
      ...pace(rep),
    }));
    const set = {
      id: crypto.randomUUID(), createdAt: Date.now(), exercise: chosen?.id ?? await likely(movement), movement, confidence, maybe, chosen: !!chosen,
      weight: settings.weight, unit: settings.unit, reps: inVideo, trim: held ? { start: Math.max(0, held.start - 1.5), end: Math.min(duration, held.end + 1.5) } : defaultTrim(inVideo, duration),
      ...(hold ? { seconds: Math.round(hold.seconds), hold: held } : {}), ...joinWorkout(chosen?.id),
      duration, width, height, size: blob.size, thumb: null,
    };
    set.thumb = await thumbnail(blob, inVideo[0]?.hard ?? (held ? (held.start + held.end) / 2 : duration / 2)).catch(() => null);
    const frames = (hold ?? tracker).raw.map(([time, measured]) => [Math.round(toVideo(time)), measured && Object.fromEntries(
      Object.entries(measured).map(([key, value]) => [key, value === null ? null : Math.round(value * 1000) / 1000]))]);
    await store.add(set, { blob, frames });
    store.protect();
    phase = 'idle';
    // Something to celebrate, unless there's still something to sort out first.
    if (visit === current) location.replace(`#${set.chosen && (inVideo.length || set.seconds) ? 'done' : 'set'}-${set.id}`);
  } catch (error) {
    fail(error.message);
  }
}

/** A set filmed during a workout belongs to it, also when the exercise wasn't planned. */
function joinWorkout(exercise) {
  const going = active();
  if (!going || !exercise) return {};
  if (!going.items.some(item => item.exercise === exercise)) {
    going.items.push({ exercise, sets: 1, goal: isTimed(find(exercise).movement) ? 30 : 10 });
    setActive(going);
  }
  return { workout: going.id };
}

const short = value => value ? Math.round(value * 1000) / 1000 : null;
/** How far and how fast a rep went, for the numbers shown after the set. */
export const pace = rep => ({ range: short(rep.range), out: short(rep.out), back: short(rep.back) });

/** The most reps ever done of this exercise with this weight or more. */
async function findRecord() {
  const mine = current;
  record = 0;
  if (!chosen) return;
  const kilos = convert(settings.weight, settings.unit, 'kg') - 0.05;
  const sets = (await store.all()).filter(set => find(set.exercise)?.id === chosen.id && convert(set.weight, set.unit, 'kg') >= kilos);
  if (mine === current) record = Math.max(0, ...sets.map(set => isTimed(chosen.movement) ? set.seconds ?? 0 : set.reps.length));
}

/** A recognised movement still has many exercises. The one done most recently is the best guess, then the most common. */
async function likely(movement) {
  if (!movement) return null;
  const before = (await store.all()).map(set => find(set.exercise)).find(item => item?.movement === movement);
  return (before ?? withMovement(movement)[0]).id;
}

function fail(text) {
  phase = 'idle';
  camera.stop();
  onError(text);
}

export function open(newOnError) {
  current++;
  onError = newOnError;
  phase = 'idle';
  ready = false;
  tracker = hold = null;
  hand = new RaisedHand();
  $('count').classList.remove('clock');
  chosen = find(settings.exercise);
  $('liveName').textContent = chosen?.name ?? 'Any exercise';
  $('score').textContent = formatWeight(settings.weight, settings.unit);
  $('score').className = '';
  $('checks').replaceChildren();
  $('count').hidden = $('countdown').hidden = $('rail').hidden = $('liveReps').hidden = true;
  art.reset();
  stopRest();
  findRecord().catch(() => {});
  message('');
  showControls();
  camera.start({
    highQuality: true, sound: settings.sound, onFrame,
    onError: text => { if (phase === 'recording') finish(); else if (phase !== 'saving') fail(text); },
    onBusy: busy => { ready = !busy; showControls(); },
    onNoSound: () => say('Recording without sound'),
    onHide: () => { if (phase === 'countdown') cancelCountdown(); else finish(); },
  });
}

export function close() {
  current++;
  if (phase === 'countdown') cancelCountdown();
  // Leaving in the middle of a recording, for example with the back gesture, still keeps it.
  if (phase === 'recording') finish();
  $('rail').hidden = $('liveReps').hidden = true;
  $('leave').hidden = $('flip').hidden = $('timer').hidden = $('flip').disabled = false;
  hush();
}

$('shutter').addEventListener('click', () => ({ idle: startCountdown, countdown: cancelCountdown, recording: finish })[phase]?.());
$('timer').addEventListener('click', () => { nextCountdown(); showControls(); });
