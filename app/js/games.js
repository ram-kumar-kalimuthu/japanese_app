import { alive, D, S, $, $$, esc, wordsAt, content, status, practice, tts, speakWord, wordHTML, tokensHTML, sample, shuffle, gloss, distractors, confusable, hasKanji, clean, addXP, save, gTitle, bump, todayStats, kata2hira } from './core.js';
import { sfx } from './sfx.js';
import { burst } from './fun.js';
import { readingMatches, kanaPreview, vowelOf } from './study.js';

const view = () => $('#view');
const G = [
  ['match', 'Word Match', 'Pair six words with their meanings against the clock.', '<svg viewBox="0 0 72 72"><rect class="ico" x="6" y="10" width="26" height="22" rx="6"/><rect class="ico" x="40" y="10" width="26" height="22" rx="6"/><rect class="ico" x="6" y="40" width="26" height="22" rx="6"/><rect x="40" y="40" width="26" height="22" rx="6" style="fill:var(--line)"/><text x="19" y="27" text-anchor="middle" font-size="14" font-weight="700" style="fill:var(--lineink)">海</text><text x="53" y="55" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">sea</text></svg>'],
  ['speed', 'Speed Quiz', '60 seconds. Build a combo for bonus points.', '<svg viewBox="0 0 72 72"><circle class="ico" cx="36" cy="40" r="26"/><path class="ico" d="M36 40V24M30 8h12"/><path d="M36 40 50 30" stroke="var(--line)" stroke-width="5" stroke-linecap="round"/></svg>'],
  ['listen', 'Sound Catch', 'Hear a word, catch the right one.', '<svg viewBox="0 0 72 72"><path class="ico" d="M10 28v16h10l14 12V16L20 28z"/><path class="ico" d="M44 26a14 14 0 0 1 0 20M50 18a24 24 0 0 1 0 36"/></svg>'],
  ['twins', 'Sound Twins', 'おばさん or おばあさん? Train your ear for short and long sounds.', '<svg viewBox="0 0 72 72"><rect class="ico" x="4" y="12" width="30" height="48" rx="9"/><rect class="ico" x="38" y="12" width="30" height="48" rx="9"/><text x="19" y="37" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--lineink)">こ</text><text x="53" y="37" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--lineink)">こう</text><rect x="14" y="45" width="10" height="5" rx="2.5" style="fill:var(--line)"/><rect x="44" y="45" width="18" height="5" rx="2.5" style="fill:var(--line)"/></svg>'],
  ['hear', 'Hear & Type', 'Hear a word and type it: the hardest, and best, kind of recall.', '<svg viewBox="0 0 72 72"><path class="ico" d="M6 22v14h9l12 10V12L15 22z"/><rect class="ico" x="30" y="38" width="38" height="24" rx="7"/><path d="M38 50h14" stroke="var(--line)" stroke-width="4" stroke-linecap="round"/><path d="M58 44v12" stroke="var(--lineink)" stroke-width="2.5" stroke-linecap="round"/></svg>'],
  ['particle', 'Particle Pop', 'Pick the missing particle in real sentences.', '<svg viewBox="0 0 72 72"><rect class="ico" x="4" y="22" width="64" height="28" rx="10"/><rect x="28" y="28" width="18" height="16" rx="4" style="fill:var(--line)"/><text x="37" y="41" text-anchor="middle" font-size="13" font-weight="700" fill="#fff">は</text></svg>'],
  ['build', 'Sentence Builder', 'Put the pieces in Japanese order.', '<svg viewBox="0 0 72 72"><rect class="ico" x="4" y="14" width="20" height="16" rx="4"/><rect class="ico" x="28" y="14" width="16" height="16" rx="4"/><rect class="ico" x="48" y="14" width="20" height="16" rx="4"/><rect x="4" y="42" width="64" height="16" rx="5" style="fill:var(--line)"/></svg>']];

