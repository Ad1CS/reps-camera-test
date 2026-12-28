// One saved set: play it with the graphics on top, correct it, and turn it into a video to share.
import { EXERCISES } from './form.js';
import { recount } from './detect.js';
import { drawOverlay, title } from './overlay.js';
import { addRep, defaultTrim, moveTrim, removeRep } from './edit.js';
import { canExport, fileName, makeVideo } from './export.js';
import { count, parseWeight } from './settings.js';
import { choices, confirm } from './dialog.js';
import { fillExercises } from './sets.js';
import * as store from './store.js';

const $ = id => document.getElementById(id);
const video = $('playback'), canvas = $('overlay'), ctx = canvas.getContext('2d');
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>';

let set = null, source = null, url = null, selected = -1, job = null, finished = null, loop = 0, visit = 0;

fillExercises($('setExercise'), 'Not sure');
$('play').innerHTML = PLAY;

// ---------- Showing ----------

function notice(text) {
  $('notice').textContent = text;
  $('notice').hidden = !text;
}

function drawFrame() {
  const width = Math.min(set.width, 1080), height = Math.round(set.height * width / set.width);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  ctx.clearRect(0, 0, width, height);
  const { start, end } = set.trim;
  // While paused, skip the graphics' entrance so they can always be seen.
  drawOverlay(ctx, width, height, set, Math.max(video.paused ? start + 0.6 : start, Math.min(video.currentTime, end)));
  $('head').style.left = `${video.currentTime / set.duration * 100}%`;
}

function follow() {
  if (!set) return;
  if (!video.paused && video.currentTime >= set.trim.end) video.pause();
  drawFrame();
  loop = requestAnimationFrame(follow);
}

function showTimeline() {
  const at = time => `${time / set.duration * 100}%`;
  const { start, end } = set.trim;
  $('kept').style.left = $('trimStart').style.left = at(start);
  $('kept').style.right = `${100 - end / set.duration * 100}%`;
  $('trimEnd').style.left = at(end);
  for (const [id, value] of [['trimStart', start], ['trimEnd', end]]) {
    const handle = $(id);
    handle.setAttribute('aria-valuemin', 0);
    handle.setAttribute('aria-valuemax', set.duration.toFixed(1));
    handle.setAttribute('aria-valuenow', value.toFixed(1));
    handle.setAttribute('aria-valuetext', `${value.toFixed(1)} seconds`);
  }
  $('marks').replaceChildren(...set.reps.map((rep, i) => {
    const mark = document.createElement('button');
    mark.style.left = at(rep.end);
    mark.setAttribute('aria-label', `Rep ${i + 1}, ${rep.end.toFixed(1)} seconds`);
    mark.setAttribute('aria-pressed', i === selected);
    mark.dataset.rep = i;
    return mark;
  }));
}

function showForm() {
  const judged = set.reps.filter(rep => rep.good !== undefined && !rep.manual);
  const box = $('formResult');
  box.replaceChildren();
  if (!judged.length) return;
  const good = judged.filter(rep => rep.good).length;
  const cues = {};
  for (const { cue } of judged) if (cue) cues[cue] = (cues[cue] ?? 0) + 1;
  const [worst] = Object.entries(cues).sort((a, b) => b[1] - a[1]);
  const heading = document.createElement('strong'), text = document.createElement('p');
  heading.textContent = good === judged.length ? 'Good form on every rep' : `Good form on ${good} of ${judged.length} reps`;
  text.textContent = worst ? `Work on this next: ${worst[0][0].toLowerCase()}${worst[0].slice(1)}.` : '';
  box.append(heading, text);
}

function show() {
  $('setName').textContent = set.exercise ? title(set) : 'Pick the exercise';
  $('setExercise').value = set.exercise ?? '';
  $('repCount').textContent = count(set.reps.length, 'rep');
  $('removeRep').disabled = !set.reps.length;
  $('removeRep').textContent = selected >= 0 ? `Remove rep ${selected + 1}` : 'Remove';
  showTimeline();
  showForm();
}

