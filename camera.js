// Camera, body tracking and the frame loop. Screens plug in through `start({ onFrame, ... })`.
import { PoseLandmarker } from './vendor/vision_bundle.mjs';
import { $ } from './dom.js';
import { measure } from './body.js';
import { settings as saved, save } from './settings.js';

export const video = $('video');
export const canvas = $('canvas');
export const ctx = canvas.getContext('2d');

const MODELS = {
  Fast: { file: 'models/pose_landmarker_lite.task', bytes: 5_777_746 },
  Accurate: { file: 'models/pose_landmarker_full.task', bytes: 9_398_198 },
};
const ENGINE = { js: 'vendor/vision_wasm_internal.js', wasm: 'vendor/vision_wasm_internal.wasm', bytes: 13_793_926 };

export const settings = { facing: saved.facing, model: saved.model, delegate: 'GPU' };
let stream = null, tracker = null, loadedModel = null, busy = true, running = false, visit = 0;
let handlers = {};
let engineURL;
const buffers = {};
let lockSize = false;

/** The live picture (and sound, if asked for), for recording. */
export const currentStream = () => stream;

/** While a clip is recorded the picture size must not change. */
export const keepSize = value => { lockSize = value; };

function showLoading(text, progress) {
  $('loading').hidden = false;
  $('loadingText').textContent = text;
  if (progress === undefined) $('loadingBar').removeAttribute('value');
  else $('loadingBar').value = Math.min(progress, 1);
}

/** How long a download may go without receiving anything before it's started again. */
export const network = { stallMs: 12_000, attempts: 3 };

/** Downloads a file, starting again if the connection stalls or drops. `onBytes` gets negative numbers for a restart. */
async function download(url, onBytes) {
  for (let attempt = 1; ; attempt++) {
    const abort = new AbortController();
    let timer = 0, received = 0;
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => abort.abort(), network.stallMs); };
    try {
      alive();
      const response = await fetch(url, { signal: abort.signal });
      if (!response.ok) throw new Error(`status ${response.status}`);
      const reader = response.body.getReader();
      const chunks = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        alive();
        chunks.push(value);
        received += value.length;
        onBytes(value.length);
      }
      return new Uint8Array(await new Blob(chunks).arrayBuffer());
    } catch (error) {
      console.warn(`Download of ${url} failed, attempt ${attempt}`, error);
      onBytes(-received);
      if (attempt === network.attempts) throw new Error('Body tracking couldn’t be loaded. Check your internet connection, then try again. After the first time it works offline.');
    } finally {
      clearTimeout(timer);
    }
  }
}