// Words for games: ones you've met first, topped up with new words that appear in sentences, then the rest.
function pool(n) {
  const ws = wordsAt(S.settings.level).filter(v => !v.affix && v.e.length <= 8);
  const seen = ws.filter(v => status(v.id) >= 1), fresh = ws.filter(v => status(v.id) === 0);
  const pref = fresh.filter(v => v.ex), other = fresh.filter(v => !v.ex);
  const out = sample(seen, Math.ceil(n * 0.7));
  for (const src of [pref, other, seen]) for (const v of shuffle(src)) { if (out.length >= n) break; if (!out.includes(v) && !out.some(o => o.e === v.e || o.r === v.r)) out.push(v); }
  return out.slice(0, n);
}
const sentences = () => (content(S.settings.level) || content(5)).sentences;
// Number keys pick an option on a keyboard; the listener goes away with the question or the page.
function onKeys(f) {
  const ok_ = alive();
  const h = e => { if (!ok_()) return off(); if (e.target.closest('input,textarea,select') || e.metaKey || e.ctrlKey || e.altKey) return; f(e); };
  const off = () => document.removeEventListener('keydown', h);
  document.addEventListener('keydown', h); return off;
}
const pickKeys = (sel, pick) => onKeys(e => { const n = +e.key; const bs = $$(sel); if (n >= 1 && n <= bs.length && !bs[n - 1].disabled) { e.preventDefault(); pick(bs[n - 1]); } });
const keyTag = k => `<span class="key" aria-hidden="true">${k}</span>`;
const SPK = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>';

function stars(n) { return `<div class="stars">${[0, 1, 2].map(i => `<svg viewBox="0 0 24 24" class="${i < n ? 'lit' : ''}" style="--d:${i * 0.12}s"><path d="M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 17.8 5.7 21.5l1.6-7.2L2 9.6 9 9z" fill="${i < n ? 'var(--sun)' : 'var(--edge)'}"/></svg>`).join('')}</div>`; }
let xpStart = 0;
function result(title, big, line, n, again) {
  addXP(5 * n); bump('gm'); save();
  const xp = todayStats().xp - xpStart;
  view().innerHTML = `<section class="band result"><h1>${esc(title)}</h1>${stars(n)}<div class="big" style="margin-top:10px">${big}</div><p>${line}</p>
    <p class="xpline">+${xp} XP</p>
    <div class="row" style="justify-content:center"><button class="btn go" id="again">Play again</button><a class="btn" href="#games">All games</a></div></section>`;
  $('#again').onclick = () => { xpStart = todayStats().xp; again(); };
  if (n === 3) { burst(); sfx.depart(); } else sfx.chime();
}
const best = (k, v) => { const key = 'best:' + k + ':' + S.settings.level; const b = S.items[key]?.v || 0; if (v > b) { S.items[key] = { v, t: Date.now() }; save(); return true; } return false; };
export const head = (title, i, n, right) => `<div class="progressline"><span>${esc(title)} ${i + 1} / ${n}</span><div class="meter"><i style="width:${i / n * 100}%"></i></div><span>${right} ✓</span></div>`;

export function viewGames(arg) {
  const f = { match, speed, listen, twins, hear, particle, build }[arg];
  xpStart = todayStats().xp;
  if (f) return f();
  const lv = S.settings.level;
  view().innerHTML = `<section class="band"><h1>Games · N${lv}</h1>
    <p class="mute">Games use the same words as your flashcards. A right answer on a card that's due counts as its review; a miss on a known word brings it back tomorrow.</p>
    <div class="grid games" style="margin-top:14px">${G.map(([k, n, d, ic]) => (k === 'particle' && lv <= 3 ? [k, 'Grammar Pop', 'Pick the missing grammar form in real sentences.', ic] : [k, n, d, ic])).map(([k, n, d, ic]) => { const b = S.items['best:' + k + ':' + lv]; return `<a class="gamecard" href="#games-${k}">${ic}<div><b>${n}</b><span class="small mute">${d}</span>${b ? `<div class="best small">Best <b>${b.v}</b></div>` : ''}</div></a>`; }).join('')}</div></section>`;
}