/** Saves a correction. A video made before it no longer matches, so it's thrown away. */
function change(changes) {
  Object.assign(set, changes);
  forgetVideo();
  show();
  store.update(set).catch(error => notice(error.message));
}

// ---------- Playing ----------

async function toggle() {
  if (!video.paused) return video.pause();
  if (video.currentTime < set.trim.start - 0.05 || video.currentTime >= set.trim.end - 0.1) video.currentTime = set.trim.start;
  try { await video.play(); } catch (error) { if (error.name !== 'AbortError') notice('Tap the video again to play it.'); }
}
$('play').addEventListener('click', toggle);
for (const event of ['play', 'pause']) video.addEventListener(event, () => {
  $('play').classList.toggle('playing', !video.paused);
  $('play').setAttribute('aria-label', video.paused ? 'Play' : 'Pause');
});

// ---------- Timeline ----------

const timeAt = event => {
  const box = $('track').getBoundingClientRect();
  return Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) * set.duration;
};
function drag(element, onMove, onEnd = () => {}) {
  element.addEventListener('pointerdown', event => {
    event.preventDefault();
    element.setPointerCapture(event.pointerId);
    video.pause();
    onMove(event, true);
    const move = next => onMove(next, false);
    const end = () => { element.removeEventListener('pointermove', move); onEnd(); };
    element.addEventListener('pointermove', move);
    element.addEventListener('lostpointercapture', end, { once: true });
  });
}
drag($('track'), (event, first) => {
  const mark = first ? event.target.closest('[data-rep]') : null;
  if (mark) return select(Number(mark.dataset.rep));
  if (first && selected >= 0) select(-1);
  if (!$('track').dataset.onMark) video.currentTime = timeAt(event);
});
function select(index) {
  selected = index;
  if (index >= 0) video.currentTime = set.reps[index].end;
  $('track').dataset.onMark = index >= 0 ? 'yes' : '';
  show();
}
for (const [id, edge] of [['trimStart', 'start'], ['trimEnd', 'end']]) {
  const move = time => { set.trim = moveTrim(set.trim, edge, time, set.duration); video.currentTime = set.trim[edge]; showTimeline(); };
  drag($(id), event => move(timeAt(event)), () => change({ trim: set.trim }));
  $(id).addEventListener('keydown', event => {
    const step = { ArrowLeft: -0.2, ArrowRight: 0.2 }[event.key];
    if (!step) return;
    event.preventDefault();
    move(set.trim[edge] + step);
    change({ trim: set.trim });
  });
}

// ---------- Corrections ----------

$('marks').addEventListener('click', event => {
  // Keyboard and VoiceOver; touches are handled above.
  const mark = event.target.closest('[data-rep]');
  if (mark && event.detail === 0) select(Number(mark.dataset.rep));
});
$('addRep').addEventListener('click', () => {
  const reps = addRep(set.reps, video.currentTime);
  if (reps === set.reps) return notice('There is already a rep here. Move along the video first.');
  notice('');
  selected = -1;
  change({ reps });
});
$('removeRep').addEventListener('click', () => {
  const index = selected >= 0 ? selected : set.reps.length - 1;
  selected = -1;
  $('track').dataset.onMark = '';
  notice('');
  change({ reps: removeRep(set.reps, index) });
});
$('setExercise').addEventListener('change', () => {
  const exercise = $('setExercise').value || null;
  selected = -1;
  if (!exercise) return change({ exercise });
  const reps = recount(source.frames, exercise).reps.map(rep => ({ start: rep.start / 1000, hard: rep.hard / 1000, end: Math.min(rep.end / 1000, set.duration), good: rep.good, cue: rep.cue }));
  // If this exercise's counter found nothing, the reps already there are the better guess.
  if (!reps.length && set.reps.length) {
    notice('I couldn’t recount for this exercise, so I kept your reps.');
    return change({ exercise, chosen: true, reps: set.reps.map(({ start, hard, end }) => ({ start, hard, end, manual: true })) });
  }
  notice(`Counted again as ${EXERCISES[exercise].name.toLowerCase()}: ${count(reps.length, 'rep')}.`);
  change({ exercise, chosen: true, reps, trim: defaultTrim(reps, set.duration) });
});
$('setWeight').addEventListener('change', () => {
  const weight = parseWeight($('setWeight').value);
  if (weight === null) {
    $('setWeight').value = set.weight || '';
    return notice('Enter a weight from 0 to 999.');
  }
  notice('');
  change({ weight });
});
$('deleteSet').addEventListener('click', async () => {
  if (!await confirm('Delete this set?', 'The set and its video are removed for good. A video you saved to Photos is kept.', 'Delete')) return;
  const { id } = set;
  location.hash = '';
  await store.remove(id);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
});

