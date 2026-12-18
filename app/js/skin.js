// The four designs (Settings > Design, saved as settings.skin). Every screen and lesson is the same in each; a design changes the CSS
// (look.css for Sunset Pop, css/skin-*.css for the others, each scoped by html[data-skin]), the fonts, the pictures
// (img/ for Sunset Pop, img/<design>/ for the others, made by tools/skin_art.py) and Home's picture.
import { S, save } from './core.js';

export const SKINS = {
  clay: { name: 'Sunset Pop', note: 'Clay buttons, 3D island', font: 'Zen+Maru+Gothic:wght@500;700;900', hero: '3d' },
  manga: { name: 'Manga', note: 'Ink, screentone, speech bubbles', font: 'Dela+Gothic+One', hero: 'manga' },
  pixel: { name: 'Pixel Quest', note: 'RPG windows, chiptune, pixel island', font: 'DotGothic16', hero: '3d' },
  paper: { name: 'Paper Craft', note: 'Cut paper, textbook handwriting', font: 'Klee+One:wght@400;600', hero: 'paper' }
};
export const skin = () => { const k = document.documentElement.dataset.skin; return SKINS[k] ? k : 'clay'; };
export const art = name => `img/${skin() === 'clay' ? '' : skin() + '/'}${name}.webp`;

// Web fonts go in from script so they never hold up the first paint (index.html adds the first ones the same way).
export function fonts(k) {
  const add = (id, fam) => {
    if (document.getElementById(id)) return;
    const l = document.createElement('link'); l.id = id; l.rel = 'stylesheet';
    l.href = `https://fonts.googleapis.com/css2?family=${fam}&display=swap`; document.head.appendChild(l);
  };
  add('kl-font-base', 'Zen+Kaku+Gothic+New:wght@400;500;700'); add('kl-font-' + k, SKINS[k].font);
}
export function setSkin(k) {
  if (!SKINS[k]) return;
  S.settings.skin = k; save(); document.documentElement.dataset.skin = k; fonts(k);
  document.dispatchEvent(new CustomEvent('kl:skin', { detail: k }));
}
// The saved design wins over index.html's guess (storage may only be readable once the app has loaded it).
export function applySavedSkin() { const k = SKINS[S.settings.skin] ? S.settings.skin : 'clay'; if (k !== skin()) { document.documentElement.dataset.skin = k; fonts(k); } }

// Manga: a quick ink burst where you answered (feedback, gone in under a second; never on the card itself).
let lastPt = null;
addEventListener('pointerdown', e => { lastPt = { x: e.clientX, y: e.clientY }; }, { capture: true, passive: true });
document.addEventListener('kl:answer', e => {
  if (skin() !== 'manga' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const a = document.activeElement, r = a && a !== document.body ? a.getBoundingClientRect() : null;
  const p = lastPt || (r ? { x: r.left + r.width / 2, y: r.top } : { x: innerWidth / 2, y: innerHeight / 2 });
  const b = document.createElement('div'); b.className = 'burst ' + (e.detail.ok ? 'ok' : 'no'); b.setAttribute('aria-hidden', 'true');
  b.textContent = e.detail.ok ? 'せいかい！' : 'おしい！';
  b.style.left = Math.max(70, Math.min(innerWidth - 70, p.x)) + 'px'; b.style.top = Math.max(60, p.y - 54) + 'px';
  document.body.appendChild(b); setTimeout(() => b.remove(), 900); lastPt = null;
});