// ------------------------------------------------------------------ Word Match
function match() {
  const words = pool(6); const t0 = Date.now(); let sel = null, miss = 0, left = words.length; const missed = new Set();
  const tiles = shuffle([...words.map(v => ({ v, side: 'jp' })), ...words.map(v => ({ v, side: 'en' }))]);
  view().innerHTML = `<section class="band stage"><div class="hud"><span>Word Match</span><span id="tm">0.0s</span><span class="combo" id="ms">0 misses</span></div>
    <div class="board">${tiles.map((t, i) => `<button class="tilebtn ${t.side === 'jp' ? 'jp' : ''}" data-i="${i}">${t.side === 'jp' ? esc(t.v.e) : esc(gloss(t.v))}</button>`).join('')}</div></section>`;
  const tm = setInterval(() => { const el = $('#tm'); if (el) el.textContent = ((Date.now() - t0) / 1000).toFixed(1) + 's'; }, 100);
  $$('.tilebtn').forEach(b => b.onclick = () => {
    const t = tiles[+b.dataset.i];
    if (!sel) { sel = { b, t }; b.classList.add('sel'); sfx.tap(); if (t.side === 'jp') speakWord(t.v); return; }
    if (sel.b === b) { b.classList.remove('sel'); sel = null; return; }
    if (sel.t.side === t.side) { sel.b.classList.remove('sel'); sel = { b, t }; b.classList.add('sel'); sfx.tap(); if (t.side === 'jp') speakWord(t.v); return; }
    if (sel.t.v.id === t.v.id) {
      sel.b.classList.add('done'); b.classList.add('done'); left--; sfx.ok();
      practice(t.v.id, !missed.has(t.v.id)); if (t.side === 'jp') speakWord(t.v);
      sel = null;
      if (!left) { clearInterval(tm); const s = (Date.now() - t0) / 1000; const sc = Math.max(0, Math.round(600 - s * 8 - miss * 40)); const nb = best('match', sc);
        setTimeout(() => result('All matched', s.toFixed(1) + 's', `${miss} miss${miss === 1 ? '' : 'es'} · ${sc} points${nb ? ' · new best' : ''}. ${words.map(v => esc(v.e)).join('、')}`, miss === 0 && s < 25 ? 3 : miss <= 2 ? 2 : 1, match), 350); }
    } else {
      miss++; missed.add(t.v.id); missed.add(sel.t.v.id); $('#ms').textContent = miss + ' miss' + (miss === 1 ? '' : 'es'); sfx.bad();
      const a = sel.b; a.classList.add('no'); b.classList.add('no'); setTimeout(() => { a.classList.remove('no', 'sel'); b.classList.remove('no'); }, 350); sel = null;
    }
  });
  return () => clearInterval(tm);
}

