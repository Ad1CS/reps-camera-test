// Sharing a finished workout, or a day's sets, with friends. Nothing leaves the phone before "Share" is tapped here.
import { $, make } from './dom.js';
import { ask, markShared, me, sharedKeys, sharedSets } from './account.js';
import { collect, postId } from './friends-data.js';
import { count } from './settings.js';
import { OPEN } from './server.js';
import { say } from './social.js';
import { past } from './workouts.js';
import * as store from './store.js';

let answer = null, draft = null;
const size = groups => groups.reduce((sum, { sets }) => sum + sets.length, 0);

/** Opens the sheet for something to share. Resolves to true once the server has it. */
function compose(id, data, changing) {
  draft = { id, data };
  $('shareSheet').querySelector('h2').textContent = changing ? 'Edit post' : 'Share with friends';
  $('shareText').textContent = `${count(size(data.groups), 'set')} of ${count(data.groups.length, 'exercise')}. Your friends see the weights and reps. Videos stay on your phone.`;
  $('shareTitle').value = data.title;
  $('shareNote').value = data.note ?? '';
  $('shareError').textContent = '';
  $('shareSend').textContent = changing ? 'Save' : 'Share';
  $('shareSheet').showModal();
  return new Promise(resolve => { answer = resolve; });
}
$('shareSend').addEventListener('click', async () => {
  const { id, data } = draft;
  $('shareSend').disabled = true;
  $('shareError').textContent = '';
  try {
    await ask('PUT', `/posts/${id}`, { at: data.at, title: $('shareTitle').value, note: $('shareNote').value, minutes: data.minutes, groups: data.groups });
    const done = answer;
    answer = null;
    $('shareSheet').close();
    done?.(true);
  } catch (error) {
    $('shareError').textContent = error.message;
  } finally {
    $('shareSend').disabled = false;
  }
});
$('shareSheet').addEventListener('close', () => { answer?.(false); answer = null; });

/** Changes the words of a post that's already there. */
export const editPost = post => compose(post.id, post, true);

/** After a post is deleted, its workout can be shared again. */
export async function forgetPost(id) {
  for (const key of sharedKeys()) if (await postId(me().id, key) === id) markShared(key, 0);
}

/** Shares a workout of this phone. `key` is explained at collect(). @returns the id of the post, or null */
export async function shareWorkout(key) {
  if (!me()) { location.hash = 'friends'; return null; }
  const data = collect(key, await store.all(), past());
  if (!data) return null;
  const id = await postId(me().id, key);
  let changing = false;
  // It may be there already, with fewer sets or from before signing in again. Then the title and the note stay.
  try {
    const { post } = await ask('GET', `/posts/${id}`);
    Object.assign(data, { title: post.title, note: post.note });
    changing = true;
  } catch (error) {
    if (error.status !== 404) { say(error.message); return null; }
  }
  if (!await compose(id, data, changing)) return null;
  markShared(key, size(data.groups));
  return id;
}

/** Sets up a button for sharing a workout. It leads to the post once everything in it is shared. */
export async function shareButton(button, key) {
  const data = collect(key, await store.all(), past()), sets = data ? size(data.groups) : 0, shared = me() ? sharedSets(key) : 0;
  button.hidden = !sets || !OPEN;
  button.textContent = !shared ? 'Share with friends' : shared === sets ? 'See post' : 'Update post';
  button.onclick = async () => {
    button.disabled = true;
    try {
      const id = shared && shared === sets ? await postId(me().id, key) : await shareWorkout(key);
      if (id) location.hash = `post-${id}`;
    } finally { button.disabled = false; }
  };
}
export const sharePill = key => { const button = make('button', { className: 'pill' }); shareButton(button, key); return button; };