async function loadTracker() {
  tracker?.close();
  tracker = null;
  const model = MODELS[settings.model];
  const missing = [];
  if (!engineURL) missing.push(['engine', ENGINE.wasm, ENGINE.bytes]);
  if (!buffers[settings.model]) missing.push([settings.model, model.file, model.bytes]);
  const total = missing.reduce((sum, item) => sum + item[2], 0);
  let received = 0;
  await Promise.all(missing.map(async ([key, url]) => {
    const data = await download(url, count => {
      received += count;
      showLoading(`Loading body tracking, ${Math.round(received / 1e6)} of ${Math.round(total / 1e6)} MB`, received / total);
    });
    // Hand the downloaded engine to the library as a blob URL, so it isn't downloaded twice.
    if (key === 'engine') engineURL = URL.createObjectURL(new Blob([data], { type: 'application/wasm' }));
    else buffers[key] = data;
  }));

  showLoading('Starting body tracking…');
  const create = delegate => PoseLandmarker.createFromOptions({ wasmLoaderPath: ENGINE.js, wasmBinaryPath: engineURL }, {
    baseOptions: { modelAssetBuffer: buffers[settings.model].slice(), delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
  try {
    tracker = await create(settings.delegate);
  } catch (error) {
    if (settings.delegate === 'CPU') throw error;
    console.warn('GPU tracking unavailable, using CPU', error);
    settings.delegate = 'CPU';
    tracker = await create('CPU');
  }
  loadedModel = settings.model;
}

function closeCamera() {
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
}

async function openCamera() {
  const mine = visit;
  closeCamera();
  showLoading('Opening the camera…');
  const [width, height] = handlers.highQuality ? [1920, 1080] : [1280, 720];
  const picture = { facingMode: settings.facing, width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: 30 } };
  let opened;
  try {
    opened = await navigator.mediaDevices.getUserMedia({ video: picture, audio: !!handlers.sound });
  } catch (error) {
    if (!handlers.sound || error.name === 'NotReadableError') throw error;
    // No microphone permission shouldn't stop the recording.
    opened = await navigator.mediaDevices.getUserMedia({ video: picture });
    handlers.onNoSound?.();
  }
  // The screen may have been closed while iOS was asking for permission.
  if (mine !== visit) return void opened.getTracks().forEach(track => track.stop());
  stream = opened;
  stream.getVideoTracks()[0].addEventListener('ended', () => {
    if (running && stream === opened) fail(new Error('iOS stopped the camera. Open it again to go on.'));
  });
  video.srcObject = stream;
  await video.play();
}

function fail(error) {
  console.error(error);
  const { onError } = handlers;
  stop();
  onError?.({
    NotAllowedError: 'The camera is blocked for this page. In Safari, tap the page menu next to the address, choose Website Settings and allow Camera.',
    NotFoundError: 'No camera was found on this device.',
    NotReadableError: 'Another app is using the camera. Close it, then try again.',
  }[error.name] ?? error.message);
}

/** Runs a change with tracking paused. */
async function change(work) {
  const mine = visit;
  busy = true;
  handlers.onBusy?.(true);
  try {
    await work();
    if (mine !== visit) return;
    $('loading').hidden = true;
    handlers.onRestart?.();
  } catch (error) {
    if (mine === visit) fail(error);
  } finally {
    if (mine === visit) {
      busy = false;
      handlers.onBusy?.(false);
    }
  }
}

async function keepScreenOn() {
  try { await navigator.wakeLock?.request('screen'); } catch { /* not essential */ }
}

export async function start(newHandlers) {
  stop();
  handlers = newHandlers;
  const mine = ++visit;
  if (!navigator.mediaDevices?.getUserMedia) {
    return fail(new Error('This browser doesn’t give pages access to the camera. Open this page in Safari.'));
  }
  running = true;
  keepScreenOn();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  await change(async () => {
    await openCamera();
    if ((!tracker || loadedModel !== settings.model) && mine === visit) await loadTracker();
  });
  if (mine === visit) nextFrame(mine);
}

export function stop() {
  visit++;
  running = false;
  closeCamera();
  video.srcObject = null;
}

export const flip = () => change(async () => {
  settings.facing = settings.facing === 'user' ? 'environment' : 'user';
  save({ facing: settings.facing });
  await openCamera();
});
export const switchModel = () => change(async () => {
  settings.model = settings.model === 'Fast' ? 'Accurate' : 'Fast';
  save({ model: settings.model });
  await loadTracker();
});
export const switchProcessor = () => change(async () => {
  settings.delegate = settings.delegate === 'GPU' ? 'CPU' : 'GPU';
  await loadTracker();
});

function nextFrame(mine) {
  const run = () => {
    if (!running || mine !== visit) return;
    if (!busy && tracker && video.videoWidth) {
      try {
        track();
      } catch (error) {
        return fail(error);
      }
    }
    nextFrame(mine);
  };
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(run);
  else requestAnimationFrame(run);
}

function track() {
  // Normally only the lines are drawn, on a clear layer over the live picture, which keeps phones cool.
  const scale = handlers.paintPicture ? 1 : Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.round(video.videoWidth * scale), height = Math.round(video.videoHeight * scale);
  if (!lockSize && (canvas.width !== width || canvas.height !== height)) {
    canvas.width = width;
    canvas.height = height;
  }
  const now = performance.now();
  const result = tracker.detectForVideo(video, now);
  const cost = performance.now() - now;
  if (handlers.paintPicture) ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  else ctx.clearRect(0, 0, canvas.width, canvas.height);
  const points = result.landmarks[0] ?? null, world = result.worldLandmarks[0] ?? null;
  const measured = world && measure(world, points.map(point => point.visibility), points, video.videoWidth / video.videoHeight);
  handlers.onFrame({ points, world, measured, now, cost });
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return handlers.onHide?.();
  if (running) {
    keepScreenOn();
    video.play().catch(() => {});
  }
});

// ---------- Drawing on the body ----------

export const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
const VISIBLE = 0.5;

/** Draws the tracked body. Bones listed in `wrong` are red; `labels` are [point, text] pairs. */
export function drawBody(points, { wrong = [], labels = [] } = {}) {
  const { width, height } = canvas;
  const unit = Math.min(width, height) / 100;
  const visible = i => points[i].visibility >= VISIBLE;
  const x = i => points[i].x * width, y = i => points[i].y * height;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const lines = (bones, color, thickness) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = unit * thickness;
    ctx.beginPath();
    for (const [a, b] of bones) if (visible(a) && visible(b)) { ctx.moveTo(x(a), y(a)); ctx.lineTo(x(b), y(b)); }
    ctx.stroke();
  };
  const isWrong = ([a, b]) => wrong.some(([c, d]) => a === c && b === d);
  lines(BONES, 'rgba(0,0,0,.45)', 1.5);
  lines(BONES.filter(bone => !isWrong(bone)), '#fff', 0.85);
  lines(BONES.filter(isWrong), '#ff4a3d', 1.3);
  ctx.fillStyle = '#fff';
  for (const i of new Set(BONES.flat())) if (visible(i)) { ctx.beginPath(); ctx.arc(x(i), y(i), unit * 1.05, 0, Math.PI * 2); ctx.fill(); }
  ctx.font = `600 ${unit * 4.6}px -apple-system, system-ui, 'Segoe UI', sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const [i, text] of labels) {
    if (!visible(i)) continue;
    const w = ctx.measureText(text).width + unit * 3, h = unit * 6.6;
    const left = Math.min(x(i) + unit * 3, width - w - unit), top = y(i) - h / 2;
    ctx.fillStyle = 'rgba(0,0,0,.6)';
    ctx.beginPath();
    ctx.roundRect(left, top, w, h, unit * 1.6);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(text, left + unit * 1.5, y(i) + unit * 0.3);
  }
}
