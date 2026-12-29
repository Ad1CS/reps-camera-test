// The pages behind the Friends tab: one workout, one person, your friends, an invite, the news and one leaderboard.
import { $, make } from './dom.js';
import { ask, keep, kept, me } from './account.js';
import { choices, confirm } from './dialog.js';
import { ago, exerciseName, liftText, places, shortDay, weeksInARow } from './friends-data.js';
import { thumb } from './art.js';
import { exercise as find } from './library.js';
import { count, formatNumber, settings } from './settings.js';
import { numbers } from './setlog.js';
import { avatar, copy, linkRow, load, personRow, postCard, press, say, section, symbol } from './social.js';
import { more, rank, showNews } from './friends.js';
import { editPost, forgetPost } from './share.js';

const button = (textContent, onclick, className = 'small') => make('button', { textContent, onclick, className });
const page = (title, { action = null, heading = title } = {}) => {
  $('social').querySelector('.nav > b').textContent = title;
  $('social').querySelector('h1').textContent = heading;
  $('social').querySelector('h1').hidden = !heading;
  $('socialAction').replaceChildren(...(action ? [action] : []));
  $('commentForm').hidden = true;
  $('socialBody').replaceChildren();
  return $('socialBody');
};
const lower = day => day.replace(/^(Today|Yesterday)$/, word => word.toLowerCase());
const names = list => list.length < 3 ? list.join(' and ') : `${list.slice(0, 2).join(', ')} and ${list.length === 3 ? list[2] : `${list.length - 2} others`}`;

// ---------- One workout ----------

let current = null;
export function openPost(id) {
  const body = page('Workout', { heading: '' });
  current = null;
  load(body, () => ask('GET', `/posts/${id}`), data => { current = data; drawPost(body); });
}
function drawPost(body) {
  const { post, kudos, comments } = current, mine = post.by.id === me()?.id, list = make('ul', { className: 'comments' }, ...comments.map(comment));
  $('socialAction').replaceChildren(...(mine ? [button('Edit', async () => { if (await editPost(post)) openPost(post.id); }, 'text')] : []));
  body.replaceChildren(postCard(post, { whole: true }), make('section', { className: 'block' }, make('h2', { textContent: 'Comments' }), ...(kudos.length ? [make('p', { className: 'note', textContent: `Kudos from ${names(kudos.map(person => person.id === me()?.id ? 'you' : person.name))}` })] : []), list),
    ...(mine ? [make('div', { className: 'stack' }, button('Delete post', async event => {
      if (!await confirm('Delete this post?', 'Your friends won’t see it anymore. The workout stays in your log.', 'Delete')) return;
      if (await press(event.target, async () => { await ask('DELETE', `/posts/${post.id}`); await forgetPost(post.id); })) { say('Post deleted'); location.hash = 'friends'; }
    }, 'button plain danger'))] : []));
  $('commentForm').hidden = false;
}
function comment(item) {
  const may = item.by.id === me()?.id || current.post.by.id === me()?.id;
  const node = make('li', {}, make('a', { href: `#person-${item.by.id}` }, avatar(item.by)), make('div', {}, make('p', {}, make('b', { textContent: item.by.name }), make('span', { textContent: ago(item.at) }), ...(may ? [button('Delete', async event => {
    if (!await confirm('Delete this comment?', '', 'Delete')) return;
    if (await press(event.target, () => ask('DELETE', `/comments/${item.id}`))) node.remove();
  }, 'quiet')] : [])), make('p', { textContent: item.text })));
  return node;
}
// Kudos given on this page show in the line with the names.
addEventListener('kudos', ({ detail }) => { if (current && detail === current.post && !$('social').hidden) { const mine = me(); current.kudos = current.kudos.filter(person => person.id !== mine.id); if (detail.liked) current.kudos.push(mine); drawPost($('socialBody')); } });
$('commentForm').addEventListener('submit', async event => {
  event.preventDefault();
  const field = $('commentText'), text = field.value.trim(), post = current?.post;
  if (!text || !post) return;
  if (!await press($('commentSend'), async () => {
    const { comment: added } = await ask('POST', `/posts/${post.id}/comments`, { text });
    if (current?.post !== post) return;
    current.comments.push(added);
    post.comments++;
    drawPost($('socialBody'));
  })) return;
  field.value = '';
  field.style.height = '';
  $('socialBody').querySelector('.comments').lastElementChild?.scrollIntoView({ block: 'center' });
});
$('commentText').addEventListener('input', ({ target }) => { target.style.height = ''; target.style.height = `${Math.min(140, target.scrollHeight)}px`; });

// ---------- One person ----------

