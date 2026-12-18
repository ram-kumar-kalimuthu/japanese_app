// The game layer: stations (grammar sections on each level's line), the daily ticket of three quests,
// stamps for milestones, rail ranks from total XP, and the small celebrations that go with them.
import { D, S, LEVELS, LINE, $, esc, content, todayStats, dayRec, totalXP, streak, save, onChange, hooks, dayKey, today } from './core.js';
import { sfx } from './sfx.js';
import { art } from './skin.js';

export const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

// ------------------------------------------------------------------ stations
// A grammar point is cleared by a drill run at 80% or better (or a long record at that rate in games).
// Rin, the mascot (rendered by tools/render_assets.mjs): cheer for a great result, happy, or oops for a rough one.
// Designs that give Rin a voice (a speech bubble, a dialogue window, a paper note) show the line under it; Sunset Pop hides it.
const SAY = { cheer: ['やったね！', 'We did it!'], happy: ['いいね！', 'Nice!'], oops: ['おしい！', 'So close. Again?'] };
export const rin = mood => `<img class="rin ${mood}" src="${art('rin-' + mood)}" alt="" width="148" height="148"><p class="say" aria-hidden="true"><span class="jp">${SAY[mood][0]}</span> <span class="en">${SAY[mood][1]}</span></p>`;
export const moodOf = f => f >= 0.8 ? 'cheer' : f >= 0.5 ? 'happy' : 'oops';
export const pointCleared = gid => { const g = S.gram[gid]; return !!g && ((g.best || 0) >= 0.8 || (g.n >= 4 && g.c / g.n >= 0.8)); };
export function stations(lv) {
  const c = content(lv); if (!c) return [];
  const out = [];
  for (const g of c.grammar) { let s = out[out.length - 1]; if (!s || s.name !== g.sec) out.push(s = { name: g.sec || 'grammar', pts: [], n: out.length + 1, lv }); s.pts.push(g); }
  for (const s of out) { s.done = s.pts.filter(g => pointCleared(g.id)).length; s.clear = s.done === s.pts.length; }
  return out;
}
export function nextStop(lv) { // the first station not yet cleared, and its first point not yet cleared
  const st = stations(lv); const s = st.find(x => !x.clear);
  return s ? { station: s, point: s.pts.find(g => !pointCleared(g.id)), all: st } : { station: null, point: null, all: st };
}

// ------------------------------------------------------------------ ranks
export const RANKS = [[0, 'Passenger'], [150, 'Commuter'], [600, 'Ticket inspector'], [1500, 'Conductor'], [4000, 'Driver'], [10000, 'Station master'], [25000, 'Line director']];
export function rank(xp = totalXP()) {
  let i = 0; while (i + 1 < RANKS.length && xp >= RANKS[i + 1][0]) i++;
  const nx = RANKS[i + 1];
  return { i, name: RANKS[i][1], xp, from: RANKS[i][0], next: nx ? nx[0] : null, nextName: nx ? nx[1] : null };
}

// ------------------------------------------------------------------ the daily ticket: three quests, fixed for the day
const QUESTS = {
  cards: { t: 'Review or learn 20 cards', need: 20, have: d => (d.rev || 0) + (d.nw || 0), go: '#cards' },
  new: { t: 'Learn 5 new words', need: 5, have: d => d.nw || 0, go: '#cards' },
  game: { t: 'Finish 2 games', need: 2, have: d => d.gm || 0, go: '#games' },
  drill: { t: 'Drill a grammar point', need: 1, have: d => d.dr || 0, go: '#grammar' },
  story: { t: 'Finish a reading or dialogue', need: 1, have: d => d.st || 0, go: '#reading' },
  speak: { t: 'Say 5 sentences aloud', need: 5, have: d => d.sp || 0, go: '#speaking' },
  review: { t: 'Finish a grammar review', need: 1, have: d => d.gr || 0, go: '#grammar-review' },
  twins: { t: 'Play Sound Twins', need: 1, have: d => d.tw || 0, go: '#games-twins' }
};
export const QUEST_XP = 15;
function pickQuests() {
  const t = today(); let seed = (t * 7919) % 2147483647 || 1; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const gramDue = Object.entries(S.items).some(([k, r]) => k.startsWith('g:') && r.r && r.d <= t);
  const pool = Object.keys(QUESTS).filter(k => k !== 'cards' && (k !== 'review' || gramDue));
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return ['cards', ...pool.slice(0, 2)];
}
export function questsToday() {
  const d = todayStats();
  const ids = d.qs || pickQuests();
  return ids.filter(id => QUESTS[id]).map(id => { const q = QUESTS[id]; const have = Math.min(q.need, q.have(d)); return { id, ...q, have, done: have >= q.need, claimed: (d.q || []).includes(id) }; });
}

