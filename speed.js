// The speed test: how fast and how reliably this phone can track a body, plus a test recording.
import * as camera from './camera.js';
import { $ } from './dom.js';
import { JOINTS, jointAngle } from './body.js';
import { BodyArt } from './bodyart.js';

const { canvas, ctx, settings } = camera;
const P = JOINTS, art = new BodyArt(ctx);
const KEY_POINTS = Object.entries(P).filter(([name]) => !/ear|heel|toe/.test(name)).map(([, index]) => index);
const ANGLES = [
  [P.shoulderL, P.elbowL, P.wristL], [P.shoulderR, P.elbowR, P.wristR],
  [P.hipL, P.kneeL, P.ankleL], [P.hipR, P.kneeR, P.ankleR],
];
const VISIBLE = 0.5;
const MAX_CLIP_SECONDS = 30;

let stats = newStats();
let recorder = null, clipStart = 0, clipTimer = 0, clipFile = null;

function newStats() {
  return { times: [], costs: [], frames: 0, withBody: 0, fullBody: 0, startedAt: 0, firstFps: 0, fps: 0 };
}

function onFrame({ points, world, now, cost }) {
  const seen = points ? KEY_POINTS.filter(i => points[i].visibility >= VISIBLE) : [];
  count(now, cost, seen.length);
  if (points) {
    const visible = i => points[i].visibility >= VISIBLE;
    art.draw(points, now, {
      labels: ANGLES.filter(joints => joints.every(visible))
        .map(([a, b, c]) => [b, `${Math.round(jointAngle(world[a], world[b], world[c]))}°`]),
    });
  }
  if (recorder) drawClipLabel();

  $('score').textContent = stats.fps ? `${Math.round(stats.fps)} per second` : '';
  let text = 'I can see your whole body';
  if (!points || seen.length < 4) text = 'Step into the picture';
  else if (![P.ankleL, P.ankleR].some(i => seen.includes(i))) text = 'Step back, I can’t see your feet';
  else if (seen.length < KEY_POINTS.length) text = `I can see ${seen.length} of ${KEY_POINTS.length} joints`;
  if ($('message').textContent !== text) $('message').textContent = text;
}

function count(now, cost, seenCount) {
  if (!stats.startedAt) stats.startedAt = now;
  stats.frames++;
  if (seenCount >= 4) stats.withBody++;
  if (seenCount === KEY_POINTS.length) stats.fullBody++;
  stats.costs.push(cost);
  if (stats.costs.length > 900) stats.costs.shift();
  stats.times.push(now);
  while (now - stats.times[0] > 2000) stats.times.shift();
  const span = now - stats.times[0];
  if (span > 500) stats.fps = (stats.times.length - 1) / span * 1000;
  // Kept to see whether the phone slows down as it warms up.
  if (!stats.firstFps && now - stats.startedAt > 5000) stats.firstFps = stats.fps;
}

