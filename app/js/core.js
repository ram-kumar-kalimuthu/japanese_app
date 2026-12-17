// Core: data, the one learning record per item, SRS, speech, rendering helpers.
// Every module reads words, kanji and sentences from the same tables built by tools/build.py,
// and writes results into the same per-item record, so a word learned in a game counts in flashcards.

export const nav = { gen: 0 };
export const alive = () => { const g = nav.gen; return () => g === nav.gen; };
export const D = { vocab: [], byId: new Map(), kanji: [], kByChar: new Map(), lv: {}, meta: {}, sent: new Map(), grammar: new Map() };
export const LEVELS = [5, 4, 3, 2];
export const LINE = { 5: '#ec4a33', 4: '#13945f', 3: '#2f74e6', 2: '#8f4fe0' }; // the same as --l5 … --l2 in css/look.css

// ------------------------------------------------------------------ utils
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const sample = (a, n) => shuffle(a).slice(0, n);
export const today = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); };
export const dayKey = (n = today()) => new Date(n * 86400000).toISOString().slice(0, 10); // n is already local-shifted
export const kata2hira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const KRE = /[㐀-鿿々]/;
export const hasKanji = s => KRE.test(s);

// ------------------------------------------------------------------ data
async function fetchJSON(url, onBytes) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + ' ' + res.status);
  if (!res.body || !onBytes) return res.json();
  const reader = res.body.getReader(); const chunks = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); n += value.length; onBytes(n); }
  const all = new Uint8Array(n); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  return JSON.parse(new TextDecoder().decode(all));
}
export async function loadData(progress) {
  const meta = await fetchJSON('data/meta.json');
  const lvs = LEVELS.filter(l => meta.content['N' + l]);
  const files = ['vocab.json', 'kanji.json', ...lvs.map(l => `n${l}.json`)];
  const total = files.reduce((a, f) => a + (meta.files?.[f] || 200000), 0);
  const parts = {};
  const track = name => n => { parts[name] = n; progress(Math.min(98, Math.round(Object.values(parts).reduce((a, b) => a + b, 0) / total * 100))); };
  const [vocab, kanji, ...lv] = await Promise.all(files.map(f => fetchJSON('data/' + f, track(f))));
  D.vocab = vocab; D.kanji = kanji; D.meta = meta; D.lv = {};
  lvs.forEach((l, i) => { D.lv[l] = lv[i]; });
  for (const v of vocab) D.byId.set(v.id, v);
  for (const k of kanji) D.kByChar.set(k.c, k);
  for (const c of lv) { for (const s of c.sentences) D.sent.set(s.id, s); for (const g of c.grammar) D.grammar.set(g.id, g); }
  if (migrateIds(S)) persist();
}
export const wordsAt = lv => D.vocab.filter(v => v.lv === lv);
export const kanjiAt = lv => D.kanji.filter(k => k.lv === lv);
export const content = lv => D.lv[lv] || null;