// ------------------------------------------------------------------ stamps
export const ICON = {
  train: 'M6 3h12a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3l2 3h-2.5l-2-3h-7l-2 3H4l2-3a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm0 3v4h5V6zm7 0v4h5V6zM7.5 13a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm9 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
  flame: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9z',
  card: 'M4 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm16 3h1a1 1 0 0 1 1 1v12a3 3 0 0 1-3 3H7v-1h11a2 2 0 0 0 2-2z',
  brush: 'M14 3l7 7-8 8-3-3zM9 16l-3 3c-1 1-3 1-4 2 1-1 1-3 2-4l3-3z',
  pattern: 'M3 5h18v3H3zm0 5.5h11v3H3zm0 5.5h14v3H3z',
  book: 'M2 5c3-1.5 6.5-1.5 9 1v14c-2.5-2-6-2.5-9-1zm20 0c-3-1.5-6.5-1.5-9 1v14c2.5-2 6-2.5 9-1z',
  star: 'M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 17.8 5.7 21.5l1.6-7.2L2 9.6 9 9z',
  mic: 'M9 4a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 10h2a5 5 0 0 0 10 0h2a7 7 0 0 1-6 6.9V20h3v2H8v-2h3v-3.1A7 7 0 0 1 5 10z',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  ear: 'M12 2a7 7 0 0 0-7 7h2.2a4.8 4.8 0 0 1 9.6 0c0 1.8-.9 2.8-2.3 4S12 15.6 12 18a1.8 1.8 0 0 1-3.6 0H6.2a4 4 0 0 0 8 0c0-1.1.7-1.8 2-2.9C17.7 13.9 19 12.3 19 9a7 7 0 0 0-7-7z',
  coin: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 3.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM11 8h2v8h-2z',
  station: 'M12 2a8 8 0 0 1 8 8c0 5.4-8 12-8 12S4 15.4 4 10a8 8 0 0 1 8-8zm0 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z'
};
const STAMPS = [
  ['first', 'First ride', 'Review your first card', 'train', '1', c => c.reviews >= 1],
  ['streak3', 'Three days running', 'Study three days in a row', 'flame', '3', c => c.streak >= 3],
  ['streak7', 'A week on the line', 'A 7-day streak', 'flame', '7', c => c.streak >= 7],
  ['streak30', 'Monthly pass', 'A 30-day streak', 'flame', '30', c => c.streak >= 30],
  ['w50', '50 words', 'Learn 50 words in cards', 'card', '50', c => c.words >= 50],
  ['w250', '250 words', 'Learn 250 words in cards', 'card', '250', c => c.words >= 250],
  ['w1000', '1,000 words', 'Learn 1,000 words in cards', 'card', '1000', c => c.words >= 1000],
  ['w3000', '3,000 words', 'Learn 3,000 words in cards', 'card', '3000', c => c.words >= 3000],
  ['k50', '50 kanji', 'Learn 50 kanji in cards', 'brush', '50', c => c.kanji >= 50],
  ['g10', '10 grammar points', 'Clear 10 grammar points', 'pattern', '10', c => c.gram >= 10],
  ['g50', '50 grammar points', 'Clear 50 grammar points', 'pattern', '50', c => c.gram >= 50],
  ['story', 'First story', 'Finish a reading or dialogue', 'book', '1', c => c.stories >= 1],
  ['perfect', 'Full marks', 'Get every question in a story right', 'star', '100%', c => c.perfect >= 1],
  ['stories10', 'Bookworm', 'Finish 10 readings or dialogues', 'book', '10', c => c.stories >= 10],
  ['speak25', 'Speaking up', 'Say 25 sentences aloud', 'mic', '25', c => c.spoken >= 25],
  ['combo10', 'Express', 'Reach a 10 combo in Speed Quiz', 'bolt', '×10', c => c.combo >= 10],
  ['twins', 'Sharp ears', 'Score 9 or more in Sound Twins', 'ear', '9', c => c.twins >= 9],
  ['xp1000', '1,000 XP', 'Earn 1,000 XP', 'coin', '1000', c => c.xp >= 1000]
];
function counts() {
  const c = { reviews: 0, spoken: 0, streak: streak(), words: 0, kanji: 0, xp: totalXP(), stories: Object.keys(S.stories).length, perfect: 0, gram: 0, combo: 0, twins: 0 };
  for (const d of Object.values(S.days)) { c.reviews += (d.rev || 0) + (d.nw || 0); c.spoken += d.sp || 0; }
  for (const [k, r] of Object.entries(S.items)) {
    if (!r.r) continue;
    if (k.startsWith('k:')) c.kanji++; else if (k[0] === 'w' || k.startsWith('x')) c.words++;
  }
  for (const s of Object.values(S.stories)) if (s.n && s.score === s.n) c.perfect++;
  c.gram = Object.keys(S.gram).filter(pointCleared).length;
  for (const [k, r] of Object.entries(S.items)) { if (k.startsWith('best:combo')) c.combo = Math.max(c.combo, r.v || 0); if (k.startsWith('best:twins')) c.twins = Math.max(c.twins, r.v || 0); }
  return c;
}
export function allStamps() { // the fixed stamps, then one per station on every written level
  const out = STAMPS.map(([id, name, desc, icon, label, test]) => ({ id, name, desc, icon, label, test, color: 'var(--lineink)' }));
  for (const lv of LEVELS) for (const s of stations(lv)) out.push({ id: `st-${lv}-${s.n}`, name: `N${lv} station ${s.n}`, desc: cap(s.name), icon: 'station', label: `N${lv}·${s.n}`, color: LINE[lv], test: () => s.clear, lv });
  return out;
}
export function stampSVG(st, locked) {
  const col = locked ? 'var(--edge)' : st.color; const rot = ((st.id.length * 37) % 17) - 8;
  return `<svg class="stamp-art${locked ? ' locked' : ''}" viewBox="0 0 120 120" aria-hidden="true"><g transform="rotate(${rot} 60 60)" style="color:${col}">
    <circle cx="60" cy="60" r="53" fill="none" stroke="currentColor" stroke-width="5"/><circle cx="60" cy="60" r="44" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.5 4"/>
    <path d="${ICON[st.icon] || ICON.star}" fill="currentColor" fill-rule="evenodd" transform="translate(38 24) scale(1.85)"/>
    <text x="60" y="94" text-anchor="middle" font-size="${st.label.length > 4 ? 12 : 15}" font-weight="900" fill="currentColor">${esc(st.label)}</text></g></svg>`;
}

