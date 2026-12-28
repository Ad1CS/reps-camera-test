// Makes the drawings of exercises that aren't in the Everkinetic collection, using the animated figure.
//
//   node tools/draw-exercises.mjs <folder with puppeteer-core and potrace installed> <path to Chrome> [exercise ids]
//
// Writes img/<id>-1.svg (start) and img/<id>-2.svg (end) in the same format as the other drawings.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { EXERCISES } from '../library.js';

const [,, modules, chrome, only] = process.argv, load = createRequire(path.resolve(modules, 'x.js'));
const puppeteer = load('puppeteer-core'), trace = promisify(load('potrace').trace);
const root = fileURLToPath(new URL('..', import.meta.url)), types = { js: 'text/javascript', png: 'image/png', html: 'text/html' };
const OWN = ['assisted-pull-up', 'machine-row', 'overhead-press', 'cable-lateral-raise', 'reverse-pec-deck', 'face-pull', 'goblet-squat', 'bodyweight-squat', 'hip-thrust', 'kettlebell-swing', 'hanging-leg-raise'];
const list = EXERCISES.filter(({ id }) => (only?.split(',') ?? OWN).includes(id));

const server = http.createServer((request, response) => {
  const name = request.url.slice(1), file = path.join(root, name);
  if (name === '') return void response.writeHead(200, { 'content-type': 'text/html' }).end('<!DOCTYPE html>');
  if (!fs.existsSync(file)) return void response.writeHead(404).end();
  response.writeHead(200, { 'content-type': types[name.split('.').pop()] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(response);
}).listen(0);
await new Promise(resolve => server.once('listening', resolve));
const browser = await (puppeteer.default ?? puppeteer).launch({ executablePath: chrome, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.goto(`http://localhost:${server.address().port}/`);
for (const { id } of list) {
  const pictures = await page.evaluate(async id => {
    const { Figure, loadBody } = await import('/figure.js'), { MOTIONS, fit, frameAt } = await import('/motions.js');
    const canvas = document.createElement('canvas'), body = await loadBody('/'), white = [1, 1, 1], SIZE = 1500;
    canvas.width = canvas.height = SIZE;
    const figure = new Figure(canvas, body), camera = fit(MOTIONS[id], body.skeleton, 1);
    figure.setMuscles([]);
    // Ink on white, without any grey.
    const colours = { ink: [0, 0, 0], paper: white, cloth: white, metal: white, pad: white, red: white, pink: white, plate: white, dumbbell: white, kettlebell: white };
    const made = [0, 1].map(t => {
      const frame = frameAt(MOTIONS[id], t, body.skeleton);
      figure.draw(frame, frame.things, camera, colours, 9);
      const flat = document.createElement('canvas');
      flat.width = flat.height = SIZE;
      const pen = flat.getContext('2d');
      pen.fillStyle = '#fff';
      pen.fillRect(0, 0, SIZE, SIZE);
      pen.drawImage(canvas, 0, 0);
      return { url: flat.toDataURL(), pixels: pen.getImageData(0, 0, SIZE, SIZE).data };
    });
    figure.dispose();
    // The same crop for both, so the person doesn't jump between them.
    let [x0, y0, x1, y1] = [SIZE, SIZE, 0, 0];
    for (const { pixels } of made) for (let i = 0; i < pixels.length; i += 4) if (pixels[i] < 128) { const x = (i / 4) % SIZE, y = Math.floor(i / 4 / SIZE); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { urls: made.map(({ url }) => url), box: [x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8] };
  }, id);
  const scale = 220 / pictures.box[3], [x, y, w, h] = pictures.box.map(v => +(v * scale).toFixed(1));
  let bytes = 0;
  for (const [i, url] of pictures.urls.entries()) {
    const svg = await trace(Buffer.from(url.split(',')[1], 'base64'), { threshold: 165, turdSize: 10, optTolerance: 0.6 });
    const out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><path fill="#17171a" fill-rule="evenodd" transform="translate(${-x} ${-y}) scale(${+scale.toFixed(4)})" d="${svg.match(/ d="([^"]+)"/)[1].replace(/(\d+\.\d)\d+/g, '$1')}"/></svg>`;
    fs.writeFileSync(path.join(root, 'img', `${id}-${i + 1}.svg`), out);
    bytes += out.length;
  }
  console.log(id, `${w} x ${h}`, Math.round(bytes / 1024), 'KB');
}
await browser.close();
server.close();