function drawClipLabel() {
  const { width, height } = canvas;
  const unit = Math.min(width, height) / 100;
  const seconds = Math.floor((performance.now() - clipStart) / 1000);
  const left = unit * 6, bottom = height - unit * 14;
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(0,0,0,.6)';
  ctx.shadowBlur = unit * 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 ${unit * 5}px -apple-system, system-ui, sans-serif`;
  ctx.fillText('Test clip', left, bottom - unit * 13);
  ctx.font = `700 ${unit * 14}px -apple-system, system-ui, sans-serif`;
  ctx.fillText(`0:${String(seconds).padStart(2, '0')}`, left, bottom);
  ctx.shadowColor = 'transparent';
}

// ---------- Results ----------

function showResults() {
  const seconds = stats.startedAt ? Math.round((performance.now() - stats.startedAt) / 1000) : 0;
  const costs = [...stats.costs].sort((a, b) => a - b);
  const at = share => costs.length ? Math.round(costs[Math.floor((costs.length - 1) * share)]) : 0;
  const percent = count => stats.frames ? Math.round(count / stats.frames * 100) : 0;
  const fps = Math.round(stats.fps);

  // A rep takes 1 to 3 seconds, so about 12 checks a second is enough to count it.
  let verdict = 'Fast enough', detail = 'Rep counting should work well at this speed.';
  if (seconds < 15 || !stats.fps) [verdict, detail] = ['Keep going a bit longer', 'Move around for at least 15 seconds to get a fair measurement.'];
  else if (stats.withBody / stats.frames < 0.3) [verdict, detail] = ['I barely saw you', 'Step back so your whole body is in the picture, then try again.'];
  else if (fps < 12) [verdict, detail] = ['Too slow', 'Quick reps could be missed. Try the Fast model or switch between GPU and CPU.'];
  else if (fps < 20) [verdict, detail] = ['Usable', 'Normal reps can be counted, but the lines may lag behind you.'];

  $('verdict').textContent = verdict;
  $('verdictDetail').textContent = detail;
  $('report').textContent = [
    `Verdict: ${verdict}`,
    `Speed now: ${fps}/s (after 5 s: ${Math.round(stats.firstFps) || '–'}/s)`,
    `Time per check: ${at(.5)} ms typical, ${at(.95)} ms slow`,
    `Body seen: ${percent(stats.withBody)}%, all joints: ${percent(stats.fullBody)}%`,
    `Measured: ${seconds} s, ${stats.frames} checks`,
    `Model: ${settings.model}, processor: ${settings.delegate}`,
    `Camera: ${settings.facing === 'user' ? 'front' : 'back'}, ${canvas.width}x${canvas.height}`,
    `Clip format: ${clipType() || 'recording not supported'}`,
    `Browser: ${navigator.userAgent}`,
  ].join('\n');
  $('copy').textContent = 'Copy results';
  $('resultSheet').showModal();
}

async function copyResults() {
  try {
    await navigator.clipboard.writeText($('report').textContent);
    $('copy').textContent = 'Copied';
  } catch {
    getSelection().selectAllChildren($('report'));
    $('copy').textContent = 'Selected, now tap Copy';
  }
}

// ---------- Test clip ----------

function clipType() {
  if (!window.MediaRecorder || !canvas.captureStream) return '';
  return ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm'].find(type => MediaRecorder.isTypeSupported(type)) ?? '';
}

function startClip() {
  const type = clipType();
  if (!type) return void ($('message').textContent = 'This browser can’t record video');
  const chunks = [];
  const current = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 6_000_000 });
  current.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  current.onstop = () => {
    clearTimeout(clipTimer);
    current.stream.getTracks().forEach(track => track.stop());
    recorder = null;
    camera.keepSize(false);
    $('record').textContent = 'Record';
    setControls(true);
    const base = type.split(';')[0];
    clipFile = new File(chunks, `reps-test.${base.split('/')[1]}`, { type: base });
    if (!clipFile.size) return;
    URL.revokeObjectURL($('clip').src);
    $('clip').src = URL.createObjectURL(clipFile);
    $('clipSheet').showModal();
  };
  current.start(1000);
  recorder = current;
  camera.keepSize(true);
  clipStart = performance.now();
  clipTimer = setTimeout(stopClip, MAX_CLIP_SECONDS * 1000);
  setControls(false);
  $('record').disabled = false;
  $('record').textContent = 'Stop';
}

function stopClip() {
  if (recorder?.state === 'recording') recorder.stop();
}

async function shareClip() {
  const data = { files: [clipFile] };
  if (navigator.canShare?.(data)) {
    try {
      await navigator.share(data);
    } catch (error) {
      if (error.name !== 'AbortError') $('share').textContent = 'Sharing failed, try again';
    }
    return;
  }
  const link = document.createElement('a');
  link.href = $('clip').src;
  link.download = clipFile.name;
  link.click();
}

function setControls(enabled) {
  for (const id of ['flip', 'model', 'processor', 'results', 'record']) $(id).disabled = !enabled;
}

export function open(onError) {
  $('liveName').textContent = 'Speed test';
  $('score').textContent = '';
  $('score').className = '';
  $('message').textContent = '';
  $('message').className = '';
  $('checks').replaceChildren();
  $('count').hidden = $('countdown').hidden = true;
  camera.start({
    paintPicture: true, onFrame, onError, onHide: stopClip, onBusy: busy => setControls(!busy),
    onRestart: () => {
      stats = newStats();
      $('model').textContent = settings.model;
      $('processor').textContent = settings.delegate;
    },
  });
}

export function close() {
  stopClip();
  for (const id of ['resultSheet', 'clipSheet']) if ($(id).open) $(id).close();
}

$('model').addEventListener('click', camera.switchModel);
$('processor').addEventListener('click', camera.switchProcessor);
$('record').addEventListener('click', () => recorder ? stopClip() : startClip());
$('results').addEventListener('click', showResults);
$('copy').addEventListener('click', copyResults);
$('share').addEventListener('click', shareClip);
for (const button of document.querySelectorAll('dialog .close')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}
$('clipSheet').addEventListener('close', () => $('clip').pause());