// ---------- Making and sharing the video ----------

function forgetVideo() {
  finished = null;
  if (job) { job.cancel(); job = null; }
  showMaking(false);
}
function showMaking(busy) {
  $('making').hidden = $('cancelMake').hidden = !busy;
  $('make').hidden = busy || !!finished;
  $('shareVideo').hidden = busy || !finished;
}

$('make').addEventListener('click', async () => {
  if (!canExport()) return notice('Making the video needs iOS 16.4 or later. You can still share the original.');
  if (!set.exercise) return notice('Pick the exercise first, so its name is right in the video.');
  notice('');
  video.pause();
  $('makingBar').value = 0;
  $('makingText').textContent = 'Making your video. Keep this page open.';
  let lock = null;
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* not essential */ }
  const mine = job = makeVideo(source.blob, structuredClone({ ...set, thumb: null }), done => { if (mine === job) $('makingBar').value = done; });
  showMaking(true);
  try {
    const file = await mine.done;
    if (mine !== job) return;
    finished = file;
    if (file) notice('Your video is ready.');
  } catch (error) {
    console.error(error);
    if (mine === job) notice(`The video couldn’t be made. ${error.message}`);
  } finally {
    lock?.release().catch(() => {});
    if (mine === job) { job = null; showMaking(false); }
  }
});
$('cancelMake').addEventListener('click', forgetVideo);

async function share(file) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      if (error.name !== 'AbortError') notice('Sharing didn’t work. Please try again.');
    }
    return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
$('shareVideo').addEventListener('click', () => share(finished));
$('shareOriginal').addEventListener('click', () => {
  const type = source.blob.type || 'video/mp4';
  share(new File([source.blob], fileName(set).replace('.mp4', type.includes('webm') ? '.webm' : '.mp4'), { type }));
});

// ---------- Opening and closing ----------

/** @returns false if the set doesn't exist. */
export async function open(id) {
  const mine = ++visit;
  const [found, data] = await Promise.all([store.get(id), store.video(id)]);
  if (mine !== visit) return true;
  if (!found || !data) return false;
  [set, source] = [found, data];
  url = URL.createObjectURL(source.blob);
  video.src = url;
  video.addEventListener('loadedmetadata', () => { if (mine === visit) video.currentTime = set.reps[0]?.hard ?? set.trim.start; }, { once: true });
  selected = -1;
  finished = null;
  $('track').dataset.onMark = '';
  $('setWeight').value = set.weight || '';
  choices($('setUnit'), { kg: 'kg', lb: 'lb' }, set.unit, unit => change({ unit }));
  notice(set.exercise ? (set.reps.length ? '' : 'No reps counted. Play the video and tap Add here after each one.')
    : 'I wasn’t sure which exercise this is. Pick it below and I’ll count again.');
  showMaking(false);
  show();
  cancelAnimationFrame(loop);
  follow();
  return true;
}

export function close() {
  visit++;
  if (!set) return;
  forgetVideo();
  video.pause();
  video.removeAttribute('src');
  video.load();
  URL.revokeObjectURL(url);
  cancelAnimationFrame(loop);
  set = source = null;
}