// ------------------------------------------------------------------ Speed Quiz
function speed() {
  const all = wordsAt(S.settings.level).filter(v => !v.affix);
  const words = pool(40); let i = 0, score = 0, combo = 0, top = 0, right = 0, wrong = 0, end = Date.now() + 60000, live = true, off = () => { }; const ok_ = alive();
  const tick = setInterval(() => { const s = Math.max(0, Math.ceil((end - Date.now()) / 1000)); const el = $('#tl'); if (el) { el.textContent = s + 's'; el.classList.toggle('hurry', s <= 10); } if (s <= 0 && live) { live = false; done(); } }, 200);
  const done = () => { clearInterval(tick); off(); best('combo', top); const nb = best('speed', score); result('Time!', score, `${right} right, ${wrong} wrong · best combo ×${top}${nb ? ' · new best' : ''}`, right >= 20 ? 3 : right >= 12 ? 2 : 1, speed); };
  const ask = () => {
    if (!live || !ok_()) return;
    const v = words[i++ % words.length];
    const types = ['jp-en', 'en-jp']; if (hasKanji(v.e)) types.push('read');
    const type = types[Math.floor(Math.random() * types.length)];
    const ds = distractors(v, all, 3); const opts = shuffle([v, ...ds]);
    const q = type === 'en-jp' ? `<div class="face en">${esc(gloss(v))}</div>` : `<div class="face jp${v.e.length > 4 ? ' long' : ''}">${esc(v.e)}</div><div class="mute">${type === 'read' ? 'Reading?' : 'Meaning?'}</div>`;
    const lab = o => type === 'jp-en' ? esc(gloss(o)) : type === 'read' ? esc(clean(o.r)) : esc(o.e);
    const other = o => type === 'jp-en' ? esc(o.e) : type === 'read' ? esc(o.e) : esc(gloss(o)); // the other side, shown after a miss
    view().innerHTML = `<section class="band stage"><div class="hud"><span id="tl">${Math.max(0, Math.ceil((end - Date.now()) / 1000))}s</span><span>${score} pts</span><span class="combo${combo > 1 ? ' hot' : ''}">${combo > 1 ? '×' + Math.min(5, combo) + ' combo' : ''}</span></div>
      <div class="card qcard">${q}</div>
      <div class="opts">${opts.map((o, k) => `<button class="opt ${type === 'jp-en' ? '' : 'jp'}" data-id="${o.id}">${keyTag(k + 1)}${lab(o)}</button>`).join('')}</div></section>`;
    const pick = b => {
      if (b.disabled) return; off();
      const ok = b.dataset.id === v.id; $$('.opt').forEach(x => { x.disabled = true; if (x.dataset.id === v.id) x.classList.add('right'); });
      if (ok) { combo++; right++; top = Math.max(top, combo); score += 10 * Math.min(5, combo); sfx.combo(combo); }
      else {
        combo = 0; wrong++; b.classList.add('wrong'); sfx.bad();
        const pk = opts.find(o => o.id === b.dataset.id); b.insertAdjacentHTML('beforeend', `<small class="gl">${other(pk)}</small>`);
        $(`.opt[data-id="${v.id}"]`).insertAdjacentHTML('beforeend', `<small class="gl">${other(v)}</small>`);
      }
      practice(v.id, ok);
      setTimeout(ask, ok ? 350 : 1500);
    };
    $$('.opt').forEach(b => b.onclick = () => pick(b));
    off = pickKeys('.opt', pick);
  };
  ask();
  return () => { live = false; clearInterval(tick); off(); };
}

// ------------------------------------------------------------------ Sound Catch
function listen() {
  const all = wordsAt(S.settings.level).filter(v => !v.affix);
  const words = pool(10); let i = 0, right = 0; const ok_ = alive();
  const ask = () => {
    if (!ok_()) return;
    if (i >= words.length) { best('listen', right); return result('Sound Catch', `${right} / ${words.length}`, 'Words you missed are back in your review pile.', right >= 9 ? 3 : right >= 6 ? 2 : 1, listen); }
    const v = words[i]; const opts = shuffle([v, ...distractors(v, all, 3).filter(d => clean(d.r) !== clean(v.r))]);
    view().innerHTML = `<section class="band stage">${head('Sound Catch', i, words.length, right)}
      <button class="mic" id="play" aria-label="Play the word again">${SPK}</button><p class="mute">Tap to hear it again</p>
      <div class="opts">${opts.map((o, k) => `<button class="opt jp" data-id="${o.id}">${keyTag(k + 1)}${wordHTML(o)}</button>`).join('')}</div></section>`;
    const play = () => tts.speak(clean(v.r)); $('#play').onclick = play; play();
    let off = () => { };
    const pick = b => {
      if (b.disabled) return; off();
      const ok = b.dataset.id === v.id; if (ok) { right++; sfx.ok(); } else { b.classList.add('wrong'); sfx.bad(); b.insertAdjacentHTML('beforeend', `<small class="gl">${esc(clean(opts.find(o => o.id === b.dataset.id).r))} · ${esc(gloss(opts.find(o => o.id === b.dataset.id)))}</small>`); }
      $$('.opt').forEach(x => { x.disabled = true; if (x.dataset.id === v.id) { x.classList.add('right'); x.insertAdjacentHTML('beforeend', `<small class="gl">${esc(gloss(v))}</small>`); } });
      practice(v.id, ok); i++; setTimeout(ask, ok ? 900 : 2000);
    };
    $$('.opt').forEach(b => b.onclick = () => pick(b));
    off = pickKeys('.opt', pick);
  };
  ask();
}

