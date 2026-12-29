// Rebuilds templates.js from tests/fixtures/tracker.json. Run it after changing a movement or adding a recording.
import fs from 'node:fs';
import { clips } from './recordings.mjs';
import { measure } from '../body.js';
import { MOVEMENTS } from '../movements.js';
import { POSES, points } from './mannequin.mjs';
const file = new URL('../templates.js', import.meta.url);
if (!fs.existsSync(file)) fs.writeFileSync(file, 'export const TEMPLATES = [];\n');
const { describe } = await import('../follow.js');
const rows = clips('lite').filter(clip => !clip.fault).map(clip => [clip.movement, ...describe(clip.frames.filter(Boolean))]);
// The tracking library sees movements as smaller than they are, more so for some people than others. The exact
// movement is the other extreme, and real people fall in between.
for (const id of Object.keys(MOVEMENTS).filter(id => MOVEMENTS[id].signal && !MOVEMENTS[id].manual)) {
  const frames = Array.from({ length: 30 }, (_, i) => measure(...points(POSES[id]((1 - Math.cos(i / 30 * Math.PI * 2)) / 2), { angle: MOVEMENTS[id].film[0] })));
  rows.push([id, ...describe(frames)]);
}
fs.writeFileSync(file, `// What each movement looks like: to the tracking library from two camera angles, and exactly. Made by tests/make-templates.mjs.
// The numbers are the low and high end of each measurement listed in FEATURES in follow.js.
export const TEMPLATES = [\n${rows.map(row => '  ' + JSON.stringify(row).replaceAll(',', ', ').replaceAll('"', "'")).join(',\n')},\n];\n`);
console.log(rows.length, 'templates');
