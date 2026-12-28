import { FilesetResolver, PoseLandmarker } from './vendor/vision_bundle.mjs';

const $ = id => document.getElementById(id);
const video = $('video');
const canvas = $('canvas');
const ctx = canvas.getContext('2d');

const MODELS = {
  Fast: { file: 'models/pose_landmarker_lite.task', bytes: 5_777_746 },
  Accurate: { file: 'models/pose_landmarker_full.task', bytes: 9_398_198 },
};
const ENGINE = { js: 'vendor/vision_wasm_internal.js', wasm: 'vendor/vision_wasm_internal.wasm', bytes: 13_793_926 };

// Body points used by the app (MediaPipe's numbering) and the lines between them.
const P = { shoulderL: 11, shoulderR: 12, elbowL: 13, elbowR: 14, wristL: 15, wristR: 16, hipL: 23, hipR: 24, kneeL: 25, kneeR: 26, ankleL: 27, ankleR: 28 };
const KEY_POINTS = Object.values(P);
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
const ANGLES = [
  [P.shoulderL, P.elbowL, P.wristL], [P.shoulderR, P.elbowR, P.wristR],
  [P.hipL, P.kneeL, P.ankleL], [P.hipR, P.kneeR, P.ankleR],
];
const VISIBLE = 0.5;
const MAX_CLIP_SECONDS = 30;

const state = {
  facing: 'environment', model: 'Fast', delegate: 'GPU',
  stream: null, tracker: null, busy: true, running: false,
  recorder: null, clipStart: 0, clipFile: null, clipTimer: 0,
};
let stats = newStats();
const buffers = {};
let engineURL;

function newStats() {
  return { times: [], costs: [], frames: 0, withBody: 0, fullBody: 0, startedAt: 0, firstFps: 0, fps: 0 };
}

// ---------- Loading ----------

function showLoading(text, progress) {
  $('loading').hidden = false;
  $('loadingText').textContent = text;
  if (progress === undefined) $('loadingBar').removeAttribute('value');
  else $('loadingBar').value = Math.min(progress, 1);
}

async function download(url, onBytes) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Couldn't load ${url} (${response.status})`);
  const reader = response.body.getReader();
  const chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    onBytes(value.length);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

async function loadTracker() {
  state.tracker?.close();
  state.tracker = null;

  const model = MODELS[state.model];
  const missing = [];
  if (!buffers.engine) missing.push(['engine', ENGINE.wasm, ENGINE.bytes]);
  if (!buffers[state.model]) missing.push([state.model, model.file, model.bytes]);
  const total = missing.reduce((sum, item) => sum + item[2], 0);
  let received = 0;
  await Promise.all(missing.map(async ([key, url]) => {
    buffers[key] = await download(url, count => {
      received += count;
      showLoading(`Loading body tracking, ${Math.round(received / 1e6)} of ${Math.round(total / 1e6)} MB`, received / total);
    });
  }));
  // Hand the downloaded engine to the library as a blob URL, so it isn't downloaded twice.
  engineURL ??= URL.createObjectURL(new Blob([buffers.engine], { type: 'application/wasm' }));

  showLoading('Starting body tracking…');
  const files = { wasmLoaderPath: ENGINE.js, wasmBinaryPath: engineURL };
  const create = delegate => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: buffers[state.model].slice(), delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
  try {
    state.tracker = await create(state.delegate);
  } catch (error) {
    if (state.delegate === 'CPU') throw error;
    console.warn('GPU tracking unavailable, using CPU', error);
    state.delegate = 'CPU';
    state.tracker = await create('CPU');
  }
  $('processor').textContent = state.delegate;
  $('model').textContent = state.model;
}

async function openCamera() {
  state.stream?.getTracks().forEach(track => track.stop());
  showLoading('Opening the camera…');
  state.stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: state.facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
  });
  state.stream.getVideoTracks()[0].addEventListener('ended', () => {
    fail(new Error('iOS stopped the camera. Tap Start to open it again.'));
  });
  video.srcObject = state.stream;
  await video.play();
}

/** Runs a change (camera, model, processor) with tracking paused, then starts measuring afresh. */
async function change(work) {
  if (state.recorder) return;
  state.busy = true;
  setControls(false);
  try {
    await work();
    stats = newStats();
    $('loading').hidden = true;
  } catch (error) {
    fail(error);
  } finally {
    state.busy = false;
    setControls(true);
  }
}

