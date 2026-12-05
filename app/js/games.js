import { alive, D, S, $, $$, esc, wordsAt, content, status, practice, tts, speakWord, wordHTML, tokensHTML, sample, shuffle, gloss, distractors, hasKanji, clean, addXP, save, rec, toast } from './core.js';

const view = () => $('#view');
const G = [
  ['match', 'Word Match', 'Pair six words with their meanings against the clock.', '<svg viewBox="0 0 72 72"><rect class="ico" x="6" y="10" width="26" height="22" rx="6"/><rect class="ico" x="40" y="10" width="26" height="22" rx="6"/><rect class="ico" x="6" y="40" width="26" height="22" rx="6"/><rect x="40" y="40" width="26" height="22" rx="6" style="fill:var(--line)"/><text x="19" y="27" text-anchor="middle" font-size="14" font-weight="700" style="fill:var(--lineink)">水</text><text x="53" y="57" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">water</text></svg>'],
  ['speed', 'Speed Quiz', '60 seconds. Build a combo for bonus points.', '<svg viewBox="0 0 72 72"><circle class="ico" cx="36" cy="40" r="26"/><path class="ico" d="M36 40V24M30 8h12"/><path d="M36 40 50 30" stroke="var(--line)" stroke-width="5" stroke-linecap="round"/></svg>'],
  ['listen', 'Sound Catch', 'Hear a word, catch the right one.', '<svg viewBox="0 0 72 72"><path class="ico" d="M10 28v16h10l14 12V16L20 28z"/><path class="ico" d="M44 26a14 14 0 0 1 0 20M50 18a24 24 0 0 1 0 36"/></svg>'],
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
function stars(n) { return `<div class="stars">${[0, 1, 2].map(i => `<svg viewBox="0 0 24 24"><path d="M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 17.8 5.7 21.5l1.6-7.2L2 9.6 9 9z" fill="${i < n ? 'var(--sun)' : 'var(--edge)'}"/></svg>`).join('')}</div>`; }
function result(title, big, line, n, again) {
  addXP(5 * n); save();
  view().innerHTML = `<section class="band result"><h1>${esc(title)}</h1>${stars(n)}<div class="big" style="margin-top:10px">${big}</div><p>${line}</p>
    <div class="row" style="justify-content:center"><button class="btn go" id="again">Play again</button><a class="btn" href="#games">All games</a></div></section>`;
  $('#again').onclick = again;
}
const best = (k, v) => { const key = 'best:' + k + ':' + S.settings.level; const b = S.items[key]?.v || 0; if (v > b) { S.items[key] = { v, t: Date.now() }; save(); return true; } return false; };

export function viewGames(arg) {
  const f = { match, speed, listen, particle, build }[arg];
  if (f) return f();
  view().innerHTML = `<section class="band"><h1>Games · N${S.settings.level}</h1>
    <p class="mute">Games use the same words as your flashcards. A right answer on a card that's due counts as its review; a miss on a known word brings it back tomorrow.</p>
    <div class="grid" style="margin-top:14px">${G.map(([k, n, d, ic]) => (k === 'particle' && S.settings.level <= 3 ? [k, 'Grammar Pop', 'Pick the missing grammar form in real sentences.', ic] : [k, n, d, ic])).map(([k, n, d, ic]) => `<a class="gamecard" href="#games-${k}">${ic}<div><b>${n}</b><span class="small mute">${d}</span>${S.items['best:' + k + ':' + S.settings.level] ? `<div class="small" style="margin-top:4px">Best: <b>${S.items['best:' + k + ':' + S.settings.level].v}</b></div>` : ''}</div></a>`).join('')}</div></section>`;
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
    if (!sel) { sel = { b, t }; b.classList.add('sel'); if (t.side === 'jp') speakWord(t.v); return; }
    if (sel.b === b) { b.classList.remove('sel'); sel = null; return; }
    if (sel.t.side === t.side) { sel.b.classList.remove('sel'); sel = { b, t }; b.classList.add('sel'); if (t.side === 'jp') speakWord(t.v); return; }
    if (sel.t.v.id === t.v.id) {
      sel.b.classList.add('done'); b.classList.add('done'); left--;
      practice(t.v.id, !missed.has(t.v.id)); if (t.side === 'jp') speakWord(t.v);
      sel = null;
      if (!left) { clearInterval(tm); const s = (Date.now() - t0) / 1000; const sc = Math.max(0, Math.round(600 - s * 8 - miss * 40)); best('match', sc);
        result('All matched', s.toFixed(1) + 's', `${miss} miss${miss === 1 ? '' : 'es'} · ${sc} points. ${words.map(v => esc(v.e)).join('、')}`, miss === 0 && s < 25 ? 3 : miss <= 2 ? 2 : 1, match); }
    } else {
      miss++; missed.add(t.v.id); missed.add(sel.t.v.id); $('#ms').textContent = miss + ' miss' + (miss === 1 ? '' : 'es');
      const a = sel.b; a.classList.add('no'); b.classList.add('no'); setTimeout(() => { a.classList.remove('no', 'sel'); b.classList.remove('no'); }, 350); sel = null;
    }
  });
  return () => clearInterval(tm);
}

