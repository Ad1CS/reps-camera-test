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
