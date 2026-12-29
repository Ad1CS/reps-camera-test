// Getting in: joining with an invite, signing in with a code, and the account page.
import { make, swap } from './dom.js';
import { ask, forget, me, rename, signIn } from './account.js';
import { confirm } from './dialog.js';
import { inviteCode } from './friends-data.js';
import { copy, load, press, say } from './social.js';
import { page } from './people.js';
import { peek } from './friends.js';

const field = (label, props) => { const input = make('input', { type: 'text', autocomplete: 'off', ...props }); return [make('label', { className: 'field' }, make('span', { textContent: label }), input), input]; };
/** A small form: Return on the keyboard does the same as the button. What went wrong stands under the field. */
function form(label, send, work, ...fields) {
  const button = make('button', { className: 'button', textContent: send }), wrong = make('p', { className: 'wrong' }), node = make('form', { className: 'stack', noValidate: true }, ...fields.map(([box]) => box), wrong, button);
  wrong.setAttribute('role', 'alert');
  node.addEventListener('submit', async event => {
    event.preventDefault();
    button.disabled = true;
    wrong.textContent = '';
    try { await work(); } catch (error) { wrong.textContent = error.message; } finally { button.disabled = false; }
  });
  return node;
}
const paragraph = textContent => make('p', { className: 'under', textContent });

/** On an iPhone, an app on the Home Screen and Safari don't share anything. An account made in Safari would be missing there. */
const inSafari = () => /iP(hone|ad|od)/.test(navigator.userAgent) && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;

export function openJoin(text = '') {
  const code = inviteCode(text), body = page(code ? 'Invite' : 'Join', { heading: code ? '' : 'Join with an invite' });
  if (!code) {
    const box = field('Invite code or link', { autocapitalize: 'characters', spellcheck: false, placeholder: 'ABCDE-FGHJK' }), [, input] = box;
    return body.replaceChildren(paragraph('Reps is only open to friends of people who already use it. Ask one of them for an invite.'), form('invite', 'Continue', async () => {
      const found = inviteCode(input.value);
      if (!found) throw new Error('An invite code has ten letters and numbers.');
      await ask('POST', '/invite', { code: found });
      location.hash = `join-${found}`;
    }, box));
  }
  load(body, () => ask('POST', '/invite', { code }), ({ from }) => {
    const heading = make('h1', { textContent: from ? `${from} invited you` : 'Welcome to Reps' });
    if (me()) {
      return body.replaceChildren(heading, paragraph(`You’ll see each other’s workouts from now on.`), make('div', { className: 'stack' }, make('button', { className: 'button', textContent: 'Become friends', onclick: async event => {
        let person;
        if (await press(event.target, async () => { ({ person } = await ask('POST', '/invites/accept', { code })); })) { say(`You and ${person.name} are friends now`); swap(`#person-${person.id}`); }
      } })));
    }
    const box = field('Your name', { autocomplete: 'name', autocapitalize: 'words', maxLength: 30 }), [, input] = box;
    body.replaceChildren(heading, paragraph('Reps films your sets, counts your reps and keeps your log. With friends you also see each other’s workouts.'),
      ...(inSafari() ? [make('div', { className: 'hint' }, make('b', { textContent: 'First add Reps to your Home Screen' }), make('p', { textContent: `Tap Share, then Add to Home Screen. Open Reps from there, tap Friends, then Join with an invite, and enter ${code}. The app and Safari don’t share accounts.` }), make('button', { textContent: 'Copy code', onclick: () => copy(code, 'Code copied') }))] : []),
      form('join', 'Join', async () => {
        const answer = await ask('POST', '/join', { code, name: input.value });
        signIn(answer);
        made = answer.code;
        swap('#code');
      }, box),
      make('ul', { className: 'fine' }, ...['Friends see your name and the workouts you share. Friends of friends only see your name.', 'Videos stay on your phone. There’s no email and no password.', 'You can delete your account and everything in it at any time.'].map(textContent => make('li', { textContent }))));
  });
}

let made = null;
/** Shows a new sign-in code once. The server doesn't keep it in a readable form. @returns false if there's none to show */
export function openCode() {
  if (!made || !me()) return false;
  const body = page('Sign-in code', { heading: 'Keep this code' }), code = made;
  body.replaceChildren(paragraph('It’s the only way back into your account on a new phone, or if Safari clears its data. Reps can’t show it to you again.'), make('p', { className: 'code long', textContent: code.replace(/^(.{11}-)/, '$1\n') }),
    make('div', { className: 'stack' }, make('button', { className: 'button plain', textContent: 'Copy code', onclick: () => copy(code, 'Code copied. Paste it into your notes.') }), make('button', { className: 'button', textContent: 'I’ve saved it', onclick: () => { made = null; peek(); swap('#friends'); } })));
  return true;
}

export function openSignIn() {
  const body = page('Sign in'), box = field('Sign-in code', { autocapitalize: 'characters', spellcheck: false, placeholder: 'ABCDE-FGHJK-MNPQR-STVWX' }), [, input] = box;
  body.replaceChildren(paragraph('Enter the code you got when you joined.'), form('signin', 'Sign in', async () => {
    signIn(await ask('POST', '/signin', { code: input.value }));
    peek();
    say(`Hello again, ${me().name}`);
    swap('#friends');
  }, box), make('p', { className: 'foot', textContent: 'Lost your code, but still signed in on another phone? Open your account there and make a new one.' }));
}

/** @returns false if nobody is signed in */
export function openAccount() {
  if (!me()) return false;
  const body = page('Account'), box = field('Name', { autocomplete: 'name', autocapitalize: 'words', maxLength: 30, value: me().name }), [, input] = box;
  const row = (textContent, onclick, className = '') => make('button', { className: `row ${className}`, textContent, onclick });
  body.replaceChildren(form('name', 'Save name', async () => { rename((await ask('PUT', '/me', { name: input.value })).me); say('Name saved'); }, box),
    make('div', { className: 'group list-links' }, row('New sign-in code', async event => {
      if (!await confirm('Make a new code?', 'The old code stops working, and your other phones are signed out.', 'New code')) return;
      if (await press(event.target, async () => { ({ code: made } = await ask('POST', '/code', {})); })) location.hash = 'code';
    }), row('Sign out', async event => {
      if (!await confirm('Sign out?', 'You need your sign-in code to come back. If you don’t have it, make a new one first.', 'Sign out')) return;
      if (await press(event.target, () => ask('POST', '/signout', {}))) { forget(); peek(); location.hash = 'friends'; }
    }), row('Delete account', async event => {
      if (!await confirm('Delete your account?', 'Your name, posts, kudos and comments are deleted from the server for good. The log on this phone stays.', 'Delete')) return;
      if (await press(event.target, () => ask('DELETE', '/me'))) { forget(); peek(); say('Account deleted'); location.hash = 'friends'; }
    }, 'danger')),
    make('p', { className: 'foot', textContent: 'On the server: your name, your friends, the workouts you share, kudos and comments. Only on your phone: videos, body measurements from filming, and everything you don’t share.' }));
  return true;
}
