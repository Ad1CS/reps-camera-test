// Workout plans, your own and ready-made, and the workout that's going on right now.
import { exercise as find } from './library.js';
import { isTimed } from './movements.js';

/** Each line is an exercise with its number of sets and the reps (or seconds) to aim for. */
const plan = (id, name, about, ...lines) => ({ id, name, about, items: lines.map(line => { const [exercise, sets, goal] = line.split(' '); return { exercise, sets: Number(sets), goal: Number(goal) }; }) });
export const PLANS = [
  plan('full-a', 'Full body A', 'Everything in one go. Do A and B in turn.', 'back-squat 3 8', 'bench-press 3 8', 'seated-cable-row 3 10', 'lateral-raise 2 15', 'plank 3 30'),
  plan('full-b', 'Full body B', 'The other half of the pair.', 'romanian-deadlift 3 8', 'overhead-press 3 8', 'lat-pulldown 3 10', 'goblet-squat 2 12', 'hammer-curl 2 12', 'side-plank 2 30'),
  plan('push', 'Push', 'Chest, shoulders and triceps.', 'bench-press 4 8', 'incline-dumbbell-press 3 10', 'dumbbell-shoulder-press 3 10', 'lateral-raise 3 15', 'rope-pushdown 3 12', 'overhead-dumbbell-extension 2 12'),
  plan('pull', 'Pull', 'Back and biceps.', 'deadlift 3 5', 'lat-pulldown 3 10', 'seated-cable-row 3 10', 'face-pull 3 15', 'barbell-curl 3 10', 'hammer-curl 2 12'),
  plan('legs', 'Legs', 'Front, back and calves.', 'back-squat 4 8', 'romanian-deadlift 3 10', 'leg-press 3 12', 'lying-leg-curl 3 12', 'leg-extension 2 15', 'standing-calf-raise 4 12'),
  plan('upper', 'Upper body', 'Everything above the waist.', 'bench-press 3 8', 'barbell-row 3 8', 'dumbbell-shoulder-press 3 10', 'lat-pulldown 3 10', 'dumbbell-curl 2 12', 'rope-pushdown 2 12'),
  plan('lower', 'Lower body', 'Legs, glutes and abs.', 'back-squat 3 8', 'hip-thrust 3 10', 'walking-lunge 3 12', 'seated-leg-curl 3 12', 'seated-calf-raise 3 15', 'hanging-knee-raise 3 12'),
  plan('glutes', 'Glutes', 'Heavy first, then the small ones.', 'hip-thrust 4 10', 'bulgarian-split-squat 3 10', 'romanian-deadlift 3 10', 'cable-kickback 3 12', 'hip-abduction 3 15'),
  plan('arms', 'Arms', 'Biceps and triceps in turn.', 'close-grip-bench 3 8', 'barbell-curl 3 10', 'skull-crusher 3 10', 'incline-curl 3 12', 'rope-pushdown 2 15', 'hammer-curl 2 12'),
  plan('core', 'Core', 'Front, sides and lower back.', 'plank 3 45', 'hanging-knee-raise 3 12', 'cable-woodchop 3 12', 'russian-twist 3 16', 'back-extension 3 12'),
  plan('machines', 'Machines only', 'A calm way to start in a new gym.', 'leg-press 3 12', 'machine-chest-press 3 10', 'lat-pulldown 3 10', 'seated-leg-curl 3 12', 'machine-shoulder-press 3 10', 'machine-row 3 10', 'machine-crunch 3 15'),
  plan('dumbbells', 'Dumbbells only', 'All you need is a pair and a mat.', 'goblet-squat 3 10', 'dumbbell-floor-press 3 10', 'dumbbell-row 3 10', 'dumbbell-romanian-deadlift 3 10', 'standing-dumbbell-press 3 10', 'dumbbell-curl 2 12'),
  plan('home', 'No equipment', 'At home, outside or in a hotel.', 'bodyweight-squat 3 15', 'push-up 3 10', 'glute-bridge 3 15', 'bodyweight-lunge 3 12', 'mountain-climber 3 20', 'plank 3 30'),
  plan('sweat', 'Conditioning', 'Short, hard and out of breath.', 'kettlebell-swing 4 15', 'burpee 3 10', 'battle-ropes 4 30', 'box-jump 3 8', 'rowing-machine 1 300'),
];

const KEYS = { own: 'reps-workouts', active: 'reps-active', past: 'reps-history' };
const read = (key, otherwise) => { try { return JSON.parse(localStorage.getItem(KEYS[key])) ?? otherwise; } catch { return otherwise; } };
const write = (key, value) => { try { if (value === null) localStorage.removeItem(KEYS[key]); else localStorage.setItem(KEYS[key], JSON.stringify(value)); } catch { /* keeps working for this visit */ } };

export const own = () => read('own', []);
export const byId = id => own().find(item => item.id === id) ?? PLANS.find(item => item.id === id) ?? null;
export function saveOwn(workout) {
  const list = own(), i = list.findIndex(item => item.id === workout.id);
  if (i < 0) list.unshift(workout); else list[i] = workout;
  write('own', list);
}
export const removeOwn = id => write('own', own().filter(item => item.id !== id));

/** { id: when it started, plan, name, items } or null */
export const active = () => read('active', null);
export const setActive = workout => write('active', workout);
export function begin(workout, now = Date.now()) {
  const going = { id: now, plan: workout.id, name: workout.name, items: structuredClone(workout.items) };
  setActive(going);
  return going;
}
/** Finished workouts by when they started: { id, name, ended }. */
export const past = () => read('past', []);
export function finish(workout, now = Date.now()) {
  write('past', [{ id: workout.id, plan: workout.plan, name: workout.name, ended: now }, ...past().filter(item => item.id !== workout.id)].slice(0, 1000));
  setActive(null);
}
export const cancel = () => setActive(null);
export const restore = ({ own: mine = [], past: before = [] }) => {
  const merge = (a, b) => [...a, ...b.filter(item => !a.some(other => other.id === item.id))];
  write('own', merge(own(), mine));
  write('past', merge(past(), before).sort((a, b) => b.id - a.id));
};

/** "3 × 8" or "3 × 30 s" */
export const goalText = ({ exercise, sets, goal }) => `${sets} × ${isTimed(find(exercise)?.movement) ? goal >= 120 ? `${Math.round(goal / 60)} min` : `${goal} s` : goal}`;
/** Roughly how long it takes: the sets, their rests, and changing over. */
export const minutes = items => Math.max(5, Math.round(items.reduce((sum, { exercise, sets, goal }) => sum + 60 + sets * (isTimed(find(exercise)?.movement) ? goal : goal * 3.5) + (sets - 1) * 100, 0) / 60 / 5) * 5);