// ------------------------------------------------------------------ store (one record per item)
const KEY = 'kotobaline.v1';
const blank = () => ({ v: 1, items: {}, days: {}, gram: {}, stories: {}, settings: { level: 5, furi: 'auto', newPerDay: 10, rate: 0.9, voice: '', showEn: true, retention: 0.9, sound: true }, updated: 0 });
export let S = blank();
try { const raw = localStorage.getItem(KEY); if (raw) S = Object.assign(blank(), JSON.parse(raw)); S.settings = Object.assign(blank().settings, S.settings); } catch (e) { /* storage unavailable: progress lasts this visit only */ }
const listeners = new Set();
export const onChange = f => listeners.add(f);
let saveT = 0;
export function save() {
  S.updated = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { }
  clearTimeout(saveT); saveT = setTimeout(() => sync.push(), 2500);
  listeners.forEach(f => f());
}
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };
export function replaceStore(obj) { S = Object.assign(blank(), obj); S.settings = Object.assign(blank().settings, obj.settings || {}); migrateIds(S); save(); }
// A word renamed or merged in a data update keeps its progress: meta.idmap maps old ids to current ones.
export function migrateIds(st) {
  let n = 0;
  for (const [old, cur] of Object.entries(D.meta.idmap || {})) {
    const r = st.items[old]; if (!r) continue;
    const c = st.items[cur]; if (!c || (r.t || 0) > (c.t || 0)) st.items[cur] = r;
    delete st.items[old]; n++;
  }
  return n;
}
export function mergeStores(a, b) { // per-item: keep the record touched last; days: keep the larger counts
  const out = Object.assign(blank(), a, { items: { ...a.items }, days: { ...a.days }, gram: { ...a.gram }, stories: { ...a.stories } });
  for (const [k, v] of Object.entries(b.items || {})) if (!out.items[k] || (v.t || 0) > (out.items[k].t || 0)) out.items[k] = v;
  for (const [k, v] of Object.entries(b.days || {})) { const o = out.days[k] || {}; out.days[k] = { xp: Math.max(o.xp || 0, v.xp || 0), rev: Math.max(o.rev || 0, v.rev || 0), nw: Math.max(o.nw || 0, v.nw || 0) }; }
  for (const key of ['gram', 'stories']) for (const [k, v] of Object.entries(b[key] || {})) if (!out[key][k] || (v.t || 0) > (out[key][k].t || 0)) out[key][k] = v;
  out.stamps = { ...(b.stamps || {}), ...(a.stamps || {}) };
  if ((b.updated || 0) > (a.updated || 0)) out.settings = Object.assign(blank().settings, b.settings);
  out.updated = Math.max(a.updated || 0, b.updated || 0);
  return out;
}
// Optional cloud copy through the artifact's private per-person store; the page works fully without it.
export const sync = {
  doc: null, busy: false, again: false, state: 'local',
  async init() {
    try {
      const use = window.claude?.use; if (!use) return;
      const [db, user] = await Promise.all([use('db'), use('user')]);
      if (!db || !user) return;
      const id = await user.id(); if (!id) return;
      this.doc = db.collection('data/users/' + id).doc('progress');
      const snap = await Promise.race([this.doc.get(), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 10000))]);
      const remote = snap && (typeof snap.data === 'function' ? snap.data() : snap);
      if (remote && remote.v) { S = mergeStores(S, remote); migrateIds(S); persist(); listeners.forEach(f => f()); }
      this.state = 'synced'; await this.push();
    } catch (e) { this.doc = null; this.state = 'local'; }
  },
  async push() {
    if (!this.doc) return;
    if (this.busy) { this.again = true; return; }
    this.busy = true;
    try { await this.doc.set(JSON.parse(JSON.stringify(S))); this.state = 'synced'; } catch (e) { this.state = 'error'; }
    this.busy = false;
    if (this.again) { this.again = false; this.push(); }
  }
};