// ------------------------------------------------------------------ celebrations (never block the page underneath)
const COLS = [...Object.values(LINE), '#ffc43a'];
function confetti(n = 22) {
  let s = Date.now() % 2147483647 || 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  return `<div class="confetti" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i style="left:${(r() * 100).toFixed(1)}%;background:${COLS[i % COLS.length]};--dx:${Math.round(r() * 160 - 80)}px;--rot:${Math.round(r() * 720 - 360)}deg;animation-delay:${(r() * 0.25).toFixed(2)}s;${i % 3 ? '' : 'border-radius:50%;'}"></i>`).join('')}</div>`;
}
const cq = []; let showing = false;
export function celebrate(item) { cq.push(item); if (!showing) nextCelebration(); }
function nextCelebration() {
  const it = cq.shift(); if (!it) { showing = false; return; }
  showing = true;
  const el = document.createElement('div'); el.className = 'celebrate'; el.setAttribute('role', 'status');
  el.innerHTML = `<div class="cel-card">${it.art || ''}<div><b>${esc(it.title)}</b><span>${esc(it.sub || '')}</span></div></div>${it.confetti === false ? '' : confetti()}`;
  document.body.appendChild(el);
  try { it.sound && it.sound(); } catch (e) { }
  setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.remove(); nextCelebration(); }, 320); }, it.ms || 2400);
}
export const burst = () => { const el = document.createElement('div'); el.className = 'celebrate bare'; el.innerHTML = confetti(28); document.body.appendChild(el); setTimeout(() => el.remove(), 1800); };

// XP floats up from the top bar each time it is earned
function floatXP(n) {
  const box = $('#xpbox'); if (!box) return;
  const f = document.createElement('span'); f.className = 'xpfloat'; f.textContent = '+' + n; box.appendChild(f);
  setTimeout(() => f.remove(), 900);
}

// ------------------------------------------------------------------ checks after every save
let busy = false;
function check() {
  if (busy || !D.vocab.length) return;
  busy = true;
  try {
    const d = dayRec(); let changed = false;
    if (!d.qs) { d.qs = pickQuests(); changed = true; }
    d.q = d.q || [];
    for (const q of questsToday()) if (q.done && !d.q.includes(q.id)) {
      d.q.push(q.id); d.xp += QUEST_XP; changed = true;
      celebrate({ title: 'Ticket punched', sub: `${q.t} · +${QUEST_XP} XP`, art: '<div class="cel-punch" aria-hidden="true"></div>', sound: () => sfx.punch(), confetti: false, ms: 1800 });
    }
    S.stamps = S.stamps || {};
    const c = counts(); let n = 0;
    for (const st of allStamps()) {
      if (S.stamps[st.id] || !st.test(c)) continue;
      S.stamps[st.id] = dayKey(); changed = true;
      if (n++ < 3) celebrate({ title: 'Stamp: ' + st.name, sub: st.desc, art: stampSVG(st), sound: () => { sfx.stamp(); setTimeout(() => sfx.depart(), 250); } });
    }
    if (n > 3) celebrate({ title: `${n - 3} more stamps`, sub: 'See them all in your stamp book', confetti: false });
    if (changed) save();
  } finally { busy = false; }
}
export function initFun() {
  hooks.xp = floatXP;
  onChange(check);
  check();
}
