// Records a set: countdown, video, live exercise detection and rep counting, then saves everything.
import * as camera from './camera.js';
import { EXERCISES, JOINTS as J, measure } from './form.js';
import { SetTracker } from './detect.js';
import { placement } from './placement.js';
import { defaultTrim } from './edit.js';
import { clock, nextCountdown, settings } from './settings.js';
import { inspect, thumbnail, tidy } from './export.js';
import { beep, hush, say, unlock } from './voice.js';
import * as store from './store.js';

const $ = id => document.getElementById(id);
const FEEDBACK_MS = 2200;

let phase = 'idle'; // idle, countdown, recording, saving
let ready = false, tracker = null, recording = null, countdownTimer = 0, startedAt = 0;
let lastRep = null, shownCount = -1, onError = null, current = 0;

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
  $('flipRecord').disabled = $('timer').disabled = !ready || phase !== 'idle';
  $('timer').textContent = `${settings.countdown} s timer`;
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

function onFrame({ points, world, now }) {
  const measured = world ? measure(world, points.map(point => point.visibility)) : null;
  const chosen = EXERCISES[tracker?.exercise ?? settings.exercise] ?? null;

  if (phase !== 'recording') {
    if (points) camera.drawBody(points);
    if (phase === 'idle') message(placement(points, measured, chosen) ?? 'You’re in the picture. Press record');
    return;
  }

  const { exercise, count, state, rep, justFound } = tracker.update(measured, now);
  const info = EXERCISES[exercise];
  if (points) {
    const labels = [];
    if (info && state?.value) {
      const side = points[J.kneeL].visibility + points[J.elbowL].visibility >= points[J.kneeR].visibility + points[J.elbowR].visibility ? 'L' : 'R';
      labels.push([J[info.target.joint + side], `${Math.round(state.value)}°`]);
    }
    camera.drawBody(points, { labels });
  }

  $('score').textContent = clock((now - startedAt) / 1000);
  $('liveName').textContent = info?.name ?? 'Watching…';
  showCount(count);

  if (rep) {
    lastRep = { ...rep, at: now };
    const spoken = rep.good ? String(count) : `${count}. ${rep.cue}`;
    say(justFound ? `${info.name}. ${spoken}` : spoken, { always: true });
  }
  if (lastRep && now - lastRep.at < FEEDBACK_MS) return message(lastRep.good ? `Rep ${count}` : lastRep.cue, lastRep.good ? 'good' : 'fix');
  const problem = placement(points, measured);
  message(info ? (points ? 'Keep going' : 'I can’t see you') : problem ?? 'Do a rep and I’ll work out the exercise');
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
  tracker = new SetTracker(settings.exercise || null);
  lastRep = null;
  shownCount = -1;
  startedAt = performance.now();
  phase = 'recording';
  $('count').hidden = false;
  showCount(0);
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
    const { exercise, confidence, reps } = tracker.result();
    const inVideo = reps.map(rep => ({
      start: toVideo(rep.start) / 1000, hard: toVideo(rep.hard) / 1000, end: Math.min(toVideo(rep.end) / 1000, duration), good: rep.good, cue: rep.cue,
    }));
    const set = {
      id: crypto.randomUUID(), createdAt: Date.now(), exercise, confidence, chosen: !!settings.exercise,
      weight: settings.weight, unit: settings.unit, reps: inVideo, trim: defaultTrim(inVideo, duration),
      duration, width, height, size: blob.size, thumb: null,
    };
    set.thumb = await thumbnail(blob, inVideo[0]?.hard ?? duration / 2).catch(() => null);
    const frames = tracker.frames.map(frame => Object.fromEntries(
      Object.entries({ ...frame, time: toVideo(frame.time) }).map(([key, value]) => [key, typeof value === 'number' ? Math.round(value * 100) / 100 : value])));
    await store.add(set, { blob, frames });
    store.protect();
    phase = 'idle';
    if (visit === current) location.replace(`#set-${set.id}`);
  } catch (error) {
    fail(error.message);
  }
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
  tracker = null;
  $('liveName').textContent = 'Get set up';
  $('score').textContent = '';
  $('checks').replaceChildren();
  $('depth').hidden = $('count').hidden = $('countdown').hidden = true;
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
  $('leave').hidden = false;
  hush();
}

$('shutter').addEventListener('click', () => ({ idle: startCountdown, countdown: cancelCountdown, recording: finish })[phase]?.());
$('flipRecord').addEventListener('click', camera.flip);
$('timer').addEventListener('click', () => { nextCountdown(); showControls(); });