// ------------------------------------------------------------------ SRS: FSRS-6, day granularity
// The Free Spaced Repetition Scheduler (open-spaced-repetition, MIT) with its published default weights.
// Each item keeps a memory stability (st, in days), a difficulty (df, 1-10) and its last review day (lr);
// the next review is set for when the chance of recall falls to the desired retention (default 90%).
const FW = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
const DECAY = FW[20], FACTOR = 0.9 ** (-1 / DECAY) - 1;
const clampD = x => Math.min(10, Math.max(1, x));
const initD = G => clampD(FW[4] - Math.exp(FW[5] * (G - 1)) + 1);
export const recallChance = (days, st) => (1 + FACTOR * days / st) ** -DECAY;
function nextS(r, G, el) {
  if (el === 0) { const inc = Math.exp(FW[17] * (G - 3 + FW[18])) * r.st ** -FW[19]; return r.st * (G >= 3 ? Math.max(1, inc) : inc); } // same-day review
  const R = recallChance(el, r.st);
  if (G === 1) return Math.min(r.st, FW[11] * r.df ** -FW[12] * ((r.st + 1) ** FW[13] - 1) * Math.exp(FW[14] * (1 - R)));
  return r.st * (1 + Math.exp(FW[8]) * (11 - r.df) * r.st ** -FW[9] * (Math.exp(FW[10] * (1 - R)) - 1) * (G === 2 ? FW[15] : 1) * (G === 4 ? FW[16] : 1));
}
const nextD = (d, G) => clampD(FW[7] * initD(4) + (1 - FW[7]) * (d - FW[6] * (G - 3) * (10 - d) / 9));
const daysFor = st => Math.min(3650, Math.max(1, Math.round(st / FACTOR * ((S.settings.retention || 0.9) ** (-1 / DECAY) - 1))));
function fromSM2(r) { r.st = Math.max(0.5, r.i || 1); r.df = clampD(5 + (2.5 - (r.e || 2.5)) * 4); r.lr = (r.d ?? today()) - (r.i || 0); } // records from the earlier scheduler
// What each grade (0 again, 1 hard, 2 good, 3 easy) would do: [stability, difficulty, days until the next review]
function plan(r, t0) {
  if (r && r.r && r.st == null) fromSM2(r);
  const out = [0, 1, 2, 3].map(g => {
    const G = g + 1; let st, df;
    if (!r || r.st == null) { st = FW[G - 1]; df = initD(G); }
    else { st = nextS(r, G, Math.max(0, t0 - (r.lr ?? t0))); df = nextD(r.df, G); }
    st = Math.max(0.1, st);
    return [st, df, g === 0 ? 0 : daysFor(st)];
  });
  out[2][2] = Math.max(out[2][2], out[1][2]); out[3][2] = Math.max(out[3][2], out[2][2] + 1); // keep Hard <= Good < Easy
  return out;
}
export const predict = id => plan(S.items[id], today()).map(x => x[2]);
export const rec = id => S.items[id];
export function status(id) { const r = S.items[id]; if (!r || !r.r) return r && r.s ? 1 : 0; return r.i >= 21 ? 3 : 2; } // 0 new,1 seen,2 learning,3 mature
export const isDue = id => { const r = S.items[id]; return !!(r && r.r && r.d <= today()); };
function day() { const k = dayKey(); return S.days[k] || (S.days[k] = { xp: 0, rev: 0, nw: 0 }); }
export const dayRec = () => day();
export const hooks = { xp: null };
export function addXP(n) { day().xp += n; if (n > 0 && hooks.xp) hooks.xp(n); }
export function bump(key, n = 1) { const d = day(); d[key] = (d[key] || 0) + n; } // per-day counters for quests: gm games, dr drills, st stories, sp spoken, gr grammar reviews
export const todayStats = () => S.days[dayKey()] || { xp: 0, rev: 0, nw: 0 };
export const totalXP = () => Object.values(S.days).reduce((a, d) => a + (d.xp || 0), 0);
// Returns the new interval in days (0 = see again this session). Grammar points ('g:' ids) don't use the daily new-word allowance.
export function review(id, grade) {
  const t0 = today();
  const r = S.items[id] || (S.items[id] = { i: 0, d: t0, r: 0, l: 0, s: 0, c: 0 });
  const [st, df, iv] = plan(r, t0)[grade]; const wasNew = !r.r;
  r.st = st; r.df = df; r.lr = t0; r.s++; if (grade > 0) r.c++;
  if (wasNew) { if (grade > 0) { r.r = 1; if (!id.startsWith('g:')) day().nw++; } }
  else { if (!id.startsWith('g:')) day().rev++; if (grade === 0) r.l++; }
  r.i = iv; r.d = t0 + iv; r.t = Date.now();
  addXP(grade === 0 ? 1 : 3); save();
  return r.i;
}
// A game answer: counts as exposure; for a card that is due it counts as a review, and a miss on a known card brings it back.
export function practice(id, ok) {
  const r = S.items[id];
  if (r && r.r) { if (isDue(id)) return review(id, ok ? 2 : 0); if (!ok) { r.d = today(); r.l++; } }
  else { const n = S.items[id] || (S.items[id] = { i: 0, d: today(), r: 0, l: 0, s: 0, c: 0 }); n.s++; if (ok) n.c++; }
  S.items[id].t = Date.now(); addXP(ok ? 2 : 0); save();
}
export function queue(ids) { // due first (least likely to be recalled first), then new up to today's allowance
  const t = today();
  const due = ids.filter(id => { const r = S.items[id]; return r && r.r && r.d <= t; })
    .sort((a, b) => { const A = S.items[a], B = S.items[b]; return (A.st ? recallChance(t - (A.lr ?? t), A.st) : 0) - (B.st ? recallChance(t - (B.lr ?? t), B.st) : 0) || A.d - B.d; });
  const left = Math.max(0, S.settings.newPerDay - todayStats().nw);
  const fresh = ids.filter(id => { const r = S.items[id]; return !r || !r.r; }).slice(0, left);
  return { due, fresh };
}
export const dueOn = (ids, d) => ids.filter(id => { const r = S.items[id]; return r && r.r && r.d <= d; }).length;
export function streak() {
  let n = 0, d = today(); if (!(S.days[dayKey(d)]?.xp > 0)) d--;
  while (S.days[dayKey(d)]?.xp > 0) { n++; d--; }
  return n;
}