export function openPerson(id) {
  const body = page('', { heading: '' });
  load(body, () => ask('GET', `/people/${id}`), data => drawPerson(body, data));
}
function drawPerson(body, { person, relation, totals, days, best, friends }) {
  const mine = relation === 'me', open = mine || relation === 'friend', again = () => openPerson(person.id);
  $('social').querySelector('.nav > b').textContent = person.name;
  $('socialAction').replaceChildren(...(mine ? [make('a', { className: 'text', href: '#account', textContent: 'Account' })] : []));
  const act = (text, method, path, className) => button(text, async event => { if (await press(event.target, () => ask(method, path))) again(); }, className), friend = `/people/${person.id}/friend`;
  const row = weeksInARow(days ?? []), list = make('div', { className: 'feed' });
  body.replaceChildren(make('div', { className: 'profile' }, avatar(person), make('h1', { textContent: person.name }), make('p', { textContent: open ? `On Reps since ${new Date(person.joined).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}` : 'A friend of a friend' })),
    ...(open ? [make('dl', { className: 'stats three' }, ...numbers([[formatNumber(totals.workouts), totals.workouts === 1 ? 'workout' : 'workouts'], [row, row === 1 ? 'week in a row' : 'weeks in a row'], [friends, friends === 1 ? 'friend' : 'friends']]))] : []),
    ...(relation === 'mutual' ? [make('div', { className: 'stack' }, act('Add friend', 'POST', friend, 'button'))] : []),
    ...(relation === 'asks' ? [make('div', { className: 'stack' }, act('Accept as friend', 'POST', friend, 'button'), act('Decline', 'DELETE', friend, 'button plain'))] : []),
    ...(relation === 'asked' ? [make('div', { className: 'stack' }, make('p', { className: 'note', textContent: `${person.name} hasn’t answered yet.` }), act('Take back the request', 'DELETE', friend, 'button plain'))] : []),
    ...(best?.length ? [section('Best lifts', make('div', { className: 'items' }, ...best.map(lift => make('a', { className: 'item', href: `#board-${lift.exercise}` }, thumb(find(lift.exercise)), make('span', {}, make('b', { textContent: exerciseName(lift.exercise) }), make('span', { textContent: `${liftText(lift, settings.unit)}, ${lower(shortDay(lift.at))}` })), ...(lift.filmed ? [symbol('camera', 'Counted by the camera')] : [])))))] : []),
    ...(totals?.workouts ? [make('section', { className: 'block' }, make('h2', { textContent: 'Workouts' })), list] : open ? [make('p', { className: 'nothing', textContent: mine ? 'Workouts you share show up here.' : 'No workouts shared yet.' })] : []));
  if (totals?.workouts) {
    const holder = make('div');
    body.append(holder);
    load(holder, () => ask('GET', `/feed?person=${person.id}`), found => { list.append(...found.posts.map(post => postCard(post))); if (found.next) more(holder, list, found.next, `&person=${person.id}`); });
  }
  if (!mine) {
    body.append(make('div', { className: 'stack end' }, ...(relation === 'friend' ? [button('Remove friend', async event => {
      if (await confirm(`Remove ${person.name}?`, 'You won’t see each other’s workouts anymore. They aren’t told.', 'Remove') && await press(event.target, () => ask('DELETE', friend))) { say(`${person.name} removed`); location.hash = 'people'; }
    }, 'button plain')] : []), button('Block', async event => {
      if (await confirm(`Block ${person.name}?`, 'You disappear for each other: no workouts, no comments, no requests. They aren’t told.', 'Block') && await press(event.target, () => ask('POST', `/people/${person.id}/block`))) { say(`${person.name} blocked`); location.hash = 'people'; }
    }, 'button plain danger')));
  }
}

// ---------- Your friends ----------

export function openPeople() {
  const body = page('Your friends');
  load(body, () => ask('GET', '/friends'), data => drawPeople(body, data));
}
const quick = (text, method, path, className) => button(text, async event => { if (await press(event.target, () => ask(method, path))) openPeople(); }, className);
function drawPeople(body, { friends, asks, asked, blocked, known }) {
  body.replaceChildren(make('div', { className: 'stack' }, make('a', { className: 'button', href: '#invite', textContent: 'Invite friends' })),
    ...(asks.length ? [section('Want to be your friend', ...asks.map(person => personRow(person, '', quick('Decline', 'DELETE', `/people/${person.id}/friend`, 'small grey'), quick('Accept', 'POST', `/people/${person.id}/friend`))))] : []),
    section(friends.length ? count(friends.length, 'friend') : 'No friends yet', ...(friends.length ? friends.map(person => personRow(person, person.last ? `Last workout: ${lower(shortDay(person.last))}` : 'No workouts shared yet')) : [make('p', { className: 'note', textContent: 'Send an invite to someone you train with. They join with their name, nothing else.' })])),
    ...(known.length ? [section('Friends of friends', ...known.map(person => personRow(person, `${count(person.common, 'friend')} in common`, quick('Add', 'POST', `/people/${person.id}/friend`))))] : []),
    ...(asked.length ? [section('Waiting for an answer', ...asked.map(person => personRow(person, '', quick('Take back', 'DELETE', `/people/${person.id}/friend`, 'small grey'))))] : []),
    ...(blocked.length ? [section('Blocked', ...blocked.map(person => make('div', { className: 'person' }, make('span', {}, avatar(person), make('b', { textContent: person.name })), quick('Unblock', 'DELETE', `/people/${person.id}/block`, 'small grey'))))] : []),
    make('div', { className: 'stack end' }, make('a', { className: 'button plain', href: `#person-${me().id}`, textContent: 'Your profile' })));
}