// ------------------------------------------------------------------ Sound Twins
// Japanese tells words apart by sound length: おばさん (aunt) and おばあさん (grandmother), きて and きって, ビル and ビール.
// Pairs like these, heard in more than one voice and speed, train the ear (high-variability phonetic training).
// Two readings are twins when they match once long vowels, ー and small っ are taken out.
const LONGER = { a: 'あ', i: 'い', u: 'う', e: 'えい', o: 'おう' };
export function skeleton(r) {
  let out = '', pv = '';
  for (const ch of kata2hira(clean(r))) {
    if (ch === 'っ' || ch === 'ー') continue;
    if (pv && (LONGER[pv] || '').includes(ch)) continue;
    out += ch; pv = vowelOf(ch) || '';
  }
  return out;
}
let twinCache = null;
export function twinPairs(lv) { // pairs from words at this level or easier, reaching one level harder at a time until there are 10
  if (!twinCache) {
    const groups = new Map();
    for (const v of D.vocab) { if (v.affix || !v.r) continue; const k = skeleton(v.r); if (k.length < 2) continue; (groups.get(k) || groups.set(k, []).get(k)).push(v); }
    const seen = new Map();
    for (const ws of groups.values()) for (let a = 0; a < ws.length; a++) for (let b = a + 1; b < ws.length; b++) {
      const x = ws[a], y = ws[b]; const rx = kata2hira(clean(x.r)), ry = kata2hira(clean(y.r));
      if (rx === ry || confusable(x, y) || (x.ralt || []).some(r => kata2hira(r) === ry) || (y.ralt || []).some(r => kata2hira(r) === rx)) continue;
      const key = [rx, ry].sort().join('|'); const lvl = Math.min(x.lv, y.lv); // the harder word's level
      const old = seen.get(key); if (!old || lvl > old.lv) seen.set(key, { a: x, b: y, lv: lvl });
    }
    twinCache = [...seen.values()];
  }
  for (let l = lv; l >= 1; l--) { const mine = twinCache.filter(p => p.lv >= l); if (mine.length >= 10) return mine; }
  return twinCache;
}
function twins() {
  const pairs = sample(twinPairs(S.settings.level), 10); let i = 0, right = 0; const ok_ = alive();
  const voices = [[false, 0.85], [true, 0.95], [false, 1.05], [true, 0.8], [false, 0.95]];
  const ask = () => {
    if (!ok_()) return;
    if (i >= pairs.length) {
      const nb = best('twins', right); bump('tw');
      return result('Sound Twins', `${right} / ${pairs.length}`, `${nb ? 'New best. ' : ''}Long vowels and small っ change the word, so the ear has to catch them.`, right >= 9 ? 3 : right >= 7 ? 2 : 1, twins);
    }
    const p = pairs[i]; const pair = shuffle([p.a, p.b]); const v = pair[Math.floor(Math.random() * 2)];
    const [alt, rate] = voices[Math.floor(Math.random() * voices.length)];
    const say = (w, o = { alt, rate }) => tts.speak(clean(w.r), o);
    view().innerHTML = `<section class="band stage">${head('Sound Twins', i, pairs.length, right)}
      <button class="mic" id="play" aria-label="Play the word again">${SPK}</button><p class="mute">Which one did you hear?</p>
      <div class="opts twins">${pair.map((o, k) => `<button class="opt jp" data-id="${o.id}">${keyTag(k + 1)}<span class="tw">${esc(clean(o.r))}</span></button>`).join('')}</div>
      <div id="why" class="why" aria-live="polite"></div></section>`;
    $('#play').onclick = () => say(v); say(v);
    let off = () => { };
    const next = () => { off(); i++; ask(); };
    const pick = b => {
      if (b.disabled) return; off();
      const ok = b.dataset.id === v.id; if (ok) { right++; sfx.ok(); } else { b.classList.add('wrong'); sfx.bad(); }
      addXP(ok ? 2 : 0); save();
      $$('.opt').forEach(x => { x.disabled = true; const w = D.byId.get(x.dataset.id); if (x.dataset.id === v.id) x.classList.add('right'); x.insertAdjacentHTML('beforeend', `<small class="gl"><span class="jp">${wordHTML(w)}</span> · ${esc(gloss(w))}</small>`); });
      $('#why').innerHTML = `<div class="whybox"><button class="btn" id="both">▶ Hear both</button>${ok ? '' : '<button class="btn go" id="nx">Next →</button>'}</div>`;
      const both = async () => { for (const w of pair) { if (!ok_()) return; await say(w, { rate: 0.85 }); await new Promise(r => setTimeout(r, 300)); } };
      let auto = ok ? setTimeout(() => ok_() && next(), 1600) : 0;
      $('#both').onclick = () => { clearTimeout(auto); auto = 0; if (!$('#nx')) { $('#why .whybox').insertAdjacentHTML('beforeend', '<button class="btn go" id="nx">Next →</button>'); $('#nx').onclick = next; } both(); };
      if (!ok) { $('#nx').onclick = next; $('#nx').focus(); setTimeout(both, 500); }
    };
    $$('.opt').forEach(b => b.onclick = () => pick(b));
    off = pickKeys('.opt', pick);
  };
  ask();
}

