// One colour per part of the body, taken from the plates and kettlebells in a gym. The same colour is behind the
// figure, on the plates you earn for every rep, and on the days of the week you trained it.
export const COLOURS = { yellow: '#ffc414', blue: '#3a92ff', green: '#27c46d', orange: '#ff8126', pink: '#ff86b3', cyan: '#2cc5d8' };

const PARTS = {
  yellow: ['quads', 'hamstrings', 'glutes', 'calves', 'adductors'], blue: ['chest'], green: ['back', 'traps', 'lowerback'],
  orange: ['shoulders'], pink: ['biceps', 'triceps', 'forearms'], cyan: ['abs', 'obliques'],
};
const BY_MUSCLE = Object.fromEntries(Object.entries(PARTS).flatMap(([colour, muscles]) => muscles.map(muscle => [muscle, colour])));

/** The colour's name for an exercise from library.js. Yellow when the exercise isn't known. */
export const colourOf = exercise => BY_MUSCLE[exercise?.muscle] ?? 'yellow';
export const hexOf = exercise => COLOURS[colourOf(exercise)];
/** For WebGL: three numbers from 0 to 1. */
export const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
