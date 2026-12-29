// Right after a set: the numbers, what was good about it, and the rest before the next one.
import { $, make } from './dom.js';
import { exercise as find } from './library.js';
import { effort, records, tempoText } from './insights.js';
import { clock, formatNumber, save } from './settings.js';
import { numbers } from './setlog.js';
import { active } from './workouts.js';
import { figure } from './player.js';
import { dropReps } from './repbar.js';
import { startRest } from './rest.js';
import { fanfare } from './voice.js';
import * as store from './store.js';

let set = null, started = null;

/** What's worth knowing about a set, as [title, text, kind]. Used here and on the page with the video. */
export function facts(set, all) {
  const list = records(set, all).map(({ title, text }) => [title, text, 'best']);
  const judged = set.reps.filter(rep => rep.good !== undefined && !rep.manual), good = judged.filter(rep => rep.good).length;
  if (judged.length) {
    const cues = {};
    for (const { cue } of judged) if (cue) cues[cue] = (cues[cue] ?? 0) + 1;
    const [worst] = Object.entries(cues).sort((a, b) => b[1] - a[1]);
    list.push(good === judged.length ? ['Good form on every rep', 'Keep it like this as the weight goes up.', 'good'] : [`Good form on ${good} of ${judged.length} reps`, `Next time: ${worst[0][0].toLowerCase()}${worst[0].slice(1)}.`, 'fix']);
  }
  const hard = effort(set), pace = tempoText(set);
  if (hard) list.push([hard.title, hard.text, 'effort']);
  if (pace) list.push([`${pace.lower} down, ${pace.lift} up`, parseFloat(pace.lower) < 1 ? 'Try lowering it more slowly, so you control it all the way.' : 'Your average speed for one rep.', 'pace']);
  return list;
}
const ICONS = {
  best: '<path d="M5 4h14v4a7 7 0 0 1-14 0zM12 15v4M8 20h8M5 5H2v2a3 3 0 0 0 3 3M19 5h3v2a3 3 0 0 1-3 3"/>', good: '<path d="M4 13l5 5L20 6"/>', fix: '<path d="M12 4v10M12 19v.5"/>',
  effort: '<path d="M4 20V12M12 20V7M20 20V3"/>', pace: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9M9.5 2.5h5"/>',
};
export function showFacts(holder, list) {
  holder.hidden = !list.length;
  holder.replaceChildren(...list.map(([title, text, kind]) => {
    const row = make('div', { className: `fact ${kind}` }, make('dt', { textContent: title }), make('dd', { textContent: text }));
    row.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[kind]}</svg>`);
    return row;
  }));
}

/** @returns false if the set doesn't exist */
export async function open(id) {
  const all = await store.all();
  set = all.find(item => item.id === id);
  if (!set || !find(set.exercise)) return false;
  const item = find(set.exercise), page = $('done');
  page.querySelector('h1').textContent = item.name;
  const judged = set.reps.some(rep => rep.good !== undefined && !rep.manual);
  $('doneStats').replaceChildren(...numbers([set.seconds ? [clock(set.seconds), 'time'] : [set.reps.length, set.reps.length === 1 ? 'rep' : 'reps'], ...(set.weight ? [[formatNumber(set.weight), set.unit]] : []),
    ...(judged ? [[set.reps.filter(rep => rep.good !== false).length, 'good form']] : [])]));
  showFacts($('doneFacts'), facts(set, all));
  $('doneVideo').textContent = set.video === false ? 'Change' : 'See video';
  $('doneNext').textContent = active() ? 'Back to workout' : 'Next set';
  return true;
}

/** Starts the figure and the rest, once the page can be seen. Coming back to it later doesn't start the rest again. */
export function start() {
  const item = find(set.exercise), best = $('doneFacts').querySelector('.best');
  dropReps($('doneReps'), set.reps);
  $('doneMove').hidden = false;
  figure().flex($('doneMove'), item, works => { $('doneMove').classList.toggle('ready', works); $('doneMove').hidden = !works; });
  if (started === set.id) return;
  started = set.id;
  startRest();
  if (best) fanfare();
}

$('doneVideo').addEventListener('click', () => { location.hash = `set-${set.id}`; });
$('doneNext').addEventListener('click', () => { save({ exercise: set.exercise, weight: set.weight, unit: set.unit }); location.hash = active() ? 'go' : 'new'; });