// ------------------------------------------------------------------ Speed Quiz
function speed() {
  const all = wordsAt(S.settings.level).filter(v => !v.affix);
  const words = pool(40); let i = 0, score = 0, combo = 0, right = 0, wrong = 0, end = Date.now() + 60000, live = true; const ok_ = alive();
  const tick = setInterval(() => { const s = Math.max(0, Math.ceil((end - Date.now()) / 1000)); const el = $('#tl'); if (el) el.textContent = s + 's'; if (s <= 0 && live) { live = false; done(); } }, 200);
  const done = () => { clearInterval(tick); const nb = best('speed', score); result('Time!', score, `${right} right, ${wrong} wrong${nb ? ' · new best' : ''}`, right >= 20 ? 3 : right >= 12 ? 2 : 1, speed); };
  const ask = () => {
    if (!live || !ok_()) return;
    const v = words[i++ % words.length];
    const types = ['jp-en', 'en-jp']; if (hasKanji(v.e)) types.push('read');
    const type = types[Math.floor(Math.random() * types.length)];
    const ds = distractors(v, all, 3); const opts = shuffle([v, ...ds]);
    const q = type === 'en-jp' ? `<div class="face en">${esc(gloss(v))}</div>` : `<div class="face jp${v.e.length > 4 ? ' long' : ''}">${esc(v.e)}</div><div class="mute">${type === 'read' ? 'Reading?' : 'Meaning?'}</div>`;
    const lab = o => type === 'jp-en' ? esc(gloss(o)) : type === 'read' ? esc(clean(o.r)) : esc(o.e);
    view().innerHTML = `<section class="band stage"><div class="hud"><span id="tl">60s</span><span>${score} pts</span><span class="combo">${combo > 1 ? '×' + Math.min(5, combo) + ' combo' : ''}</span></div>
      <div class="card" style="cursor:default;min-height:220px">${q}</div>
      <div class="opts">${opts.map(o => `<button class="opt ${type === 'jp-en' ? '' : 'jp'}" data-id="${o.id}">${lab(o)}</button>`).join('')}</div></section>`;
    $$('.opt').forEach(b => b.onclick = () => {
      const ok = b.dataset.id === v.id; $$('.opt').forEach(x => { x.disabled = true; if (x.dataset.id === v.id) x.classList.add('right'); });
      if (ok) { combo++; right++; score += 10 * Math.min(5, combo); } else { combo = 0; wrong++; b.classList.add('wrong'); }
      practice(v.id, ok);
      setTimeout(ask, ok ? 350 : 1100);
    });
  };
  ask();
  return () => { live = false; clearInterval(tick); };
}

