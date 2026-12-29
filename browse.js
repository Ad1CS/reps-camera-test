// The list of all exercises with search and filters. Used by the Exercises tab and by the exercise picker.
import { $, make } from './dom.js';
import { AREAS, EXERCISES, GEAR, MUSCLES, search } from './library.js';
import { thumb } from './art.js';

const GLASS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5"/></svg>'.replace(/\.(\d)00/g, '.$1');

/** Fills `holder`. `row(exercise)` makes each line's element; `top` is an optional first line. */
function list(holder, row, top = null) {
  const input = make('input', { type: 'search', placeholder: 'Search', autocomplete: 'off', enterKeyHint: 'search' });
  input.setAttribute('aria-label', 'Search exercises');
  const field = make('label');
  field.innerHTML = GLASS;
  field.append(input);
  const select = (label, options) => {
    const node = make('select', {}, new Option(label, ''), ...options.map(([value, text]) => new Option(text, value)));
    node.setAttribute('aria-label', label);
    node.addEventListener('change', draw);
    return node;
  };
  const muscle = select('All muscles', Object.entries(AREAS).filter(([area]) => EXERCISES.some(item => item.area === area)));
  const gear = select('All equipment', GEAR.map(name => [name, name]));
  const items = make('div', { className: 'items' });
  holder.replaceChildren(make('div', { className: 'finder' }, field, make('label', {}, muscle), make('label', {}, gear)), items);

  function draw() {
    const found = search(input.value, { muscle: muscle.value, gear: gear.value });
    const nodes = [];
    if (top && !input.value && !muscle.value && !gear.value) nodes.push(top());
    let group = null;
    for (const exercise of found) {
      // Headings help when looking through everything; search results are already in the best order.
      if (!input.value && !muscle.value && exercise.area !== group) nodes.push(make('h3', { textContent: AREAS[group = exercise.area] }));
      nodes.push(row(exercise));
    }
    items.replaceChildren(...nodes);
    if (!found.length) items.replaceChildren(make('p', { className: 'nothing', textContent: 'No exercise found. Try another word or clear the filters.' }));
  }
  input.addEventListener('input', draw);
  input.addEventListener('keydown', event => { if (event.key === 'Enter') input.blur(); });
  draw();
  return () => { input.value = muscle.value = gear.value = ''; draw(); };
}

const content = exercise => [thumb(exercise), make('span', {}, make('b', { textContent: exercise.name }), make('span', { textContent: `${MUSCLES[exercise.muscle]}, ${exercise.gear.toLowerCase()}` }))];

export function openBrowse() {
  if (!$('browse').childElementCount) list($('browse'), exercise => make('a', { className: 'item', href: `#exercise-${exercise.id}` }, ...content(exercise)));
}

let choose = null, clear = null;
/** Lets the user pick an exercise. Resolves to its id, '' for "detect it", or null if cancelled. */
export function pickExercise({ detect = false } = {}) {
  const pick = id => () => { choose?.(id); choose = null; $('picker').close(); };
  clear ??= list($('pickList'), exercise => {
    const button = make('button', { className: 'item' }, ...content(exercise));
    button.addEventListener('click', pick(exercise.id));
    return button;
  }, () => {
    const button = make('button', { className: 'item', hidden: !$('picker').dataset.detect }, thumb(null), make('span', {}, make('b', { textContent: 'Detect automatically' }), make('span', { textContent: 'Works out the exercise while you lift' })));
    button.addEventListener('click', pick(''));
    return button;
  });
  $('picker').dataset.detect = detect ? 'yes' : '';
  clear();
  $('picker').showModal();
  $('picker').scrollTop = 0;
  return new Promise(resolve => { choose = resolve; });
}
$('pickCancel').addEventListener('click', () => $('picker').close());
$('picker').addEventListener('close', () => { choose?.(null); choose = null; });