// ------------------------------------------------------------------ speech
export const tts = {
  voices: [], ok: 'speechSynthesis' in window,
  load() {
    if (!this.ok) return;
    const pick = () => { this.voices = speechSynthesis.getVoices().filter(v => /^ja/i.test(v.lang)); };
    pick(); speechSynthesis.onvoiceschanged = pick;
  },
  voice(alt) {
    const vs = this.voices; if (!vs.length) return null;
    const chosen = vs.find(v => v.name === S.settings.voice);
    const rank = v => (/google|nanami|kyoko|o-ren|haruka|ayumi/i.test(v.name) ? 0 : 1) + (v.localService ? 0 : 0.5);
    const sorted = vs.slice().sort((a, b) => rank(a) - rank(b));
    if (alt) return sorted.find(v => v !== (chosen || sorted[0])) || null;
    return chosen || sorted[0];
  },
  speak(text, { alt = false, rate } = {}) {
    if (!this.ok) { toast('This browser has no speech output.'); return Promise.resolve(); }
    return new Promise(res => {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text); u.lang = 'ja-JP';
      const v = this.voice(alt); if (v) u.voice = v; else if (!this.warned) { this.warned = 1; toast('No Japanese voice found on this device; audio may sound wrong.'); }
      u.rate = rate || S.settings.rate; if (alt && !this.voice(true)) u.pitch = 0.7;
      let done = false; const fin = () => { if (!done) { done = true; clearTimeout(guard); res(); } };
      const guard = setTimeout(fin, 1500 + text.length * 260 / (u.rate || 1)); // some engines never fire onend
      u.onend = u.onerror = fin; speechSynthesis.speak(u);
    });
  },
  stop() { if (this.ok) speechSynthesis.cancel(); }
};
// Speech to text: the host's dictation where offered, else the browser's own recognizer, else none (self-check).
export const stt = {
  dict: null, kind: 'none',
  init() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) this.kind = 'browser';
    window.claude?.use?.('dictation').then(d => { if (d) { this.dict = d; this.kind = 'dictation'; } }).catch(() => { });
  },
  // must be called straight from a click
  listen({ onPartial, onDone, onError }) {
    if (this.dict) {
      const d = this.dict; let text = '';
      this.cb = { onPartial, onDone, onError, add: t => { text += t; } , get: () => text };
      if (!this.wired) {
        this.wired = true;
        d.onPartial(({ text: t }) => this.cb.onPartial && this.cb.onPartial(this.cb.get() + t));
        d.onFinal(({ text: t }) => { this.cb.add(t); this.cb.onPartial && this.cb.onPartial(this.cb.get()); });
        d.onState(({ state, reason }) => { if (state === 'idle') this.cb.onDone(this.cb.get(), reason); });
      }
      d.start().catch(e => onError(e && (e.code || e.message) || 'failed'));
      return () => d.stop();
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { onError('unsupported'); return () => { }; }
    const r = new SR(); r.lang = 'ja-JP'; r.interimResults = true; r.maxAlternatives = 3;
    let best = '';
    r.onresult = e => { best = [...e.results].map(x => x[0].transcript).join(''); onPartial && onPartial(best); };
    r.onerror = e => onError(e.error);
    r.onend = () => onDone(best);
    try { r.start(); } catch (e) { onError('failed'); }
    return () => r.stop();
  }
};
// Compare what was heard with a sentence: each token may be heard as its kanji form or its reading.
export function scoreSpeech(toks, heard) {
  const h = kata2hira(heard.replace(/[\s、。？！?!,.「」]/g, ''));
  let pos = 0; const marks = [];
  const units = [];
  for (const t of toks) {
    if (typeof t === 'string') { for (const ch of t.replace(/[\s、。？！?!「」…　]/g, '')) units.push({ show: ch, forms: [ch, ...(ch === 'は' ? ['わ'] : ch === 'へ' ? ['え'] : ch === 'を' ? ['お'] : [])] }); }
    else { const s = t.p.map(p => p[0]).join(''); const r = t.p.map(p => p[1] || p[0]).join(''); units.push({ show: s, forms: [s, kata2hira(r), kata2hira(s)] }); }
  }
  let hit = 0;
  for (const u of units) {
    let found = -1, len = 0;
    for (const f of u.forms) { const i = h.indexOf(kata2hira(f), pos); if (i >= 0 && i - pos <= 4 && (found < 0 || i < found)) { found = i; len = f.length; } }
    if (found >= 0) { hit++; pos = found + len; marks.push([u.show, 1]); } else marks.push([u.show, 0]);
  }
  return { score: units.length ? hit / units.length : 0, marks };
}