// ------------------------------------------------------------------ Hear & Type
// Dictation: hear a word, type its reading. Typing from sound is recall, not recognition, and checks that you
// can hear every kana, long vowels and small っ included.
function hear() {
  const words = pool(10); let i = 0, right = 0; const ok_ = alive();
  const ask = () => {
    if (!ok_()) return;
    if (i >= words.length) { best('hear', right); return result('Hear & Type', `${right} / ${words.length}`, 'Missed words come back in your flashcards.', right >= 9 ? 3 : right >= 6 ? 2 : 1, hear); }
    const v = words[i];
    view().innerHTML = `<section class="band stage">${head('Hear & Type', i, words.length, right)}
      <div class="row" style="justify-content:center"><button class="mic" id="play" aria-label="Play the word again">${SPK}</button><button class="btn small" id="slow">Slowly</button></div>
      <form id="tform" class="typein" autocomplete="off"><input id="tin" lang="ja" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="romaji or kana" aria-label="What you heard"><button class="btn go">Check</button></form>
      <div class="preview jp" id="tprev" aria-live="polite"></div>
      <button class="btn small" id="idk" type="button">I don't know</button>
      <div id="why" class="why" aria-live="polite"></div></section>`;
    const play = (rate) => tts.speak(clean(v.r), rate ? { rate } : {}); $('#play').onclick = () => play(); $('#slow').onclick = () => play(0.6); play();
    const inp = $('#tin'); inp.focus();
    inp.oninput = () => { $('#tprev').textContent = kanaPreview(inp.value); };
    let answered = false;
    const check = (typed) => {
      if (answered) return; answered = true;
      const ok = typed != null && readingMatches(typed, v); if (ok) { right++; sfx.ok(); } else sfx.bad();
      practice(v.id, ok); inp.disabled = true; $('#idk').hidden = true;
      $('#why').innerHTML = `<div class="answer"><div class="verdict ${ok ? 'ok' : 'no'}">${ok ? '✓ Correct' : typed ? '✗ You typed <span class="jp">' + esc(kanaPreview(typed) || typed) + '</span>' : 'The word was'}</div>
        <div class="jpw jp">${wordHTML(v, true)}</div><div class="read">${esc(v.r)}</div><div class="mute">${esc(gloss(v))}</div>
        ${ok ? '' : '<button class="btn go" id="nx" style="margin-top:10px">Next →</button>'}</div>`;
      if (ok) setTimeout(() => { if (ok_()) { i++; ask(); } }, 1500);
      else { $('#nx').onclick = () => { i++; ask(); }; $('#nx').focus(); play(0.8); }
    };
    $('#tform').onsubmit = e => { e.preventDefault(); if (!inp.value.trim()) { inp.focus(); return; } check(inp.value); };
    $('#idk').onclick = () => check(null);
  };
  ask();
}

