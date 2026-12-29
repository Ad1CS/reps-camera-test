// Draws the small picture of every exercise for the lists, all in one file: thumbs.webp.
// Run with: node tools/draw-thumbs.mjs <folder with puppeteer-core> <path to Chrome>
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const [,, modules, chrome] = process.argv, root = fileURLToPath(new URL('..', import.meta.url));
const puppeteer = createRequire(path.resolve(modules, 'x.js'))('puppeteer-core');
const types = { js: 'text/javascript', png: 'image/png' };
const server = http.createServer((request, response) => {
  const file = path.join(root, request.url);
  if (request.url === '/blank') { response.writeHead(200, { 'content-type': 'text/html' }); return response.end('<!DOCTYPE html>'); }
  if (!fs.existsSync(file)) { response.writeHead(404); return response.end(); }
  response.writeHead(200, { 'content-type': types[file.split('.').pop()] ?? 'application/octet-stream' });
  response.end(fs.readFileSync(file));
}).listen(0);
await new Promise(resolve => server.once('listening', resolve));
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('pageerror', error => console.log(String(error)));
await page.goto(`http://localhost:${server.address().port}/blank`);
const data = await page.evaluate(async () => {
  const { Figure, INK, loadBody } = await import('/figure.js'), { MOTIONS, fit, frameAt } = await import('/motions.js'), { EXERCISES } = await import('/library.js');
  const { THUMB } = await import('/art.js');
  const body = await loadBody('/'), big = document.createElement('canvas'), sheet = document.createElement('canvas');
  big.width = big.height = THUMB.size * 3;
  sheet.width = THUMB.size * THUMB.across;
  sheet.height = THUMB.size * Math.ceil(EXERCISES.length / THUMB.across);
  const figure = new Figure(big, body), pen = sheet.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  EXERCISES.forEach((exercise, i) => {
    const motion = MOTIONS[exercise.id], camera = fit(motion, body.skeleton, 1), frame = frameAt(motion, exercise.movement === 'press' || exercise.movement === 'benchfly' ? 0.45 : 1, body.skeleton);
    camera.zoom *= 1.04;
    figure.setMuscles([exercise.muscle], exercise.others);
    // Small pictures need bolder outlines and fainter lines between the muscles.
    figure.draw(frame, frame.things, camera, { ...INK, light: [0, 0.45, 1, 0] }, 6.4);
    pen.drawImage(big, i % THUMB.across * THUMB.size, Math.floor(i / THUMB.across) * THUMB.size, THUMB.size, THUMB.size);
  });
  return sheet.toDataURL('image/webp', 0.7);
});
fs.writeFileSync(path.join(root, 'thumbs.webp'), Buffer.from(data.split(',')[1], 'base64'));
console.log('thumbs.webp', Math.round(fs.statSync(path.join(root, 'thumbs.webp')).size / 1000), 'KB');
await browser.close();
server.close();
server.closeAllConnections();
