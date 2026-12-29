// The pieces that all pages about friends are made of: loading, people, workouts, and short messages.
import { $, arrow, make, swap } from './dom.js';
import { ask, me } from './account.js';
import { shape } from './shape.js';
import { bestsOf, exerciseName, inWords, liftText, statsOf } from './friends-data.js';
import { exercise as find } from './library.js';
import { count, formatNumber, settings } from './settings.js';
import { numbers } from './setlog.js';
import { dayName } from './log.js';

const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
export const ICONS = {
  kudos: icon('<path d="M7 10.5v9.5H3.8v-9.5zM7 11l4-7.5c1.6 0 2.5 1 2.5 2.6L13 9.5h5.4c1.3 0 2.2 1.2 1.9 2.4l-1.6 6.4c-.2 1-1.1 1.7-2.1 1.7H7"/>'),
  comment: icon('<path d="M4 5h16v11.5h-8.5L7 20.5v-4H4z"/>'),
  best: icon('<path d="M5 4h14v4a7 7 0 0 1-14 0zM12 15v4M8 20h8M5 5H2v2a3 3 0 0 0 3 3M19 5h3v2a3 3 0 0 1-3 3"/>'),
  camera: icon('<path d="M3.5 7h11v10h-11zM14.5 10.5l6-3v9l-6-3"/>'),
};
export const symbol = (name, label) => { const box = make('span', { className: `symbol is-${name}`, innerHTML: ICONS[name] }); if (label) { box.setAttribute('role', 'img'); box.setAttribute('aria-label', label); } return box; };

// ---------- Loading ----------

let visit = 0, hiding = 0;
/** Called whenever another page opens. Answers for the old one are then ignored. */
export const leave = () => { visit++; };

/** Fetches something for the page that's open. Shows that it's working, and a way to try again if it doesn't. */
export async function load(holder, work, draw) {
  const mine = visit, waiting = make('p', { className: 'waiting', textContent: 'Loading…' });
  holder.querySelector('.problem')?.remove();
  if (!holder.childElementCount) holder.append(waiting);
  try {
    const data = await work();
    if (mine === visit) { waiting.remove(); draw(data); dispatchEvent(new Event('scroll')); }
  } catch (error) {
    if (mine !== visit) return;
    waiting.remove();
    // Signed out in the meantime, from another phone.
    if (error.status === 401) { swap('#friends'); return say(error.message); }
    console.warn(error);
    const box = make('div', { className: 'problem' }, make('p', { textContent: error.message }));
    if (!(error.status >= 400 && error.status < 500)) box.append(make('button', { textContent: 'Try again', onclick: () => load(holder, work, draw) }));
    box.setAttribute('role', 'alert');
    holder.prepend(box);
  }
}
/** A short message at the bottom of the screen. */
export function say(text) {
  clearTimeout(hiding);
  $('toast').textContent = text;
  $('toast').hidden = false;
  hiding = setTimeout(() => { $('toast').hidden = true; }, 4500);
}
/** Runs something behind a button. The button waits, and a problem is said out loud. @returns true if it worked */
export async function press(button, work) {
  button.disabled = true;
  try { await work(); return true; } catch (error) { say(error.message); return false; } finally { button.disabled = false; }
}
export async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); say(done); } catch { say('Your phone didn’t allow copying. Press and hold the text instead.'); }
}

// ---------- People ----------

export const nameFor = person => person.id === me()?.id ? 'You' : person.name;
/** A row with somebody's name and a line below. What comes after stands on the right. */
export const personRow = (person, text, ...more) => make('div', { className: 'person' }, make('a', { href: `#person-${person.id}` }, make('b', { textContent: person.name }), ...(text ? [make('span', { textContent: text })] : [])), ...more);
export const section = (title, ...nodes) => make('section', { className: 'block' }, make('h2', { textContent: title }), ...nodes);
export const linkRow = (href, text) => make('a', { className: 'row', href }, make('span', { textContent: text }), arrow());

// ---------- A shared workout ----------

const time = at => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** Thumbs up. Changes at once, and goes back if the server didn't get it. */
function kudos(post) {
  const button = make('button', { className: 'kudos' }), mine = post.by.id === me()?.id;
  const show = () => {
    button.replaceChildren(symbol('kudos'), make('span', { textContent: post.kudos ? count(post.kudos, 'kudos', 'kudos') : mine ? 'No kudos yet' : 'Give kudos' }));
    button.setAttribute('aria-pressed', post.liked);
    button.setAttribute('aria-label', mine ? `${count(post.kudos, 'kudos', 'kudos')}, see who` : `Give kudos, ${post.kudos} so far`);
  };
  const flip = () => { post.liked = !post.liked; post.kudos += post.liked ? 1 : -1; show(); };
  show();
  button.addEventListener('click', async () => {
    if (mine) return void (location.hash = `post-${post.id}`);
    flip();
    if (!await press(button, () => ask(post.liked ? 'PUT' : 'DELETE', `/posts/${post.id}/kudos`))) flip();
    else dispatchEvent(new CustomEvent('kudos', { detail: post }));
  });
  return button;
}

const bestNames = { weight: 'Heaviest yet', time: 'Longest yet', reps: 'Most reps yet' };
/** Every exercise with all of its sets. New bests are red and say so, filmed ones have a camera. */
const setLines = groups => make('dl', { className: 'all-sets' }, ...groups.flatMap(({ exercise, sets }) => [
  make('dt', {}, find(exercise) ? make('a', { href: `#exercise-${exercise}`, textContent: exerciseName(exercise) }) : exerciseName(exercise)),
  make('dd', {}, ...sets.map(set => make('span', { className: set.best ? 'best' : '' }, liftText(set, settings.unit), ...(set.filmed ? [symbol('camera', set.seconds ? 'Timed by the camera' : 'Counted by the camera')] : []), ...(set.best ? [make('small', { textContent: bestNames[set.best] })] : []))))]));

/** A workout in the feed, or with all of its sets when `whole`. */
export function postCard(post, { whole = false } = {}) {
  const open = `#post-${post.id}`, bests = bestsOf(post.groups), title = make('h2', whole ? { textContent: post.title } : {});
  if (!whole) title.append(make('a', { href: open, textContent: post.title }));
  const talk = make('a', { className: 'talk', href: open }, symbol('comment'), make('span', { textContent: post.comments ? count(post.comments, 'comment') : 'Comment' }));
  if (!post.comments) talk.setAttribute('aria-label', 'Write a comment');
  const picture = shape(post.groups, { words: inWords(post.groups, settings.unit) });
  return make('article', { className: 'post' },
    make('header', {}, make('a', { href: `#person-${post.by.id}` }, make('b', { textContent: post.by.name })), make('span', { textContent: `${dayName(post.at)}, ${time(post.at)}` })),
    title, ...(post.note ? [make('p', { className: 'words', textContent: post.note })] : []),
    whole ? picture : make('a', { href: open, tabIndex: -1 }, picture),
    make('dl', { className: 'stats three' }, ...numbers(statsOf(post.groups, settings.unit, post.minutes))),
    ...(bests.length && !whole ? [make('p', { className: 'bests', textContent: bests.length === 1 ? `New best: ${exerciseName(bests[0].exercise).toLowerCase()}, ${liftText(bests[0], settings.unit).replaceAll(' ', '\u00a0')}` : `${bests.length} new bests` })] : []),
    ...(whole ? [setLines(post.groups)] : []),
    make('footer', { className: 'acts' }, kudos(post), talk));
}
