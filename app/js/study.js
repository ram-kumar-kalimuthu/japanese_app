import { alive, D, S, $, $$, esc, wordsAt, kanjiAt, status, queue, review, practice, predict, tts, speakWord, wordHTML, tokensHTML, lvPill, playBtn, toast, sample, shuffle, gloss, distractors, hasKanji, kata2hira, rec, save, addXP, clean, todayStats, isDue } from './core.js';
import { sfx } from './sfx.js';
import { burst, rin, moodOf } from './fun.js';

const view = () => $('#view');

// ------------------------------------------------------------------ kana tables (generated, so romaji is consistent everywhere)
const ROWS = [['', 'a i u e o', 'あいうえお'], ['k', 'ka ki ku ke ko', 'かきくけこ'], ['s', 'sa shi su se so', 'さしすせそ'], ['t', 'ta chi tsu te to', 'たちつてと'], ['n', 'na ni nu ne no', 'なにぬねの'], ['h', 'ha hi fu he ho', 'はひふへほ'], ['m', 'ma mi mu me mo', 'まみむめも'], ['y', 'ya - yu - yo', 'や-ゆ-よ'], ['r', 'ra ri ru re ro', 'らりるれろ'], ['w', 'wa - - - wo', 'わ---を'], ['n', 'n - - - -', 'ん----']];
const DAK = [['g', 'ga gi gu ge go', 'がぎぐげご'], ['z', 'za ji zu ze zo', 'ざじずぜぞ'], ['d', 'da ji zu de do', 'だぢづでど'], ['b', 'ba bi bu be bo', 'ばびぶべぼ'], ['p', 'pa pi pu pe po', 'ぱぴぷぺぽ']];
const YOON = [['き', 'ky'], ['し', 'sh'], ['ち', 'ch'], ['に', 'ny'], ['ひ', 'hy'], ['み', 'my'], ['り', 'ry'], ['ぎ', 'gy'], ['じ', 'j'], ['び', 'by'], ['ぴ', 'py']];
const toKata = s => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
function kanaSet() {
  const basic = [], dak = [], yoon = [];
  for (const [, ro, ka] of ROWS) { const r = ro.split(' '); [...ka].forEach((k, i) => basic.push(k === '-' ? null : { k, r: r[i] })); }
  for (const [, ro, ka] of DAK) { const r = ro.split(' '); [...ka].forEach((k, i) => dak.push({ k, r: r[i] })); }
  for (const [k, c] of YOON) [['ゃ', 'a'], ['ゅ', 'u'], ['ょ', 'o']].forEach(([s, v]) => yoon.push({ k: k + s, r: (c === 'j' ? 'j' : c) + v }));
  return { basic, dak, yoon };
}
export const KANA = kanaSet();
const ROMA = (() => { const m = new Map(); const all = [...KANA.basic.filter(Boolean), ...KANA.dak, ...KANA.yoon]; for (const x of all) if (!m.has(x.r)) m.set(x.r, x.k); m.set('si', 'し'); m.set('ti', 'ち'); m.set('tu', 'つ'); m.set('hu', 'ふ'); m.set('zi', 'じ'); m.set('o', 'お'); m.set('wo', 'を'); m.set('nn', 'ん'); m.set('-', 'ー'); m.set('jya', 'じゃ'); m.set('jyu', 'じゅ'); m.set('jyo', 'じょ'); m.set('xtu', 'っ'); m.set('ltu', 'っ'); return m; })();
export function romajiToKana(s) { // the way phone and desktop IMEs read romaji: n before a consonant is ん, nn before a vowel is ん + n…
  s = s.toLowerCase(); let out = '', i = 0;
  while (i < s.length) {
    const c = s[i], n1 = s[i + 1] || '';
    if (c === 'n' && n1 === "'") { out += 'ん'; i += 2; continue; }
    if (c === 'n' && n1 === 'n') { out += 'ん'; i += /[aiueoy]/.test(s[i + 2] || '') ? 1 : 2; continue; }
    if (c === 'n' && !/[aiueoy]/.test(n1)) { out += 'ん'; i++; continue; }
    if (c === 't' && s.slice(i + 1, i + 3) === 'ch') { out += 'っ'; i++; continue; }
    if (c === n1 && /[bcdfghjkmpqrstvwxz]/.test(c)) { out += 'っ'; i++; continue; }
    let hit = false;
    for (const L of [3, 2, 1]) { const p = s.slice(i, i + L); if (ROMA.has(p)) { out += ROMA.get(p); i += L; hit = true; break; } }
    if (!hit) { out += c; i++; }
  }
  return out;
}
// Typed answers: romaji or kana, katakana or hiragana, ー or a written-out long vowel all count.
const VOW = { a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お' };
const ROWV = (() => { const m = {}; for (const [k, ro] of [...ROWS, ...DAK].map(x => [x[2], x[1]])) [...k].forEach((ch, j) => { const r = ro.split(' ')[j]; if (ch !== '-' && r && r !== '-') m[ch] = r.slice(-1); }); for (const y of KANA.yoon) m[y.k[1]] = y.r.slice(-1); return m; })();
export const vowelOf = ch => ROWV[ch];
const longOut = s => s.replace(/(.)ー/g, (m, p) => p + (VOW[ROWV[p]] || 'ー'));
const norm = s => kata2hira(String(s).trim()).replace(/[\s・～〜。、.]/g, '');
export function readingMatches(typed, v) {
  const raw = typed.trim(); if (!raw) return false;
  const kana = /^[a-z'\-]+$/i.test(raw) ? romajiToKana(raw) : raw;
  const forms = [v.r, ...(v.ralt || [])].map(x => norm(clean(x)));
  const t = norm(kana);
  if (forms.some(f => f === t || longOut(f) === longOut(t))) return true;
  return [v.e, ...(v.alt || [])].some(x => clean(x) === raw);
}
export const kanaPreview = raw => /^[a-z'\-]+$/i.test(raw.trim()) ? romajiToKana(raw.trim()) : '';

export function viewKana(arg) {
  const mode = arg === 'kata' ? 'kata' : 'hira';
  const conv = k => mode === 'kata' ? toKata(k) : k;
  const cell = x => x ? `<button class="kana" data-k="${esc(conv(x.k))}" data-id="${mode === 'kata' ? 'K:' : 'H:'}${esc(x.k)}"><span>${esc(conv(x.k))}</span><small>${esc(x.r)}</small></button>` : '<span class="kana empty"></span>';
  view().innerHTML = `<section class="band"><div class="spread"><h1>${mode === 'kata' ? 'Katakana' : 'Hiragana'}</h1>
    <div class="seg"><a class="btn small" href="#kana" ${mode === 'hira' ? 'aria-current="page"' : ''}>ひらがな</a><a class="btn small" href="#kana-kata">カタカナ</a></div></div>
    <p class="mute">Tap a character to hear it. Every Japanese word in this app is spelled with these, so learn them first.</p>
    <div class="row" style="margin:10px 0 18px"><button class="btn go" id="kq">Play kana quiz (20)</button><button class="btn" id="kqd">Quiz with ゛ and combos</button></div>
    <div class="two"><div><h3>Basic</h3><div class="kanagrid">${KANA.basic.map(cell).join('')}</div></div>
    <div><h3>゛ and ゜</h3><div class="kanagrid">${KANA.dak.map(cell).join('')}</div>
    <h3 style="margin-top:16px">Combinations</h3><div class="kanagrid" style="grid-template-columns:repeat(3,minmax(0,1fr));max-width:320px">${KANA.yoon.map(cell).join('')}</div></div></div></section>`;
  $$('.kana[data-k]').forEach(b => b.onclick = () => tts.speak(b.dataset.k, { rate: 0.8 }));
  $('#kq').onclick = () => kanaQuiz(mode, KANA.basic.filter(Boolean));
  $('#kqd').onclick = () => kanaQuiz(mode, [...KANA.dak, ...KANA.yoon]);
}
function kanaQuiz(mode, pool) {
  const conv = k => mode === 'kata' ? toKata(k) : k;
  // weight the ones you get wrong
  const items = pool.map(x => ({ ...x, id: (mode === 'kata' ? 'K:' : 'H:') + x.k }));
  const w = x => { const r = rec(x.id); return r ? 1 + (r.s - r.c) * 2 / Math.max(1, r.s) : 1.5; };
  const qs = []; while (qs.length < 20) { const tot = items.reduce((a, x) => a + w(x), 0); let p = Math.random() * tot; const pick = items.find(x => (p -= w(x)) <= 0) || items[0]; if (qs[qs.length - 1] !== pick) qs.push(pick); }
  let i = 0, right = 0; const ok_ = alive();
  const next = () => {
    if (!ok_()) return;
    if (i >= qs.length) { view().innerHTML = `<section class="band result">${rin(moodOf(right / qs.length))}<h1>Kana quiz done</h1><div class="big">${right} / ${qs.length}</div><div class="row" style="justify-content:center;margin-top:16px"><a class="btn go" href="#kana${mode === 'kata' ? '-kata' : ''}">Back to chart</a></div></section>`; return; }
    const q = qs[i]; const opts = shuffle([q, ...sample(items.filter(x => x.r !== q.r), 3)]);
    view().innerHTML = `<section class="band stage"><div class="progressline"><span>${i + 1} / ${qs.length}</span><div class="meter"><i style="width:${i / qs.length * 100}%"></i></div><span>${right} ✓</span></div>
      <div class="card" style="cursor:default"><div class="face">${esc(conv(q.k))}</div></div>
      <div class="opts">${opts.map(o => `<button class="opt" data-r="${esc(o.r)}">${esc(o.r)}</button>`).join('')}</div></section>`;
    $$('.opt').forEach(b => b.onclick = () => {
      const ok = b.dataset.r === q.r; if (ok) right++;
      b.classList.add(ok ? 'right' : 'wrong'); $$('.opt').forEach(x => { x.disabled = true; if (x.dataset.r === q.r) x.classList.add('right'); });
      practice(q.id, ok); tts.speak(conv(q.k), { rate: 0.8 });
      setTimeout(() => { i++; next(); }, ok ? 650 : 1300);
    });
  };
  next();
}

// ------------------------------------------------------------------ flashcards
// Three ways to recall: Japanese -> meaning, meaning -> Japanese (said or thought), and meaning -> typed reading.
// Typed recall is checked for you; recall beats recognition for long-term memory (Rowland 2014).
const intervalLabel = d => d <= 0 ? 'now' : d === 1 ? '1 day' : d < 30 ? d + ' days' : d < 365 ? Math.round(d / 30) + ' mo' : (d / 365).toFixed(1).replace('.0', '') + ' yr';
export function startSet(title, ids) { sessionStorage.setItem('kl.set', JSON.stringify({ title, ids })); location.hash = 'cards-set'; }
export function viewCards(arg) {
  const lv = S.settings.level; arg = arg || '';
  const deck = arg.startsWith('kanji') ? 'kanji' : arg.startsWith('set') ? 'set' : 'words';
  let dir = arg.endsWith('-en') ? 'en' : arg.endsWith('-type') ? 'type' : 'jp'; if (deck === 'kanji' && dir === 'type') dir = 'jp';
  const set = deck === 'set' ? JSON.parse(sessionStorage.getItem('kl.set') || 'null') : null;
  let list;
  if (set) list = set.ids.map(id => D.byId.get(id)).filter(Boolean).map(v => ({ id: v.id, v })).filter(x => status(x.id) < 2 || isDue(x.id));
  else {
    const items = deck === 'kanji' ? kanjiAt(lv).map(k => ({ id: 'k:' + k.c, k })) : wordsAt(lv).map(v => ({ id: v.id, v }));
    const byId = new Map(items.map(x => [x.id, x])); const q = queue(items.map(x => x.id));
    list = [...q.due, ...q.fresh].map(id => byId.get(id));
  }
  const total = list.length; let done = 0, again = 0, flipped = false, sugg = 2; const xp0 = todayStats().xp; const t0 = Date.now();
  const tab = (href, on, label) => `<a class="btn small${on ? ' on' : ''}" href="#${href}">${label}</a>`;
  const base = deck === 'set' ? 'cards-set' : 'cards-' + deck;
  const head = `<div class="spread"><h1>${set ? esc(set.title) : 'Flashcards · N' + lv}</h1>
    <div class="row">${set ? '<a class="btn small" href="#cards">All cards</a>' : `<div class="seg">${tab('cards-words' + (dir === 'jp' ? '' : '-' + dir), deck === 'words', 'Words')}${tab('cards-kanji' + (dir === 'en' ? '-en' : ''), deck === 'kanji', 'Kanji')}</div>`}
    <div class="seg">${tab(base, dir === 'jp', '日本語 → EN')}${tab(base + '-en', dir === 'en', 'EN → 日本語')}${deck !== 'kanji' ? tab(base + '-type', dir === 'type', 'Type it') : ''}</div></div></div>`;
  const finish = () => {
    const xp = todayStats().xp - xp0, mins = Math.max(1, Math.round((Date.now() - t0) / 60000));
    view().innerHTML = `<section class="band">${head}<div class="result panel" style="margin-top:16px">${rin(total && done ? moodOf(Math.max(0.5, (done - again) / done)) : 'happy')}<h2>${total ? 'Session complete' : 'Nothing due right now'}</h2>
      ${total ? `<div class="big">${done}</div><p>cards in ${mins} min · ${done ? Math.round((done - again) / done * 100) : 0}% remembered first time · +${xp} XP</p>` : `<p>You have no reviews due and today's ${S.settings.newPerDay} new ${deck === 'kanji' ? 'kanji' : 'words'} are done. Raise the daily limit in Progress, or keep the words fresh with a game.</p>`}
      <div class="row" style="justify-content:center"><a class="btn go" href="#games">Play a game</a><a class="btn" href="#home">Home</a></div></div></section>`;
    if (done) { sfx.depart(); if (done >= 10) burst(); }
  };
  const show = () => {
    if (!list.length) return finish();
    const it = list[0]; flipped = false;
    view().innerHTML = `<section class="band">${head}<div class="stage">
      <div class="progressline"><span>${done} done</span><div class="meter"><i style="width:${total ? done / (done + list.length) * 100 : 0}%"></i></div><span>${list.length} left</span></div>
      <div class="card popin${dir === 'type' && it.v ? ' typing' : ''}" id="card" tabindex="0" aria-live="polite">${front(it)}</div>
      <div id="below">${dir === 'type' && it.v ? '<p class="small mute">Romaji turns into kana as you type. Press Enter to check.</p>' : '<button class="btn go" id="flip" style="min-width:220px">Show answer <span class="kbd small" style="opacity:.8">space</span></button>'}</div></div></section>`;
    $('#card').onclick = e => { if (!e.target.closest('button,a,input,form') && !(dir === 'type' && it.v)) flip(); };
    if ($('#flip')) $('#flip').onclick = () => flip();
    const f = $('#tform');
    if (f) {
      const inp = $('#tin'); inp.focus();
      inp.oninput = () => { $('#tprev').textContent = kanaPreview(inp.value); };
      f.onsubmit = e => { e.preventDefault(); if (!inp.value.trim()) { inp.focus(); return; } const ok = readingMatches(inp.value, it.v); sugg = ok ? 2 : 0; (ok ? sfx.ok : sfx.bad)(); flip({ ok, typed: kanaPreview(inp.value) || inp.value.trim() }); };
    }
  };
  const front = it => {
    const tag = rec(it.id)?.r ? '<span class="pill tag">Review</span>' : '<span class="pill tag new">New · have a guess</span>';
    if (it.k) return `${tag}<div class="face">${esc(it.k.c)}</div><div class="mute">${dir === 'en' ? '' : 'Meaning and readings?'}</div>`;
    const v = it.v;
    if (dir === 'type') return `${tag}<div class="face en">${esc(gloss(v))}</div><div class="mute small">Type the reading · ${[...clean(v.r)].length} kana</div>
      <form id="tform" class="typein" autocomplete="off"><input id="tin" lang="ja" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="romaji or kana" aria-label="Reading"><button class="btn go">Check</button></form><div class="preview jp" id="tprev" aria-live="polite"></div>`;
    if (dir === 'en') return `${tag}<div class="face en">${esc(gloss(v))}</div><div class="mute">Say or think the Japanese</div>`;
    const long = v.e.length > 4 ? ' long' : '';
    return `${tag}<div class="face jp${long}">${esc(v.e)}</div><div class="mute">${hasKanji(v.e) ? 'Reading and meaning?' : 'Meaning?'}</div>`;
  };
  const back = (it, typed) => {
    if (it.k) {
      const k = it.k; const ex = k.ex.map(id => D.byId.get(id)).filter(Boolean).slice(0, 4);
      return `<div class="face">${esc(k.c)}</div><div class="mean">${esc(k.m.slice(0, 4).join(', '))}</div>
        <div class="small">On: <b>${esc(k.on.join('、') || '—')}</b> · Kun: <b>${esc(k.kun.join('、') || '—')}</b></div>
        <div class="ex">${ex.map(v => `<div><span class="w" data-w="${v.id}">${wordHTML(v, true)}</span> <span class="small mute">${esc(gloss(v))}</span></div>`).join('')}</div>`;
    }
    const v = it.v; const s = (v.ex || []).map(id => D.sent.get(id)).find(Boolean);
    const verdict = typed ? `<div class="verdict ${typed.ok ? 'ok' : 'no'}">${typed.ok ? '✓ Correct' : '✗ You typed <span class="jp">' + esc(typed.typed) + '</span>'}</div>` : '';
    return `${verdict}${playBtn('class="iconbtn play" data-say')}<div class="face jp${v.e.length > 4 ? ' long' : ''}">${esc(v.e)}</div>
      <div class="read">${esc(v.r)}</div><div class="mean">${esc(v.m)}${v.suru ? ' <span class="mute">(+ する)</span>' : ''}</div>
      ${s ? `<div class="ex jp">${tokensHTML(s.t)}<div class="en">${esc(s.en)}</div></div>` : ''}`;
  };
  const flip = typed => {
    if (flipped) return; flipped = true;
    const it = list[0]; const card = $('#card');
    card.innerHTML = back(it, typed); card.classList.remove('popin', 'typing'); void card.offsetWidth; card.classList.add('flipin');
    if (!typed) { sfx.flip(); sugg = -1; }
    const say = $('#card [data-say]'); if (say) { say.onclick = e => { e.stopPropagation(); speakWord(it.v); }; speakWord(it.v); }
    else if (it.k) tts.speak(it.k.kun[0]?.replace(/[.\-]/g, '') || it.k.on[0] || it.k.c);
    const iv = predict(it.id);
    $('#below').innerHTML = `<div class="grades">${['Again', 'Hard', 'Good', 'Easy'].map((n, g) => `<button class="g${g}${g === sugg ? ' sugg' : ''}" data-g="${g}">${n}<small>${intervalLabel(iv[g])} · ${g + 1}</small></button>`).join('')}</div>${sugg >= 0 ? '<p class="small mute" style="text-align:center">Enter takes the highlighted grade. Pick Hard if it was a typo.</p>' : ''}`;
    $$('.grades button').forEach(b => b.onclick = () => grade(+b.dataset.g));
    if (sugg >= 0) $(`.grades [data-g="${sugg}"]`).focus();
  };
  const grade = g => {
    const it = list.shift(); const iv = review(it.id, g); done++;
    if (g === 0) sfx.bad(); else if (g >= 2) sfx.tap();
    if (iv === 0) { again++; list.splice(Math.min(3, list.length), 0, it); }
    show();
  };
  const key = e => {
    if (e.target.closest('input,textarea,select')) return;
    if (e.key === ' ' || e.key === 'Enter') {
      if (!flipped && list.length && !(dir === 'type' && list[0].v)) { e.preventDefault(); flip(); }
      else if (flipped && e.key === 'Enter' && sugg >= 0 && !e.target.closest('button')) { e.preventDefault(); grade(sugg); }
    }
    else if (flipped && '1234'.includes(e.key)) grade(+e.key - 1);
  };
  document.addEventListener('keydown', key);
  show();
  return () => document.removeEventListener('keydown', key);
}

// ------------------------------------------------------------------ kanji
export function viewKanji(arg) {
  if (arg) {
    const c = String.fromCodePoint(parseInt(arg, 16)); const k = D.kByChar.get(c);
    if (!k) { view().innerHTML = '<section class="band"><p>Kanji not found.</p><a class="btn" href="#kanji">All kanji</a></section>'; return; }
    const words = D.vocab.filter(v => v.e.includes(c)).sort((a, b) => b.lv - a.lv || a.e.length - b.e.length);
    const st = status('k:' + c);
    view().innerHTML = `<section class="band"><a class="btn small" href="#kanji">← N${k.lv} kanji</a>
      <div class="two" style="margin-top:16px"><div class="panel" style="text-align:center"><div style="font-family:var(--disp);font-size:clamp(110px,22vw,170px);line-height:1.1;color:var(--lineink)">${esc(c)}</div>
      <div class="row" style="justify-content:center">${lvPill(k.lv)}<span class="pill">${k.s} strokes</span><span class="pill">${['New', 'Seen', 'Learning', 'Known'][st]}</span></div></div>
      <div><h2>${esc(k.m.join(', '))}</h2><p>On'yomi: <b class="jp">${esc(k.on.join('、') || '—')}</b><br>Kun'yomi: <b class="jp">${esc(k.kun.join('、') || '—')}</b></p>
      <p class="small mute">On'yomi is the Chinese-derived reading used in compounds; kun'yomi is the native reading, with okurigana after the dot.</p>
      <a class="btn go" href="#cards-kanji">Study N${k.lv} kanji cards</a></div></div>
      <h2 style="margin-top:24px">Words with ${esc(c)} (${words.length})</h2>
      <div class="list">${words.slice(0, 40).map(v => `<button data-w="${v.id}"><span class="jpw">${wordHTML(v, true)}</span><span class="grow">${esc(v.m)}</span>${lvPill(v.lv)}</button>`).join('')}</div></section>`;
    return;
  }
  const lv = S.settings.level; const ks = kanjiAt(lv);
  view().innerHTML = `<section class="band"><div class="spread"><h1>N${lv} kanji · ${ks.length}</h1><a class="btn go" href="#cards-kanji">Study as cards</a></div>
    <p class="mute">Ordered by how common they are. A green edge means you are learning it in flashcards.</p>
    <div class="kgrid">${ks.map(k => { const s = status('k:' + k.c); return `<a class="kcell ${s >= 2 ? 's2' : s === 1 ? 's1' : ''}" href="#kanji-${k.c.codePointAt(0).toString(16)}" title="${esc(k.m.slice(0, 2).join(', '))}" style="text-decoration:none">${esc(k.c)}</a>`; }).join('')}</div>
    <p class="small mute" style="margin-top:14px">Kanji levels follow community JLPT lists; some common words use kanji outside these lists, and those always show furigana.</p></section>`;
}

// ------------------------------------------------------------------ dictionary
export function viewWords() {
  const pre = sessionStorage.getItem('kl.q') || ''; sessionStorage.removeItem('kl.q');
  view().innerHTML = `<section class="band"><h1>Dictionary</h1>
    <div class="row" style="flex-wrap:nowrap"><input type="search" id="q" placeholder="Search: 食べる, たべる, taberu or eat" value="${esc(pre)}" aria-label="Search words"></div>
    <div class="row" style="margin:10px 0"><div class="seg" id="lvf">${['all', 5, 4, 3, 2].map(l => `<button data-l="${l}" aria-pressed="${l === 'all'}">${l === 'all' ? 'All levels' : 'N' + l}</button>`).join('')}</div><span class="small mute" id="cnt"></span></div>
    <div class="list" id="res"></div></section>`;
  let lf = 'all';
  const run = () => {
    const raw = $('#q').value.trim(); const ql = raw.toLowerCase();
    const kana = /^[a-z\-']+$/i.test(raw) ? romajiToKana(raw) : kata2hira(raw);
    let r = D.vocab.filter(v => lf === 'all' || v.lv === +lf);
    if (raw) r = r.filter(v => v.e.includes(raw) || kata2hira(v.r).startsWith(kana) || (v.alt || []).some(a => a.includes(raw)) || v.m.toLowerCase().includes(ql))
      .sort((a, b) => (b.e === raw || b.r === kana) - (a.e === raw || a.r === kana) || b.lv - a.lv);
    $('#cnt').textContent = `${r.length.toLocaleString()} word${r.length === 1 ? '' : 's'}${r.length > 100 ? ', showing 100' : ''}`;
    $('#res').innerHTML = r.slice(0, 100).map(v => { const s = status(v.id); return `<button data-w="${v.id}"><span class="dot ${s >= 2 ? 's2' : s === 1 ? 's1' : ''}"></span><span class="jpw">${wordHTML(v, true)}</span><span class="grow">${esc(v.m)}</span>${lvPill(v.lv)}</button>`; }).join('') || '<div class="mute">No match.</div>';
  };
  $('#q').oninput = run;
  $$('#lvf button').forEach(b => b.onclick = () => { lf = b.dataset.l; $$('#lvf button').forEach(x => x.setAttribute('aria-pressed', x === b)); run(); });
  run();
}
