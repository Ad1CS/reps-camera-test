import { $ } from './dom.js';

/** Asks before something that can't be undone. Resolves to true or false. */
export function confirm(title, text, yes) {
  const dialog = $('confirm');
  $('confirmTitle').textContent = title;
  $('confirmText').textContent = text;
  $('confirmYes').textContent = yes;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true }));
}
$('confirmYes').addEventListener('click', () => $('confirm').close('yes'));
$('confirmNo').addEventListener('click', () => $('confirm').close('no'));

/** A row of buttons where one is chosen. `options` is a list of [value, text]. */
export function choices(holder, options, chosen, onChoose) {
  holder.replaceChildren(...options.map(([value, text]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.setAttribute('aria-pressed', value === chosen);
    button.addEventListener('click', () => { choices(holder, options, value, onChoose); onChoose(value); });
    return button;
  }));
}