// ---------- An invite ----------

const DAY = 86_400_000;
export function openInvite() {
  const body = page('Invite friends'), old = kept('invite');
  // Made before it's needed: Safari only opens the share menu right after a tap, not after waiting for an answer.
  if (old && old.until > Date.now() + 2 * DAY) return drawInvite(body, old);
  makeInvite(body);
}
const makeInvite = body => load(body, () => ask('POST', '/invites', {}), ({ code, days, uses }) => { const invite = { code, uses, until: Date.now() + days * DAY }; keep('invite', invite); drawInvite(body, invite); });
function drawInvite(body, { code, uses, until }) {
  const link = `${location.origin}${location.pathname}#join-${code}`, text = 'Train with me on Reps. Open this link to join:';
  body.replaceChildren(make('p', { className: 'under', textContent: 'Everyone who opens this link becomes your friend and sees the workouts you share. Only send it to people you know.' }),
    make('p', { className: 'code', textContent: code }),
    make('div', { className: 'stack' }, button('Send invite', async () => {
      if (!navigator.share) return copy(`${text} ${link}`, 'Invite copied. Paste it into a message.');
      try { await navigator.share({ text, url: link }); } catch (error) { if (error.name !== 'AbortError') copy(`${text} ${link}`, 'Invite copied. Paste it into a message.'); }
    }, 'button'), button('Copy link', () => copy(link, 'Link copied'), 'button plain')),
    make('p', { className: 'foot', textContent: `Works for up to ${uses} people until ${new Date(until).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}.` }),
    make('div', { className: 'group list-links' }, make('button', { className: 'row', textContent: 'Make a new one', onclick: () => { body.replaceChildren(); makeInvite(body); } }), make('button', { className: 'row danger', textContent: 'Turn off all my invites', onclick: async event => {
      if (await press(event.target, () => ask('DELETE', '/invites'))) { keep('invite', null); say('Your invites don’t work anymore'); location.hash = 'people'; }
    } })));
}

// ---------- What happened ----------

export function openNews() {
  const body = page('News');
  load(body, () => ask('GET', '/news'), ({ asks, news, seen }) => {
    const answer = (person, text, method, className) => button(text, async event => { if (await press(event.target, () => ask(method, `/people/${person.id}/friend`))) openNews(); }, className);
    const texts = { kudos: item => `gave you kudos for ${item.title}`, comment: item => `commented on ${item.title}: ${item.text}`, friend: () => 'is your friend now' };
    body.replaceChildren(...asks.map(person => personRow(person, 'wants to be your friend', answer(person, 'Decline', 'DELETE', 'small grey'), answer(person, 'Accept', 'POST'))),
      ...news.map(item => make('a', { className: `person news${item.at > seen ? ' fresh' : ''}`, href: item.post ? `#post-${item.post}` : `#person-${item.id}` }, avatar(item), make('span', {}, make('b', { textContent: item.name }), ` ${texts[item.kind](item)}`), make('small', { textContent: ago(item.at) }))),
      ...(asks.length || news.length ? [] : [make('p', { className: 'nothing', textContent: 'Kudos, comments and requests show up here.' })]));
    showNews(asks.length);
    ask('POST', '/news/seen', {}).catch(() => {});
  });
}

// ---------- One leaderboard ----------

export function openBoard(id) {
  const body = page(exerciseName(id)), pick = make('div', { className: 'segments wide' }), list = make('div');
  pick.setAttribute('role', 'group');
  pick.setAttribute('aria-label', 'Which sets count');
  const show = which => { list.replaceChildren(); load(list, () => ask('GET', `/boards/${id}${which === 'filmed' ? '?filmed=1' : ''}`), ({ rows }) => { const order = places(rows); list.replaceChildren(rows.length ? make('ol', { className: 'ranks' }, ...rows.map((row, i) => { const node = rank(order[i], row, shortDay(row.at), liftText(row, settings.unit), row.filmed); node.querySelector('.person > a').href = `#post-${row.post}`; return node; })) : make('p', { className: 'nothing', textContent: which === 'filmed' ? 'Nobody has filmed this yet. Be the first.' : 'Nobody has shared this yet. Be the first.' })); }); };
  body.append(pick, list, make('p', { className: 'foot', textContent: 'For filmed sets, the camera counted the reps. The weight is always typed in by hand.' }), ...(find(id) ? [make('div', { className: 'group' }, linkRow(`#exercise-${id}`, 'How to do it'))] : []));
  choices(pick, [['all', 'All sets'], ['filmed', 'Filmed']], 'all', show);
  show('all');
}
export { page };