// ------------------------------------------------------------------ one question of Particle Pop, Sentence Builder, drills and grammar review
// After a miss the round waits: it shows which grammar point the sentence practises until you press Next.
// Feedback after an error is where testing gains most (Rowland 2014).
const why = (s, extra = '') => {
  const g = D.grammar.get(s.g?.[0]);
  return `<div class="whybox">${g ? `<div><span class="small mute">This sentence practises</span><div><a class="jp" href="#grammar-${g.id}"><b>${gTitle(g)}</b></a> · ${esc(g.meaning)}</div></div>` : ''}${extra}<button class="btn go" id="nx">Next →</button></div>`;
};
const recordPoint = (s, ok) => { const id = s.g?.[0]; if (!id) return; const gr = S.gram[id] || (S.gram[id] = { n: 0, c: 0 }); gr.n++; if (ok) gr.c++; gr.t = Date.now(); };
export function blankQ(s, top, done, { record = true } = {}) {
  const ok_ = alive();
  const blanks = s.t.filter(t => typeof t === 'object' && t.b); const bi = Math.floor(Math.random() * blanks.length);
  const ans = blanks[bi].b; const g = D.grammar.get(s.g[0]); const opts = g?.choices || [];
  const choices = shuffle([...new Set([ans, ...shuffle(opts.filter(c => c !== ans)).slice(0, 3)])]);
  const show = c => { const k = opts.indexOf(c); return g?.ch && k >= 0 ? tokensHTML(g.ch[k], { plain: true }) : esc(c); }; // longer forms carry furigana
  view().innerHTML = `<section class="band stage">${top}
    <div class="card qcard"><div class="sent jp">${tokensHTML(s.t, { blankAt: bi, plain: true })}</div><div class="en">${esc(s.en)}</div></div>
    <div class="opts">${choices.map((c, k) => `<button class="opt jp" data-c="${esc(c)}">${keyTag(k + 1)}${show(c)}</button>`).join('')}</div>
    <div id="why" class="why" aria-live="polite"></div></section>`;
  let off = () => { };
  const pick = b => {
    if (b.disabled) return; off();
    const ok = b.dataset.c === ans; if (ok) sfx.ok(); else { b.classList.add('wrong'); sfx.bad(); }
    $$('.opt').forEach(x => { x.disabled = true; if (x.dataset.c === ans) x.classList.add('right'); });
    const bl = $('[data-blank]'); if (bl) { bl.innerHTML = blanks[bi].t ? tokensHTML(blanks[bi].t, { plain: true }) : esc(ans); bl.classList.add(ok ? 'good' : 'fixed'); }
    if (record) recordPoint(s, ok); addXP(ok ? 2 : 0); save();
    tts.speak(s.tts);
    if (ok) setTimeout(() => ok_() && done(true), 1400);
    else { $('#why').innerHTML = why(s); $('#nx').onclick = () => done(false); $('#nx').focus(); }
  };
  $$('.opt').forEach(b => b.onclick = () => pick(b));
  off = pickKeys('.opt', pick);
}
export function chipsOf(s) {
  const chips = [];
  for (const t of s.t) {
    if (typeof t === 'string') {
      const txt = t.replace(/[。？！]/g, '').trim(); if (!txt) continue;
      for (const part of txt.split(/(、)/).flatMap(x => x.length > 1 && /[はがをにでとものへか]$/.test(x) && !/^(では|には|とも)$/.test(x) ? [x.slice(0, -1), x.slice(-1)] : [x])) { if (!part) continue; if (part === '、' && chips.length) chips[chips.length - 1].h += '、', chips[chips.length - 1].k += '、'; else chips.push({ h: esc(part), k: part }); }
    } else chips.push({ h: tokensHTML([t], { plain: true }), k: t.p.map(p => p[0]).join('') });
  }
  return chips;
}
export function buildQ(s, top, done, { record = true } = {}) {
  const ok_ = alive();
  const chips = chipsOf(s); let order = shuffle(chips.map((c, j) => j));
  if (chips.length > 2) while (order.every((x, j) => x === j)) order = shuffle(order);
  const picked = []; let miss = false;
  view().innerHTML = `<section class="band stage">${top}
    <h2 class="prompt">${esc(s.en)}</h2>
    <div class="chips slot" id="ans" aria-label="Your sentence"></div>
    <div class="chips" id="bank">${order.map(j => `<button class="chip jp" data-j="${j}">${chips[j].h}</button>`).join('')}</div>
    <div class="row"><button class="btn" id="undo">Undo</button><button class="btn" id="hint">Hear it</button></div>
    <div id="why" class="why" aria-live="polite"></div></section>`;
  const redraw = () => { $('#ans').innerHTML = picked.map(j => `<span class="chip jp">${chips[j].h}</span>`).join(''); };
  $$('#bank .chip').forEach(b => b.onclick = () => {
    if (picked.length === chips.length) return;
    const j = +b.dataset.j; const want = chips[picked.length].k;
    if (chips[j].k !== want) { miss = true; sfx.bad(); b.classList.add('no'); setTimeout(() => b.classList.remove('no'), 400); return; }
    sfx.tap(); picked.push(j); b.style.visibility = 'hidden'; redraw();
    if (picked.length === chips.length) {
      $('#ans').classList.add(miss ? 'fixed' : 'good'); $('#ans').innerHTML = `<div class="sent jp">${tokensHTML(s.t)}</div>`;
      $('#undo').disabled = true; $('#hint').disabled = true;
      for (const t of s.t) if (typeof t === 'object' && t.w) practice(t.w, !miss);
      if (record) recordPoint(s, !miss); save();
      if (!miss) { sfx.ok(); tts.speak(s.tts).then(() => setTimeout(() => ok_() && done(true), 500)); }
      else { tts.speak(s.tts); $('#why').innerHTML = why(s); $('#nx').onclick = () => done(false); $('#nx').focus(); }
    }
  });
  $('#undo').onclick = () => { const j = picked.pop(); if (j === undefined) return; $(`#bank .chip[data-j="${j}"]`).style.visibility = ''; redraw(); };
  $('#hint').onclick = () => { miss = true; tts.speak(s.tts); };
}
// A round of questions. items.length is read on every step, so a caller can add a missed item back to the end.
export function runRound(items, ask, onEnd, title) {
  let i = 0, right = 0; const ok_ = alive();
  const next = () => {
    if (!ok_()) return;
    if (i >= items.length) return onEnd(right, items.length);
    ask(items[i], head(title, i, items.length, right), ok => { if (ok) right++; i++; next(); });
  };
  next();
}
const popName = () => S.settings.level <= 3 ? 'Grammar Pop' : 'Particle Pop';
export const particleRound = (list, onEnd, title = popName(), opts) => runRound(list, (s, top, done) => blankQ(s, top, done, opts), onEnd, title);
export const buildRound = (list, onEnd, title = 'Sentence Builder', opts) => runRound(list, (s, top, done) => buildQ(s, top, done, opts), onEnd, title);
export const hasBlank = s => s.t.some(t => typeof t === 'object' && t.b) && !!D.grammar.get(s.g[0])?.choices?.length;

// ------------------------------------------------------------------ Particle Pop and Sentence Builder
function particle() {
  const list = sample(sentences().filter(hasBlank), 10);
  particleRound(list, (r, n) => { const nb = best('particle', r); result(popName(), `${r} / ${n}`, `${nb ? 'New best. ' : ''}Each sentence also counts toward its grammar point.`, r >= 9 ? 3 : r >= 6 ? 2 : 1, particle); }, popName());
}
function build() {
  const max = S.settings.level <= 3 ? 9 : 8;
  const list = sample(sentences().filter(s => { const n = chipsOf(s).length; return n >= 3 && n <= max; }), 8);
  buildRound(list, (r, n) => { const nb = best('build', r); result('Sentence Builder', `${r} / ${n}`, `${nb ? 'New best. ' : ''}Perfect sentences count every word in them as a correct review.`, r >= 7 ? 3 : r >= 5 ? 2 : 1, build); });
}
