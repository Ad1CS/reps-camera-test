// Pictures: the drawings of each exercise, and the muscle map.
import { BODY } from './body-map.js';
import { colourOf } from './colours.js';
import { EXERCISES, MUSCLES } from './library.js';

const SIDES = { front: '0 0 724 1448', back: '724 0 724 1448' };

/** One side of the body. `main` muscles are red, `others` light red. */
export function bodySvg(side, main, others = []) {
  const paths = Object.entries(BODY[side]).map(([muscle, d]) => `<path class="${main.includes(muscle) ? 'on' : others.includes(muscle) ? 'some' : ''}" d="${d}"/>`);
  return `<svg class="body-map" viewBox="${SIDES[side]}" aria-hidden="true">${paths.join('')}</svg>`;
}
export const bodies = (main, others) => bodySvg('front', main, others) + bodySvg('back', main, others);

/** The start (1) or the hardest point (2) of an exercise. */
export function drawing(exercise, step) {
  const image = new Image();
  image.className = 'art';
  image.src = `img/${exercise.art}-${step}.svg`;
  image.alt = step === 1 ? `${exercise.name}, start` : `${exercise.name}, end`;
  return image;
}

/** thumbs.webp holds the small pictures of all exercises in the order of library.js. Made by tools/draw-thumbs.mjs. */
export const THUMB = { size: 168, across: 12 };
const PLACE = new Map(EXERCISES.map((exercise, i) => [exercise.id, i]));

/** A small picture for lists, or a plain body for no exercise at all. */
export function thumb(exercise) {
  const box = document.createElement('span');
  box.className = 'thumb';
  if (exercise) {
    box.dataset.colour = colourOf(exercise);
    const i = PLACE.get(exercise.id), rows = Math.ceil(EXERCISES.length / THUMB.across);
    const picture = document.createElement('i');
    picture.style.backgroundSize = `${THUMB.across * 100}% ${rows * 100}%`;
    picture.style.backgroundPosition = `${i % THUMB.across / (THUMB.across - 1) * 100}% ${Math.floor(i / THUMB.across) / (rows - 1) * 100}%`;
    box.append(picture);
  } else {
    box.innerHTML = bodySvg('front', []);
  }
  return box;
}

export const muscleNames = exercise => [exercise.muscle, ...exercise.others].map(muscle => MUSCLES[muscle]);
