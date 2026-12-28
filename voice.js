// Spoken feedback and countdown beeps. The phone is a few steps away, so sound matters more than the screen.
import { settings } from './settings.js';

let spoken = '', spokenAt = 0, audio = null;

export function say(text, { always = false } = {}) {
  if (!settings.voice || !window.speechSynthesis) return;
  const now = performance.now();
  // The same words again within a few seconds are noise.
  if (!always && text === spoken && now - spokenAt < 4000) return;
  spoken = text;
  spokenAt = now;
  speechSynthesis.cancel();
  const words = new SpeechSynthesisUtterance(text);
  words.lang = 'en-US';
  speechSynthesis.speak(words);
}

export const hush = () => window.speechSynthesis?.cancel();

/** Call during a tap: iOS only allows sound later if it was first used during one. */
export function unlock() {
  if (settings.voice && window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance(' '));
  try {
    audio ??= new AudioContext();
    audio.resume();
  } catch { /* beeps are a bonus */ }
}

/** A weight plate sliding onto a bar: a few tones that don't fit together, and a knock. */
export function clank(good = true) {
  if (!settings.clank || audio?.state !== 'running') return;
  const now = audio.currentTime, out = audio.createGain();
  out.gain.value = good ? 0.34 : 0.2;
  out.connect(audio.destination);
  const base = good ? 540 : 330;
  for (const [ratio, volume, length] of [[1, 0.5, 0.42], [1.47, 0.42, 0.34], [2.09, 0.36, 0.26], [2.93, 0.26, 0.2], [4.16, 0.18, 0.12]]) {
    const tone = audio.createOscillator(), level = audio.createGain();
    tone.type = 'triangle';
    tone.frequency.value = base * ratio;
    level.gain.setValueAtTime(volume, now);
    level.gain.exponentialRampToValueAtTime(0.001, now + length);
    tone.connect(level).connect(out);
    tone.start(now);
    tone.stop(now + length);
  }
  const knock = audio.createOscillator(), level = audio.createGain();
  knock.frequency.setValueAtTime(190, now);
  knock.frequency.exponentialRampToValueAtTime(60, now + 0.09);
  level.gain.setValueAtTime(0.9, now);
  level.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  knock.connect(level).connect(out);
  knock.start(now);
  knock.stop(now + 0.13);
}

/** Three rising notes for a personal best. */
export const fanfare = () => [523, 659, 784, 1047].forEach((pitch, i) => setTimeout(() => beep(pitch, i === 3 ? 0.4 : 0.13), i * 120));

export function beep(pitch = 880, length = 0.12) {
  if (audio?.state !== 'running') return;
  const tone = audio.createOscillator(), volume = audio.createGain(), now = audio.currentTime;
  tone.frequency.value = pitch;
  volume.gain.setValueAtTime(0, now);
  volume.gain.linearRampToValueAtTime(0.5, now + 0.01);
  volume.gain.setValueAtTime(0.5, now + length - 0.03);
  volume.gain.linearRampToValueAtTime(0, now + length);
  tone.connect(volume).connect(audio.destination);
  tone.start(now);
  tone.stop(now + length);
}