function setControls(enabled) {
  for (const id of ['flip', 'model', 'processor', 'results', 'record']) $(id).disabled = !enabled;
}

function fail(error) {
  console.error(error);
  state.running = false;
  stopClip();
  state.stream?.getTracks().forEach(track => track.stop());
  $('live').hidden = true;
  $('start').hidden = false;
  $('startError').hidden = false;
  $('startError').textContent = {
    NotAllowedError: 'The camera is blocked. In Safari, tap the page menu next to the address, then Website Settings, and allow Camera. Then tap Start again.',
    NotFoundError: 'No camera was found on this device.',
    NotReadableError: 'Another app is using the camera. Close it and tap Start again.',
  }[error.name] ?? error.message;
}

// ---------- Tracking ----------

function nextFrame() {
  if (!state.running) return;
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onFrame);
  else requestAnimationFrame(onFrame);
}

function onFrame() {
  if (!state.running) return;
  if (!state.busy && state.tracker && video.videoWidth) {
    try {
      track();
    } catch (error) {
      return fail(error);
    }
  }
  nextFrame();
}

function track() {
  // Resizing would break a clip that is being recorded.
  if (!state.recorder && (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight)) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }
  const now = performance.now();
  const result = state.tracker.detectForVideo(video, now);
  const cost = performance.now() - now;

  const points = result.landmarks[0];
  const world = result.worldLandmarks[0];
  const seen = points ? KEY_POINTS.filter(i => points[i].visibility >= VISIBLE) : [];
  measure(now, cost, seen.length);
  draw(points, world);
  updateHud(points, seen);
}

