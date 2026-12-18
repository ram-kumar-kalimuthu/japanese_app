// Sound effects, synthesised with Web Audio so there are no files to load. Off with Settings > Sounds.
import { S } from './core.js';

let ctx = null;
function ac() {
  if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; try { ctx = new A(); } catch (e) { return null; } }
  if (ctx.state === 'suspended') ctx.resume().catch(() => { });
  return ctx;
}
const on = () => S.settings.sound !== false;
// Pixel Quest plays every effect on square waves (chiptune), a little quieter because square waves sound louder.
const chip = () => document.documentElement.dataset.skin === 'pixel';
// Right and wrong answers are also announced to the page (Manga draws an ink burst), sound on or off.
const told = ok => document.dispatchEvent(new CustomEvent('kl:answer', { detail: { ok } }));
function tone(freq, at, dur, { type = 'sine', vol = 0.16, slide = 0 } = {}) {
  const c = ac(); if (!c) return;
  if (chip()) { type = 'square'; vol *= 0.45; }
  const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
}
function noise(at, dur, vol = 0.25, hp = 900) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + at, n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol;
  src.buffer = buf; src.connect(f); f.connect(g); g.connect(c.destination); src.start(t);
}
// A short original melody in the spirit of a station departure chime.
const DEPART = [[659.25, 0], [783.99, 0.13], [1046.5, 0.26], [987.77, 0.39], [783.99, 0.52], [880, 0.65], [1046.5, 0.82]];
export const sfx = {
  ok(ui) { if (ui !== 'ui') told(true); if (!on()) return; tone(880, 0, 0.12, { type: 'triangle' }); tone(1318.5, 0.08, 0.22, { type: 'triangle' }); },
  bad() { told(false); if (!on()) return; tone(220, 0, 0.24, { type: 'square', vol: 0.05, slide: 0.75 }); },
  tap() { if (!on()) return; tone(740, 0, 0.05, { vol: 0.07 }); },
  flip() { if (!on()) return; noise(0, 0.08, 0.12, 2400); },
  combo(n) { if (!on()) return; tone(660 * 2 ** (Math.min(n, 10) / 12), 0, 0.1, { type: 'triangle', vol: 0.12 }); },
  punch() { if (!on()) return; noise(0, 0.06, 0.4, 1500); tone(1568, 0.02, 0.08, { type: 'triangle', vol: 0.08 }); },
  stamp() { if (!on()) return; tone(110, 0, 0.18, { vol: 0.3, slide: 0.6 }); noise(0, 0.12, 0.3, 300); },
  chime() { if (!on()) return; tone(784, 0, 0.5, { vol: 0.14 }); tone(659.25, 0.32, 0.7, { vol: 0.14 }); },
  depart() { if (!on()) return; for (const [f, t] of DEPART) tone(f, t, 0.24, { type: 'triangle', vol: 0.11 }); }
};
