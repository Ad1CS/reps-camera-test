// One saved set: play it with the graphics on top, correct it, and turn it into a video to share.
import { $, make as element } from './dom.js';
import { exercise as find, withMovement } from './library.js';
import { MOVEMENTS, isTimed } from './movements.js';
import { parseTime } from './setlog.js';
import { recount } from './follow.js';
import { pickExercise } from './browse.js';
import { drawOverlay, title } from './overlay.js';
import { addRep, defaultTrim, moveTrim, removeRep } from './edit.js';
import { canExport, fileName, makeVideo } from './export.js';
import { clock, count, parseWeight } from './settings.js';
import { facts, showFacts } from './done.js';
import { pace } from './record.js';
import { choices, confirm } from './dialog.js';
import * as store from './store.js';

const video = $('playback'), canvas = $('overlay'), ctx = canvas.getContext('2d');
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>';

let set = null, source = null, url = null, selected = -1, job = null, finished = null, loop = 0, visit = 0;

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
  if (!source.blob) return;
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

async function showForm() {
  const mine = visit, all = await store.all();
  if (mine === visit && set) showFacts($('setFacts'), facts(set, all));
}

/** Until the exercise is confirmed, offers the likely ones: a curl could be any of twenty exercises. */
async function showAsk() {
  const mine = visit, item = find(set.exercise);
  $('ask').hidden = !!set.chosen;
  if (set.chosen) return;
  const used = (await store.all()).map(other => find(other.exercise)).filter(Boolean);
  if (mine !== visit || !set) return;
  const movements = item ? [item.movement] : set.maybe ?? [];
  const options = movements.flatMap(movement => [...used.filter(other => other.movement === movement), ...withMovement(movement).slice(0, item ? 8 : 2)]);
  const unique = [...new Map(options.map(option => [option.id, option])).values()].filter(option => option !== item).slice(0, 7);
  $('ask').querySelector('p').textContent = item ? 'I think this is right. If not, choose:' : unique.length ? 'Which exercise was this?' : 'I couldn’t tell which exercise this was.';
  const button = (text, act) => { const node = element('button', { textContent: text }); node.addEventListener('click', act); return node; };
  $('ask').querySelector('div').replaceChildren(...(item ? [button(`Yes, ${item.name.toLowerCase()}`, () => { change({ chosen: true }); showAsk(); })] : []),
    ...unique.map(option => button(option.name, () => setExercise(option.id))), button('Another exercise', choose));
}

function show() {
  $('set').querySelector('.nav > b').textContent = find(set.exercise)?.name ?? 'Set';
  $('setExercise').querySelector('b').textContent = find(set.exercise)?.name ?? 'Choose';
  $('repRow').hidden = isTimed(set.movement);
  $('timeRow').hidden = !isTimed(set.movement);
  $('addRep').textContent = source.blob ? 'Add here' : 'Add';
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
  if (!source.blob) return change({ reps: [...set.reps, { manual: true }] });
  const reps = addRep(set.reps, video.currentTime);
  if (reps === set.reps) return notice('There’s already a rep here. Move along the video first.');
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
async function choose() {
  const id = await pickExercise();
  if (id) setExercise(id);
}
$('setExercise').addEventListener('click', choose);

/** Sets the exercise and, if it moves differently, counts the reps again. */
function setExercise(id) {
  const item = find(id), before = find(set.exercise);
  if (isTimed(item.movement) !== isTimed(set.movement)) return notice(isTimed(set.movement) ? 'This set has a time. Pick an exercise that is held or done for time.' : 'This set has reps. Pick an exercise that is counted.');
  if (isTimed(item.movement) || !source.blob) {
    change({ exercise: id, movement: item.movement, chosen: true });
    return void showAsk();
  }
  selected = -1;
  const sameCount = before && before.movement === item.movement && before.sided === item.sided;
  // Sets from before the library existed don't have the measurements needed to count again.
  const canRecount = Array.isArray(source.frames?.[0]);
  if (sameCount || !canRecount) {
    change({ exercise: id, movement: item.movement, chosen: true });
    return void showAsk();
  }
  const reps = recount(source.frames, item.movement, item).reps.map(rep => ({ start: rep.start / 1000, hard: rep.hard / 1000, end: Math.min(rep.end / 1000, set.duration), good: rep.good, cue: rep.cue, ...pace(rep) }));
  // If nothing fits this exercise, the reps already there are the better guess.
  if (!reps.length && set.reps.length) {
    notice('No reps found for this exercise, so your count was kept.');
    change({ exercise: id, movement: item.movement, chosen: true, reps: set.reps.map(({ start, hard, end }) => ({ start, hard, end, manual: true })) });
  } else {
    notice(`Counted again: ${count(reps.length, 'rep')}.`);
    change({ exercise: id, movement: item.movement, chosen: true, reps, trim: defaultTrim(reps, set.duration) });
  }
  showAsk();
}
$('setWeight').addEventListener('change', () => {
  const weight = parseWeight($('setWeight').value);
  if (weight === null) {
    $('setWeight').value = set.weight || '';
    return notice('Enter a weight from 0 to 999.');
  }
  notice('');
  change({ weight });
});
$('setTime').addEventListener('change', () => {
  const seconds = parseTime($('setTime').value);
  if (seconds === null) {
    $('setTime').value = clock(set.seconds ?? 0);
    return notice('Enter a time like 1:30.');
  }
  $('setTime').value = clock(seconds);
  notice('');
  change({ seconds });
});
$('deleteSet').addEventListener('click', async () => {
  if (!await confirm('Delete this set?', 'The set and its video are removed for good.', 'Delete')) return;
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
  $('makingText').textContent = 'Making your video. Keep Reps open.';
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
  if (!found || (!data && found.video !== false)) return false;
  [set, source] = [found, data ?? { blob: null }];
  const filmed = !!source.blob;
  $('player').hidden = $('timeline').hidden = $('videoStack').hidden = !filmed;
  $('set').querySelector('.split').classList.toggle('single', !filmed);
  $('setTime').value = clock(set.seconds ?? 0);
  url = filmed ? URL.createObjectURL(source.blob) : null;
  if (filmed) video.src = url;
  video.addEventListener('loadedmetadata', () => { if (mine === visit) video.currentTime = set.reps[0]?.hard ?? (set.hold ? (set.hold.start + set.hold.end) / 2 : set.trim.start); }, { once: true });
  selected = -1;
  finished = null;
  $('track').dataset.onMark = '';
  $('setWeight').value = set.weight || '';
  choices($('setUnit'), [['kg', 'kg'], ['lb', 'lb']], set.unit, unit => change({ unit }));
  const faint = MOVEMENTS[set.movement]?.faint;
  notice(!set.reps.length && set.chosen && !isTimed(set.movement) ? 'No reps counted. Play the video and tap Add here after each one.' : faint ? 'This is a small movement, so check the count.' : '');
  showMaking(false);
  show();
  showAsk();
  cancelAnimationFrame(loop);
  if (filmed) follow();
  return true;
}

export function close() {
  visit++;
  if (!set) return;
  forgetVideo();
  video.pause();
  video.removeAttribute('src');
  video.load();
  if (url) URL.revokeObjectURL(url);
  cancelAnimationFrame(loop);
  set = source = null;
}
