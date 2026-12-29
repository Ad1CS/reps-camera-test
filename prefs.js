// The Settings screen.
import { $ } from './dom.js';
import { choices, confirm } from './dialog.js';
import { count, formatNumber, save, settings } from './settings.js';
import { BARS } from './plates.js';
import { settings as camera } from './camera.js';
import { clank, unlock } from './voice.js';
import { makeBackup, readBackup } from './backup.js';
import { shareFile } from './card.js';
import { me } from './account.js';
import * as store from './store.js';

export async function openSettings() {
  $('settingsAccount').hidden = !me();
  $('settingsAccount').querySelector('b').textContent = me()?.name ?? '';
  const bars = () => choices($('settingsBar'), BARS[settings.unit].map(weight => [weight, String(weight)]), settings.bar || BARS[settings.unit][0], bar => save({ bar }));
  choices($('settingsUnit'), [['kg', 'kg'], ['lb', 'lb']], settings.unit, unit => { save({ unit, bar: 0 }); bars(); });
  bars();
  $('settingsClank').checked = settings.clank;
  $('settingsVoice').checked = settings.voice;
  choices($('settingsModel'), [['Fast', 'Fast'], ['Accurate', 'Accurate']], settings.model, model => { save({ model }); camera.model = model; });
  $('install').hidden = matchMedia('(display-mode: standalone)').matches || !!navigator.standalone;
  const sets = await store.all();
  const bytes = sets.reduce((sum, set) => sum + (set.size ?? 0), 0);
  $('storageText').textContent = sets.length ? `${count(sets.length, 'set')}, ${bytes < 1e9 ? `${formatNumber(Math.max(1, Math.round(bytes / 1e6)))} MB` : `${formatNumber(Math.round(bytes / 1e8) / 10)} GB`}` : 'Nothing yet';
  $('deleteAll').hidden = !sets.length;
}
$('settingsVoice').addEventListener('change', () => { save({ voice: $('settingsVoice').checked }); unlock(); });
$('settingsClank').addEventListener('change', () => { save({ clank: $('settingsClank').checked }); unlock(); setTimeout(clank, 80); });
$('deleteAll').addEventListener('click', async () => {
  if (!await confirm('Delete all sets?', 'All sets and videos are removed for good. Videos you saved to Photos are kept.', 'Delete')) return;
  await store.removeAll();
  openSettings();
});
$('backup').addEventListener('click', async () => {
  $('backupNote').textContent = 'Keep the file in iCloud Drive or send it to yourself.';
  await shareFile(await makeBackup());
});
$('restore').addEventListener('change', async () => {
  const [file] = $('restore').files;
  $('restore').value = '';
  if (!file) return;
  try {
    const added = await readBackup(file);
    $('backupNote').textContent = added ? `${count(added, 'set')} added.` : 'Everything in this backup was already here.';
    openSettings();
  } catch (error) {
    $('backupNote').textContent = error.message;
  }
});