// ------------------------------------------------------------------ rendering
// Furigana: 'all', 'off', or 'auto' = hide only over kanji from levels easier than the one being studied.
export function showRuby(base) {
  const m = S.settings.furi; if (m === 'all') return true; if (m === 'off') return false;
  const lv = S.settings.level;
  for (const ch of base) if (KRE.test(ch)) { const k = D.kByChar.get(ch); if (!k || k.lv <= lv) return true; }
  return false;
}
export function ruby(base, reading, force) {
  if (!reading || !hasKanji(base)) return esc(base);
  return (force || showRuby(base)) ? `<ruby>${esc(base)}<rt>${esc(reading)}</rt></ruby>` : esc(base);
}
export function tokensHTML(toks, { blankAt = -1, plain = false } = {}) {
  let bi = -1;
  return toks.map(t => {
    if (typeof t === 'string') return esc(t);
    if (t.b) { bi++; if (bi === blankAt) return `<span class="blank" data-blank>？</span>`; if (t.t) return tokensHTML(t.t, { plain }); }
    const inner = t.p.map(([s, r]) => ruby(s, r)).join('');
    return t.w && !plain ? `<span class="w" data-w="${esc(t.w)}">${inner}</span>` : inner;
  }).join('');
}
export function wordHTML(v, force) { // a vocab entry's written form with ruby over its kanji
  const e = v.e; if (!hasKanji(e)) return esc(e);
  // split leading/trailing kana the same way the build does
  let a = 0; while (a < e.length && !KRE.test(e[a]) && e[a] === v.r[a]) a++;
  let b = 0; while (b < e.length - a && !KRE.test(e[e.length - 1 - b]) && e[e.length - 1 - b] === v.r[v.r.length - 1 - b]) b++;
  return esc(e.slice(0, a)) + ruby(e.slice(a, e.length - b), v.r.slice(a, v.r.length - b), force || v.xk) + esc(e.slice(e.length - b));
}
export const clean = s => s.replace(/^～|～$/g, '');
export const gTitle = g => tokensHTML(g.ti || [g.title], { plain: true });
export const speakWord = v => tts.speak(clean(v.r));
export const lvPill = lv => lv > 1 ? `<span class="pill lvl n${lv}">N${lv}</span>` : '<span class="pill">Extra</span>';
export const PLAY = `<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M4 9v6h4l5 4V5L8 9z"/></svg>`;
export const playBtn = (attr, label = 'Play audio') => `<button class="iconbtn" ${attr} aria-label="${label}">${PLAY}</button>`;

