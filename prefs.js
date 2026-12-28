// The Settings screen.
import { $ } from './dom.js';
import { choices, confirm } from './dialog.js';
import { count, formatNumber, save, settings } from './settings.js';
import { settings as camera } from './camera.js';
import { unlock } from './voice.js';
import * as store from './store.js';

export async function openSettings() {
  choices($('settingsUnit'), [['kg', 'kg'], ['lb', 'lb']], settings.unit, unit => save({ unit }));
  $('settingsVoice').checked = settings.voice;
  choices($('settingsModel'), [['Fast', 'Fast'], ['Accurate', 'Accurate']], settings.model, model => { save({ model }); camera.model = model; });
  $('install').hidden = matchMedia('(display-mode: standalone)').matches || !!navigator.standalone;
  const sets = await store.all();
  const bytes = sets.reduce((sum, set) => sum + (set.size ?? 0), 0);
  $('storageText').textContent = sets.length ? `${count(sets.length, 'set')}, ${bytes < 1e9 ? `${formatNumber(Math.max(1, Math.round(bytes / 1e6)))} MB` : `${formatNumber(Math.round(bytes / 1e8) / 10)} GB`}` : 'Nothing yet';
  $('deleteAll').hidden = !sets.length;
}
$('settingsVoice').addEventListener('change', () => { save({ voice: $('settingsVoice').checked }); unlock(); });
$('deleteAll').addEventListener('click', async () => {
  if (!await confirm('Delete all sets?', 'All sets and videos are removed for good. Videos you saved to Photos are kept.', 'Delete')) return;
  await store.removeAll();
  openSettings();
});