// ------------------------------------------------------------------ Sound Catch
function listen() {
  const all = wordsAt(S.settings.level).filter(v => !v.affix);
  const words = pool(10); let i = 0, right = 0; const ok_ = alive();
  const ask = () => {
    if (!ok_()) return;
    if (i >= words.length) { best('listen', right); return result('Sound Catch', `${right} / ${words.length}`, 'Words you missed are back in your review pile.', right >= 9 ? 3 : right >= 6 ? 2 : 1, listen); }
    const v = words[i]; const opts = shuffle([v, ...distractors(v, all, 3).filter(d => clean(d.r) !== clean(v.r))]);
    view().innerHTML = `<section class="band stage"><div class="progressline"><span>${i + 1} / ${words.length}</span><div class="meter"><i style="width:${i / words.length * 100}%"></i></div><span>${right} ✓</span></div>
      <button class="mic" id="play" aria-label="Play the word again"><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/></svg></button><p class="mute">Tap to hear it again</p>
      <div class="opts">${opts.map(o => `<button class="opt jp" data-id="${o.id}">${wordHTML(o)}</button>`).join('')}</div></section>`;
    const play = () => tts.speak(clean(v.r)); $('#play').onclick = play; play();
    $$('.opt').forEach(b => b.onclick = () => {
      const ok = b.dataset.id === v.id; if (ok) right++; else b.classList.add('wrong');
      $$('.opt').forEach(x => { x.disabled = true; if (x.dataset.id === v.id) { x.classList.add('right'); x.innerHTML += `<div class="small mute">${esc(gloss(v))}</div>`; } });
      practice(v.id, ok); i++; setTimeout(ask, ok ? 900 : 1700);
    });
  };
  ask();
}

// ------------------------------------------------------------------ Particle Pop
export function particleRound(list, onEnd, title = 'Particle Pop') {
  let i = 0, right = 0; const ok_ = alive();
  const ask = () => {
    if (!ok_()) return;
    if (i >= list.length) return onEnd(right, list.length);
    const s = list[i]; const blanks = s.t.filter(t => typeof t === 'object' && t.b); const bi = Math.floor(Math.random() * blanks.length);
    const ans = blanks[bi].b; const g = D.grammar.get(s.g[0]); const opts = g.choices || [];
    const choices = shuffle([...new Set([ans, ...shuffle(opts.filter(c => c !== ans)).slice(0, 3)])]);
    const show = c => { const k = opts.indexOf(c); return g.ch && k >= 0 ? tokensHTML(g.ch[k], { plain: true }) : esc(c); }; // longer forms carry furigana
    view().innerHTML = `<section class="band stage"><div class="progressline"><span>${esc(title)} ${i + 1} / ${list.length}</span><div class="meter"><i style="width:${i / list.length * 100}%"></i></div><span>${right} ✓</span></div>
      <div class="card" style="cursor:default;min-height:220px"><div class="sent jp">${tokensHTML(s.t, { blankAt: bi, plain: true })}</div><div class="en">${esc(s.en)}</div></div>
      <div class="opts">${choices.map(c => `<button class="opt jp" data-c="${esc(c)}">${show(c)}</button>`).join('')}</div></section>`;
    $$('.opt').forEach(b => b.onclick = () => {
      const ok = b.dataset.c === ans; if (ok) right++; else b.classList.add('wrong');
      $$('.opt').forEach(x => { x.disabled = true; if (x.dataset.c === ans) x.classList.add('right'); });
      const bl = $('[data-blank]'); if (bl) bl.innerHTML = blanks[bi].t ? tokensHTML(blanks[bi].t, { plain: true }) : esc(ans);
      const gr = S.gram[s.g[0]] || (S.gram[s.g[0]] = { n: 0, c: 0 }); gr.n++; if (ok) gr.c++; gr.t = Date.now(); addXP(ok ? 2 : 0); save();
      tts.speak(s.tts); i++; setTimeout(ask, ok ? 1500 : 2400);
    });
  };
  ask();
}
const popName = () => S.settings.level <= 3 ? 'Grammar Pop' : 'Particle Pop';
function particle() {
  const list = sample(sentences().filter(s => s.t.some(t => typeof t === 'object' && t.b) && D.grammar.get(s.g[0])?.choices?.length), 10);
  particleRound(list, (r, n) => { best('particle', r); result(popName(), `${r} / ${n}`, 'Each sentence also counts toward its grammar point.', r >= 9 ? 3 : r >= 6 ? 2 : 1, particle); }, popName());
}

