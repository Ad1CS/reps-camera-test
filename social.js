// The pieces that all pages about friends are made of: loading, people, workouts, and short messages.
import { $, arrow, make, swap } from './dom.js';
import { ask, me } from './account.js';
import { thumb } from './art.js';
import { bodyPicture } from './body-picture.js';
import { bestsOf, exerciseName, initials, liftText, musclesOf, setsText } from './friends-data.js';
import { MUSCLES, exercise as find } from './library.js';
import { clock, convert, count, formatNumber, settings } from './settings.js';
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

export const avatar = ({ name }) => { const box = make('span', { className: 'avatar', textContent: initials(name) }); box.setAttribute('aria-hidden', 'true'); return box; };
export const nameFor = person => person.id === me()?.id ? 'You' : person.name;
/** A row with somebody's picture, name and a line below. What comes after stands on the right. */
export const personRow = (person, text, ...more) => make('div', { className: 'person' }, make('a', { href: `#person-${person.id}` }, avatar(person), make('span', {}, make('b', { textContent: person.name }), ...(text ? [make('span', { textContent: text })] : []))), ...more);
export const section = (title, ...nodes) => make('section', { className: 'block' }, make('h2', { textContent: title }), ...nodes);
export const linkRow = (href, text) => make('a', { className: 'row', href }, make('span', { textContent: text }), arrow());

// ---------- A shared workout ----------

const time = at => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** Thumbs up. Changes at once, and goes back if the server didn't get it. */
function kudos(post) {
  const button = make('button', { className: 'kudos' }), mine = post.by.id === me()?.id;
  const show = () => {
    button.replaceChildren(symbol('kudos'), make('span', { textContent: post.kudos ? formatNumber(post.kudos) : 'Kudos' }));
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

function scene(post) {
  const [main, others] = musclesOf(post.groups), image = make('img', { alt: main.length ? `Trained: ${main.map(muscle => MUSCLES[muscle].toLowerCase()).join(', ')}` : '', width: 520, height: 420 });
  bodyPicture(main, others).then(url => { if (url) image.src = url; else image.closest('.scene')?.remove(); });
  image.addEventListener('load', () => image.classList.add('ready'));
  return image;
}

const bestNames = { weight: 'Heaviest yet', time: 'Longest yet', reps: 'Most reps yet' };
function setLines({ exercise, sets }) {
  const timed = sets.some(set => set.seconds);
  return make('section', { className: 'lift' }, make('a', { href: find(exercise) ? `#exercise-${exercise}` : '#exercises' }, thumb(find(exercise)), make('b', { textContent: exerciseName(exercise) })),
    make('ol', {}, ...sets.map((set, i) => make('li', {}, make('span', { textContent: i + 1 }), make('b', { textContent: liftText(set, settings.unit) }), ...(set.best ? [make('em', { textContent: bestNames[set.best] })] : []), ...(set.filmed ? [symbol('camera', timed ? 'Timed by the camera' : 'Counted by the camera')] : [])))));
}

/** A workout in the feed, or with all of its sets when `whole`. */
export function postCard(post, { whole = false } = {}) {
  const open = `#post-${post.id}`, bests = bestsOf(post.groups), shown = post.groups.slice(0, post.groups.length > 4 ? 3 : 4), volume = Math.round(convert(post.kilos, 'kg', settings.unit));
  const stats = [[post.sets, post.sets === 1 ? 'set' : 'sets'], volume ? [formatNumber(volume), `${settings.unit} lifted`] : post.reps ? [post.reps, post.reps === 1 ? 'rep' : 'reps'] : [clock(post.groups.flatMap(({ sets }) => sets).reduce((sum, set) => sum + set.seconds, 0)), 'time'], ...(post.minutes ? [[post.minutes, post.minutes === 1 ? 'minute' : 'minutes']] : [])];
  const title = make(whole ? 'h1' : 'h2', whole ? { textContent: post.title } : {});
  if (!whole) title.append(make('a', { href: open, textContent: post.title }));
  const talk = make('a', { className: 'talk', href: open }, symbol('comment'), make('span', { textContent: post.comments ? formatNumber(post.comments) : 'Comment' }));
  talk.setAttribute('aria-label', post.comments ? count(post.comments, 'comment') : 'Write a comment');
  return make('article', { className: 'post' },
    make('header', {}, personRow(post.by, `${dayName(post.at)}, ${time(post.at)}`)),
    title, ...(post.note ? [make('p', { className: 'words', textContent: post.note })] : []),
    make(whole ? 'div' : 'a', { className: 'scene', ...(whole ? {} : { href: open, tabIndex: -1 }) }, scene(post)),
    make('dl', { className: 'stats three' }, ...numbers(stats)),
    ...(bests.length ? [make('p', { className: 'bests' }, symbol('best'), make('span', { textContent: bests.length === 1 ? `Personal best: ${exerciseName(bests[0].exercise).toLowerCase()}, ${liftText(bests[0], settings.unit).replaceAll(' ', '\u00a0')}` : `${bests.length} personal bests` }))] : []),
    ...(whole ? post.groups.map(setLines) : [make('dl', { className: 'lines' }, ...shown.map(({ exercise, sets }) => make('div', {}, make('dt', { textContent: exerciseName(exercise) }), make('dd', { textContent: setsText(sets, settings.unit) }))),
      ...(post.groups.length > shown.length ? [make('div', {}, make('dt', { className: 'rest-of', textContent: `and ${post.groups.length - shown.length} more` }))] : []))]),
    make('footer', {}, kudos(post), talk));
}
