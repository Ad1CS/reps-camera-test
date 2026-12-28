// Pictures: the drawings of each exercise, and the muscle map.
import { BODY } from './body-map.js';
import { MUSCLES } from './library.js';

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

/** A small picture for lists. Exercises without a drawing show the muscle they train. */
export function thumb(exercise) {
  const box = document.createElement('span');
  box.className = 'thumb';
  if (exercise?.art) {
    const image = drawing(exercise, 2);
    image.loading = 'lazy';
    image.alt = '';
    box.append(image);
  } else if (exercise) {
    const muscles = [exercise.muscle, ...exercise.others];
    box.innerHTML = bodySvg(BODY.front[exercise.muscle] ? 'front' : 'back', [exercise.muscle], muscles);
  } else {
    box.innerHTML = bodySvg('front', []);
  }
  return box;
}

export const muscleNames = exercise => [exercise.muscle, ...exercise.others].map(muscle => MUSCLES[muscle]);