function measure(now, cost, seenCount) {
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

function angle(a, b, c) {
  const u = [a.x - b.x, a.y - b.y, a.z - b.z];
  const v = [c.x - b.x, c.y - b.y, c.z - b.z];
  const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  return Math.acos(Math.max(-1, Math.min(1, dot / (Math.hypot(...u) * Math.hypot(...v))))) * 180 / Math.PI;
}

function draw(points, world) {
  const { width, height } = canvas;
  const unit = Math.min(width, height) / 100;
  ctx.drawImage(video, 0, 0, width, height);

  if (points) {
    const visible = i => points[i].visibility >= VISIBLE;
    const x = i => points[i].x * width;
    const y = i => points[i].y * height;
    ctx.lineCap = 'round';
    ctx.lineWidth = unit;
    ctx.strokeStyle = '#c6ff3d';
    ctx.beginPath();
    for (const [a, b] of BONES) {
      if (visible(a) && visible(b)) { ctx.moveTo(x(a), y(a)); ctx.lineTo(x(b), y(b)); }
    }
    ctx.stroke();
    ctx.fillStyle = '#fff';
    for (const i of KEY_POINTS) {
      if (visible(i)) { ctx.beginPath(); ctx.arc(x(i), y(i), unit * 1.1, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.font = `800 ${unit * 4.5}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = unit * 0.9;
    ctx.strokeStyle = '#000';
    for (const [a, b, c] of ANGLES) {
      if (![a, b, c].every(visible)) continue;
      const label = `${Math.round(angle(world[a], world[b], world[c]))}°`;
      ctx.strokeText(label, x(b) + unit * 2.5, y(b));
      ctx.fillText(label, x(b) + unit * 2.5, y(b));
    }
  }

  if (state.recorder) {
    const seconds = Math.floor((performance.now() - state.clipStart) / 1000);
    const w = unit * 46, h = unit * 18, left = unit * 5, top = height - h - unit * 12;
    ctx.fillStyle = '#000b';
    ctx.beginPath();
    ctx.roundRect(left, top, w, h, unit * 3);
    ctx.fill();
    ctx.fillStyle = '#c6ff3d';
    ctx.font = `800 ${unit * 4}px system-ui, sans-serif`;
    ctx.fillText('REPS TEST CLIP', left + unit * 4, top + unit * 5);
    ctx.fillStyle = '#fff';
    ctx.font = `900 ${unit * 7.5}px system-ui, sans-serif`;
    ctx.fillText(`0:${String(seconds).padStart(2, '0')}`, left + unit * 4, top + unit * 12);
  }
}

function updateHud(points, seen) {
  $('fps').textContent = stats.fps ? Math.round(stats.fps) : '–';
  let text = 'Whole body tracked';
  if (!points || seen.length < 4) text = 'Looking for you…';
  else if (![P.ankleL, P.ankleR].some(i => seen.includes(i))) text = 'Step back, I can’t see your feet';
  else if (seen.length < KEY_POINTS.length) text = `Tracking ${seen.length} of ${KEY_POINTS.length} joints`;
  if ($('status').textContent !== text) $('status').textContent = text;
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
  else if (fps < 12) [verdict, detail] = ['Too slow', 'Fast reps could be missed at this speed. Try the Fast model or the other processor.'];
  else if (fps < 20) [verdict, detail] = ['Usable', 'Normal reps can be counted, but the lines may lag behind you.'];

  $('verdict').textContent = verdict;
  $('verdictDetail').textContent = detail;
  $('report').textContent = [
    `Verdict: ${verdict}`,
    `Speed now: ${fps}/s (after 5 s: ${Math.round(stats.firstFps) || '–'}/s)`,
    `Time per check: ${at(.5)} ms typical, ${at(.95)} ms slow`,
    `Body seen: ${percent(stats.withBody)}%, all joints: ${percent(stats.fullBody)}%`,
    `Measured: ${seconds} s, ${stats.frames} checks`,
    `Model: ${state.model}, processor: ${state.delegate}`,
    `Camera: ${state.facing === 'user' ? 'front' : 'back'}, ${canvas.width}x${canvas.height}`,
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
  if (!type) return void ($('status').textContent = 'This browser can’t record video');
  const chunks = [];
  const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 6_000_000 });
  recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  recorder.onstop = () => {
    clearTimeout(state.clipTimer);
    recorder.stream.getTracks().forEach(track => track.stop());
    state.recorder = null;
    $('record').classList.remove('on');
    setControls(true);
    const base = type.split(';')[0];
    state.clipFile = new File(chunks, `reps-test.${base.split('/')[1]}`, { type: base });
    if (!state.clipFile.size) return;
    URL.revokeObjectURL($('clip').src);
    $('clip').src = URL.createObjectURL(state.clipFile);
    $('clipSheet').showModal();
  };
  recorder.start(1000);
  state.recorder = recorder;
  state.clipStart = performance.now();
  state.clipTimer = setTimeout(stopClip, MAX_CLIP_SECONDS * 1000);
  setControls(false);
  $('record').disabled = false;
  $('record').classList.add('on');
}

function stopClip() {
  if (state.recorder?.state === 'recording') state.recorder.stop();
}

async function shareClip() {
  const data = { files: [state.clipFile] };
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
  link.download = state.clipFile.name;
  link.click();
}

// ---------- Wiring ----------

async function keepScreenOn() {
  try { await navigator.wakeLock?.request('screen'); } catch { /* not essential */ }
}

$('startButton').addEventListener('click', async () => {
  $('startError').hidden = true;
  if (!navigator.mediaDevices?.getUserMedia) {
    return fail(new Error('This browser doesn’t give pages access to the camera. Open this page in Safari.'));
  }
  $('start').hidden = true;
  $('live').hidden = false;
  keepScreenOn();
  state.running = true;
  await change(async () => {
    await openCamera();
    if (!state.tracker) await loadTracker();
  });
  nextFrame();
});
$('flip').addEventListener('click', () => change(async () => {
  state.facing = state.facing === 'user' ? 'environment' : 'user';
  await openCamera();
}));
$('model').addEventListener('click', () => change(async () => {
  state.model = state.model === 'Fast' ? 'Accurate' : 'Fast';
  await loadTracker();
}));
$('processor').addEventListener('click', () => change(async () => {
  state.delegate = state.delegate === 'GPU' ? 'CPU' : 'GPU';
  await loadTracker();
}));
$('record').addEventListener('click', () => state.recorder ? stopClip() : startClip());
$('results').addEventListener('click', showResults);
$('copy').addEventListener('click', copyResults);
$('share').addEventListener('click', shareClip);
for (const button of document.querySelectorAll('dialog .close')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}
$('clipSheet').addEventListener('close', () => $('clip').pause());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return stopClip();
  if (state.running) {
    keepScreenOn();
    video.play().catch(() => {});
  }
});
