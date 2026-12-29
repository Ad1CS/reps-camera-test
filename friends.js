// The Friends tab: the feed with everybody's workouts, and the leaderboards.
import { $, make } from './dom.js';
import { ask, keep, kept, me } from './account.js';
import { thumb } from './art.js';
import { exerciseName, liftText, place, places } from './friends-data.js';
import { exercise as find } from './library.js';
import { count, convert, formatNumber, settings } from './settings.js';
import { weekStart } from './edit.js';
import { avatar, load, nameFor, personRow, postCard, section, symbol } from './social.js';

let feed = null, watcher = null;

/** The blue dot on the tab and the bell. */
export function showNews(n) {
  const tab = $('tabs').querySelector('[data-tab=friends]');
  for (const node of [tab, $('toNews')]) node.classList.toggle('dot', n > 0);
  $('toNews').setAttribute('aria-label', n ? `News, ${n} new` : 'News');
  if (n) tab.setAttribute('aria-label', `Friends, ${n} new`); else tab.removeAttribute('aria-label');
}
/** Looks for news when the app opens, without anyone waiting for it. */
export async function peek() {
  if (!me()) return showNews(0);
  try { const page = await ask('GET', '/feed'); keep('feed', page); showNews(page.news); } catch { /* next time */ }
}

/** `part` is 'feed' or 'boards' */
export function openFriends(part) {
  const page = $('friends'), signedIn = !!me();
  $('toPeople').hidden = $('toNews').hidden = !signedIn;
  page.querySelector('.segments').hidden = !signedIn;
  for (const link of page.querySelectorAll('.segments a')) if (link.getAttribute('href') === (part === 'boards' ? '#boards' : '#friends')) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  page.querySelector('h1').textContent = signedIn && part === 'boards' ? 'Leaderboards' : 'Friends';
  const body = $('friendsBody');
  watcher?.disconnect();
  if (!signedIn) return showSignedOut(body);
  if (part === 'boards') { body.replaceChildren(); return void load(body, () => Promise.all([ask('GET', `/week?start=${weekStart(Date.now())}`), ask('GET', '/boards')]), drawBoards); }
  // What was there last time shows at once. The new one replaces it when it comes.
  feed = kept('feed');
  if (feed) drawFeed(body); else body.replaceChildren();
  load(body, () => ask('GET', '/feed'), page => {
    const same = JSON.stringify([page.posts, page.next]) === JSON.stringify([feed?.posts, feed?.next]);
    feed = page;
    keep('feed', page);
    showNews(page.news);
    if (!same || !body.childElementCount) drawFeed(body);
  });
}

function showSignedOut(body) {
  body.replaceChildren(make('div', { className: 'hello' },
    make('p', { textContent: 'See what your friends train, give kudos, and find out who lifts the most.' }),
    make('ul', {}, ...['You choose which workouts to share.', 'Videos always stay on your phone.', 'No email, no password, no strangers.'].map(textContent => make('li', { textContent }))),
    make('a', { className: 'button', href: '#join', textContent: 'Join with an invite' }), make('a', { className: 'button plain', href: '#signin', textContent: 'I have an account' })));
}

function drawFeed(body) {
  if (!feed.posts.length) {
    return body.replaceChildren(make('div', { className: 'hello' }, make('p', { textContent: 'Nothing here yet. Invite the people you train with, or finish a workout and share it.' }), make('a', { className: 'button', href: '#invite', textContent: 'Invite friends' }), make('a', { className: 'button plain', href: '#workouts', textContent: 'Choose a workout' })));
  }
  const list = make('div', { className: 'feed' }, ...feed.posts.map(post => postCard(post)));
  body.replaceChildren(list);
  if (feed.next) more(body, list, feed.next, '');
}
/** Older workouts come by themselves when you get near the end. */
export function more(body, list, next, extra) {
  const button = make('button', { className: 'button plain', textContent: 'Show older ones' }), end = make('div', { className: 'stack' }, button);
  body.append(end);
  const go = () => {
    watcher?.disconnect();
    end.remove();
    const holder = make('div');
    body.append(holder);
    load(holder, () => ask('GET', `/feed?before=${next}${extra}`), page => { holder.remove(); list.append(...page.posts.map(post => postCard(post))); if (page.next) more(body, list, page.next, extra); });
  };
  button.addEventListener('click', go);
  watcher?.disconnect();
  watcher = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) go(); }, { rootMargin: '600px' });
  watcher.observe(end);
}

// ---------- Leaderboards ----------

function drawBoards([week, { boards }]) {
  const order = places(week.rows.map(row => ({ score: row.workouts * 1000 + row.sets }))), lifted = kilos => kilos ? `, ${formatNumber(Math.round(convert(kilos, 'kg', settings.unit)))} ${settings.unit}` : '';
  $('friendsBody').replaceChildren(
    section('This week', make('ol', { className: 'ranks' }, ...week.rows.slice(0, 50).map((row, i) => rank(row.workouts ? order[i] : '–', row, row.workouts ? `${count(row.sets, 'set')}${lifted(row.kilos)}` : 'Not yet', count(row.workouts, 'workout'))))),
    section('Lifts', ...(boards.length ? [make('div', { className: 'items' }, ...boards.map(({ exercise, people, place: mine, top }) => make('a', { className: 'item', href: `#board-${exercise}` }, thumb(find(exercise)), make('span', {},
      make('b', { textContent: exerciseName(exercise) }), make('span', { textContent: `${top.id === me()?.id ? 'You lead' : `${top.name} leads`} with ${liftText(top, settings.unit)}` })), ...(mine && people > 1 ? [make('i', { className: 'place', textContent: place(mine) })] : []))))]
      : [make('p', { className: 'note', textContent: 'Every exercise that you or your friends share gets a leaderboard here.' })])));
}
/** One row of a leaderboard. */
export function rank(position, person, text, value, filmed = false) {
  const row = make('li', { className: person.id === me()?.id ? 'mine' : '' }, make('span', { className: 'position', textContent: position }), personRow({ ...person, name: nameFor(person) }, text), make('b', {}, value, ...(filmed ? [symbol('camera', 'Counted by the camera')] : [])));
  row.querySelector('.avatar').replaceWith(avatar(person));
  return row;
}
