export const $ = id => document.getElementById(id);

/** make('p', { className: 'x', textContent: 'y' }, child, child) */
export function make(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(child => child !== null && child !== undefined));
  return node;
}
export const arrow = () => { const box = document.createElement('template'); box.innerHTML = '<svg class="arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4 8 8-8 8"/></svg>'; return box.content.firstChild; };
