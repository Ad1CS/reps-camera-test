import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const read = name => fs.readFileSync(new URL(name, root), 'utf8');

test('Everything the app loads is available offline', () => {
  const listed = new Set([...read('sw.js').match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(match => match[1]));
  const code = fs.readdirSync(root).filter(name => /\.(js|css|html|png|webp|bin|webmanifest)$/.test(name) && name !== 'sw.js');
  for (const name of code) assert.ok(listed.has(name), `${name} is missing from sw.js`);
  for (const name of listed) assert.ok(name === './' || fs.existsSync(new URL(name, root)), `${name} doesn't exist`);
  for (const name of code.filter(name => name.endsWith('.js'))) for (const [, path] of read(name).matchAll(/from '\.\/([^']+)'/g)) assert.ok(listed.has(path), `${path}, used by ${name}`);
});
test('Every word in the page is readable by screen readers: buttons have names', () => {
  for (const [button] of read('index.html').matchAll(/<button[^>]*>(?:(?!<\/button>)[\s\S])*<\/button>/g)) {
    const text = button.replace(/<[^>]+>/g, '').trim();
    const filled = /id="(workoutEdit|logWatch|shareSend|newExercise|setExercise|voice|timer|confirmYes)"/.test(button);
    assert.ok(text || /aria-label=/.test(button) || filled, button);
  }
});
test('The page only talks to itself and the friends server', () => {
  const policy = read('index.html').match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(policy, /default-src 'none'/);
  const server = read('server.js').match(/SERVER = '([^']+)'/)[1], outside = policy.split(/[\s;]+/).filter(word => /^\w+:\/\/|\*/.test(word));
  assert.deepEqual(outside, [server], 'one address, in one place');
  assert.match(server, /^https:\/\/[\w.-]+$/);
  assert.match(policy, new RegExp(`connect-src [^;]*${server}`));
});
test('Every element the code looks up exists', () => {
  const html = read('index.html');
  for (const name of fs.readdirSync(root).filter(name => name.endsWith('.js'))) for (const [, id] of read(name).matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(html.includes(`id="${id}"`), `${id} in ${name}`);
});
test('No two elements share a name', () => {
  const ids = [...read('index.html').matchAll(/ id="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
});