// ------------------------------------------------------------------ Sentence Builder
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
export function buildRound(list, onEnd, title = 'Sentence Builder') {
  let i = 0, right = 0; const ok_ = alive();
  const ask = () => {
    if (!ok_()) return;
    if (i >= list.length) return onEnd(right, list.length);
    const s = list[i]; const chips = chipsOf(s); let order = shuffle(chips.map((c, j) => j));
    if (chips.length > 2) while (order.every((x, j) => x === j)) order = shuffle(order);
    const picked = []; let miss = false;
    view().innerHTML = `<section class="band stage"><div class="progressline"><span>${esc(title)} ${i + 1} / ${list.length}</span><div class="meter"><i style="width:${i / list.length * 100}%"></i></div><span>${right} ✓</span></div>
      <h2 style="text-align:center">${esc(s.en)}</h2>
      <div class="chips slot" id="ans" aria-label="Your sentence"></div>
      <div class="chips" id="bank">${order.map(j => `<button class="chip jp" data-j="${j}">${chips[j].h}</button>`).join('')}</div>
      <div class="row"><button class="btn" id="undo">Undo</button><button class="btn" id="hint">${'Hear it'}</button></div></section>`;
    const redraw = () => { $('#ans').innerHTML = picked.map(j => `<span class="chip jp">${chips[j].h}</span>`).join(''); };
    $$('#bank .chip').forEach(b => b.onclick = () => {
      const j = +b.dataset.j; const want = chips[picked.length].k;
      if (chips[j].k !== want) { miss = true; b.classList.add('no'); b.style.borderColor = 'var(--bad)'; setTimeout(() => { b.style.borderColor = ''; b.classList.remove('no'); }, 400); return; }
      picked.push(j); b.style.visibility = 'hidden'; redraw();
      if (picked.length === chips.length) {
        if (!miss) right++;
        $('#ans').style.borderColor = 'var(--ok)'; $('#ans').innerHTML = `<div class="sent jp">${tokensHTML(s.t)}</div>`;
        for (const t of s.t) if (typeof t === 'object' && t.w) practice(t.w, !miss);
        if (s.g[0]) { const gr = S.gram[s.g[0]] || (S.gram[s.g[0]] = { n: 0, c: 0 }); gr.n++; if (!miss) gr.c++; gr.t = Date.now(); save(); }
        tts.speak(s.tts).then(() => setTimeout(() => { i++; ask(); }, 600));
      }
    });
    $('#undo').onclick = () => { const j = picked.pop(); if (j === undefined) return; $(`#bank .chip[data-j="${j}"]`).style.visibility = ''; redraw(); };
    $('#hint').onclick = () => { miss = true; tts.speak(s.tts); };
  };
  ask();
}
function build() {
  const max = S.settings.level <= 3 ? 9 : 8;
  const list = sample(sentences().filter(s => { const n = chipsOf(s).length; return n >= 3 && n <= max; }), 8);
  buildRound(list, (r, n) => { best('build', r); result('Sentence Builder', `${r} / ${n}`, 'Perfect sentences count every word in them as a correct review.', r >= 7 ? 3 : r >= 5 ? 2 : 1, build); });
}