let toastT = 0;
export function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

// The word popup: the same entry wherever a word is tapped.
export function wordPop(id) {
  const v = D.byId.get(id); if (!v) return;
  const pop = $('#pop'); const st = status(id);
  const exs = (v.ex || []).slice(0, 2).map(sid => D.sent.get(sid)).filter(Boolean);
  pop.innerHTML = `<button class="iconbtn x" data-close aria-label="Close">✕</button>
    <div class="row">${lvPill(v.lv)} <span class="pill">${['New', 'Seen', 'Learning', 'Known'][st]}</span></div>
    <div class="row" style="margin-top:8px"><span class="jpw">${wordHTML(v, true)}</span>${playBtn('data-say')}</div>
    <div class="mute">${esc(v.r)}${v.ralt ? ' · ' + v.ralt.map(esc).join(' · ') : ''}${v.alt?.length ? ' · also written ' + v.alt.map(esc).join(', ') : ''}</div>
    <p style="margin-top:6px">${esc(v.m)}${v.suru ? ' <span class="mute">(+ する)</span>' : ''}</p>
    ${exs.map(s => `<p class="jp" style="margin:4px 0">${tokensHTML(s.t, { plain: true })}<br><span class="en">${esc(s.en)}</span></p>`).join('')}
    <div class="row">${[...new Set([...v.e].filter(c => D.kByChar.has(c)))].map(c => `<a class="btn small" href="#kanji-${c.codePointAt(0).toString(16)}">${esc(c)}</a>`).join('')}
    <a class="btn small" href="#words" data-q="${esc(v.e)}">Dictionary</a></div>`;
  pop.hidden = false;
  pop.querySelector('[data-say]').onclick = () => speakWord(v);
  pop.querySelector('[data-close]').onclick = () => { pop.hidden = true; };
  pop.querySelector('[data-q]').onclick = () => { sessionStorage.setItem('kl.q', v.e); pop.hidden = true; };
  pop.querySelectorAll('a[href^="#kanji"]').forEach(a => a.onclick = () => { pop.hidden = true; });
}
document.addEventListener('click', e => {
  const w = e.target.closest('[data-w]');
  if (w && !e.target.closest('.card,.opt,.chip,.tilebtn')) { wordPop(w.dataset.w); return; }
  if (!e.target.closest('#pop')) $('#pop').hidden = true;
});

// Distractors that can't also be right: different reading, different spelling, no shared meaning.
export function confusable(a, b) {
  if (a.id === b.id || a.r === b.r || a.e === b.e) return true;
  if ((a.alt || []).includes(b.e) || (b.alt || []).includes(a.e)) return true;
  return a.g.some(x => b.g.includes(x));
}
export function distractors(v, pool, n) {
  const same = pool.filter(x => !confusable(v, x) && !!x.verb === !!v.verb && !x.affix);
  const rest = pool.filter(x => !confusable(v, x) && !x.affix);
  const out = sample(same, n); if (out.length < n) out.push(...sample(rest.filter(x => !out.includes(x)), n - out.length));
  return out;
}
export const gloss = v => v.m.split(/;|, (?![^(]*\))/)[0].trim();
