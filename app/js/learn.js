import { alive, D, S, $, $$, esc, content, tts, stt, tokensHTML, playBtn, sample, shuffle, scoreSpeech, practice, save, addXP, lvPill, gTitle, review, bump, status, today, recallChance } from './core.js';
import { particleRound, buildRound, chipsOf, blankQ, buildQ, runRound, hasBlank } from './games.js';
import { startSet } from './study.js';
import { sfx } from './sfx.js';
import { burst, cap, stations, pointCleared, rin, moodOf } from './fun.js';

const view = () => $('#view');
// a story linked from another level still opens (ids are unique across levels)
const findStory = (id, kind) => Object.values(D.lv).flatMap(c => c.stories).find(s => s.id === id && (!kind || s.kind === kind));
function lvContent() { const lv = S.settings.level; const c = content(lv); return { c: c || content(5), real: !!c, lv }; }
const fallbackNote = (real, lv, what) => real ? '' : `<p class="note">N${lv} ${what} are not written yet, so this shows N5. Words and kanji for N${lv} are complete in Flashcards, Games and the Dictionary.</p>`;
const line = (ln, i) => `<div class="ln"><div class="row" style="flex-wrap:nowrap;align-items:flex-start">${playBtn(`data-say="${i}"`)}<div><div class="sent jp">${ln.sp ? `<span class="sp ${ln.sp}">${ln.sp}</span>` : ''}${tokensHTML(ln.t)}</div><div class="en">${esc(ln.en)}</div></div></div></div>`;
function enToggle(root) {
  const b = $('#entog'); if (!b) return;
  const set = () => { root.classList.toggle('hide-en', !S.settings.showEn); b.textContent = S.settings.showEn ? 'Hide English' : 'Show English'; };
  b.onclick = () => { S.settings.showEn = !S.settings.showEn; save(); set(); }; set();
}
const days = n => n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`;

// ------------------------------------------------------------------ grammar
// Learn one point at a time (lesson, then a drill of that point only), then keep it with spaced, mixed reviews:
// mixing points helps once each is known, but gets in the way while a rule is new (Pan et al. 2019).
export { gTitle };
const gramDue = () => Object.entries(S.items).filter(([k, r]) => k.startsWith('g:') && r.r && r.d <= today() && D.grammar.has(k.slice(2))).map(([k]) => k.slice(2));
const ownBlanks = g => g.ex.map(x => D.sent.get(x)).filter(s => s && s.g[0] === g.id && hasBlank(s)); // a blank always tests the point a sentence is filed under
const ownBuilds = g => g.ex.map(x => D.sent.get(x)).filter(s => s && s.g[0] === g.id && chipsOf(s).length >= 3);
function pointPill(id) {
  const st = S.gram[id], r = S.items['g:' + id];
  if (r?.r && r.d <= today()) return '<span class="pill due">review due</span>';
  if (pointCleared(id)) return '<span class="pill ok">cleared</span>';
  return st?.n ? `<span class="pill">${Math.round(st.c / st.n * 100)}%</span>` : '';
}
export function viewGrammar(arg) {
  const { c, real, lv } = lvContent();
  const [id, mode] = (arg || '').split('--');
  if (id === 'review') return grammarReview(mode === 'any');
  if (id && D.grammar.get(id)) {
    const g = D.grammar.get(id); const ex = g.ex.map(x => D.sent.get(x));
    if (mode === 'drill') return drill(g, ex);
    if (mode === 'try') return pretest(g);
    const own = content(g.lv).grammar; // a point linked from another level keeps its own level's order
    const gi = own.findIndex(x => x.id === id); const prev = own[gi - 1], next = own[gi + 1];
    const st = S.gram[id], r = S.items['g:' + id];
    const see = (g.see || []).map(x => D.grammar.get(x)).filter(Boolean);
    const tried = JSON.parse(sessionStorage.getItem('kl.try') || 'null'); if (tried?.id === id) sessionStorage.removeItem('kl.try');
    const canTry = !st?.n && tried?.id !== id && ownBlanks(g).length >= 2 && !(sessionStorage.getItem('kl.tried') || '').split(' ').includes(id);
    const state = pointCleared(id) ? `cleared${r?.r ? ' · review ' + days(r.d - today()) : ''}` : st?.n ? `drilled ${st.n}× · ${Math.round(st.c / st.n * 100)}%` : 'not drilled yet';
    view().innerHTML = `<section class="band" id="gv"><a class="btn small" href="#grammar">← All grammar</a>
      <div class="spread" style="margin-top:14px"><h1 class="jp">${gTitle(g)}</h1><span class="row">${lvPill(g.lv)}<span class="pill">${state}</span></span></div>
      ${tried?.id === id ? `<p class="note">You got ${tried.r} of ${tried.n} before reading anything. ${tried.r === tried.n ? 'A good start.' : 'Wrong guesses are part of it: now read the pattern and the answers will stick better.'}</p>` : ''}
      ${canTry ? `<div class="trybox"><div><b>Try it first?</b><span class="small mute">Guess three questions before you read the lesson. Wrong guesses are fine: guessing first, then seeing the answer, helps it stick.</span></div><a class="btn go" href="#grammar-${g.id}--try">Guess 3</a></div>` : ''}
      <p style="font-size:20px">${esc(g.meaning)}</p>
      <div class="panel"><div class="small mute">Pattern</div><div class="jp" style="font-size:20px">${tokensHTML(g.form)}</div><p style="margin:10px 0 0">${tokensHTML(g.note)}</p>
      ${see.length ? `<div class="row" style="margin-top:12px"><span class="small mute">Compare</span>${see.map(x => `<a class="btn small" href="#grammar-${x.id}"><span class="jp">${gTitle(x)}</span>${x.lv !== g.lv ? ` <span class="small mute">N${x.lv}</span>` : ''}</a>`).join('')}</div>` : ''}</div>
      <div class="spread" style="margin-top:22px"><h2>Examples</h2><div class="row"><button class="btn small" id="entog"></button><a class="btn go" href="#grammar-${g.id}--drill">Drill this point</a></div></div>
      <div class="story">${ex.map(line).join('')}</div>
      <div class="spread" style="margin-top:20px">${prev ? `<a class="btn" href="#grammar-${prev.id}">← <span class="jp">${gTitle(prev)}</span></a>` : '<span></span>'}${next ? `<a class="btn" href="#grammar-${next.id}"><span class="jp">${gTitle(next)}</span> →</a>` : ''}</div></section>`;
    $$('[data-say]').forEach(b => b.onclick = () => tts.speak(ex[+b.dataset.say].tts));
    enToggle($('#gv'));
    return;
  }
  const due = gramDue().length; const sts = stations(real ? lv : 5);
  const jump = sessionStorage.getItem('kl.st'); sessionStorage.removeItem('kl.st');
  view().innerHTML = `<section class="band" style="--line:var(--l${real ? lv : 5})"><div class="spread"><h1>Grammar · N${real ? lv : 5}</h1>
    ${Object.keys(S.items).some(k => k.startsWith('g:')) ? `<a class="btn ${due ? 'go' : ''}" href="#grammar-review">${due ? `Grammar review · ${due} due` : 'Grammar review'}</a>` : ''}</div>${fallbackNote(real, lv, 'grammar lessons')}
    <p class="mute">${c.grammar.length} points on ${sts.length} stations. Read a point, then drill it; at 80% it is cleared, and it comes back in grammar review just before you would forget it.</p>
    <div class="stnlist">${sts.map(s => `<div class="stn${s.clear ? ' clear' : ''}" id="stn-${s.n}"><div class="stnhead"><span class="stndot">${s.clear ? '✓' : s.n}</span><div class="grow"><b>${esc(cap(s.name))}</b><div class="small mute">Station ${s.n} · ${s.done} of ${s.pts.length} cleared</div></div></div>
      <div class="list">${s.pts.map(g => `<a href="#grammar-${g.id}"><span class="pdot${pointCleared(g.id) ? ' ok' : S.gram[g.id]?.n ? ' part' : ''}"></span><span class="grow"><b class="jp">${gTitle(g)}</b><br><span class="small mute">${esc(g.meaning)}</span></span>${pointPill(g.id)}</a>`).join('')}</div></div>`).join('')}</div></section>`;
  if (jump) requestAnimationFrame(() => $('#stn-' + jump)?.scrollIntoView({ block: 'start' })); // after the router's scroll to top
}
function drill(g, ex) {
  const back = `#grammar-${g.id}`;
  const end = (r, n) => {
    const sc = n ? r / n : 0; const gr = S.gram[g.id] || (S.gram[g.id] = { n: 0, c: 0 });
    const was = pointCleared(g.id); gr.best = Math.max(gr.best || 0, sc); gr.t = Date.now();
    const iv = review('g:' + g.id, sc >= 1 ? 2 : sc >= 0.7 ? 1 : 0); bump('dr'); save();
    const own = content(g.lv).grammar; const next = own[own.findIndex(x => x.id === g.id) + 1];
    const cleared = pointCleared(g.id);
    view().innerHTML = `<section class="band result">${rin(sc >= 1 ? 'cheer' : cleared ? 'happy' : 'oops')}<h1 class="jp">${gTitle(g)}</h1><div class="big">${r} / ${n}</div>
      <p>${cleared ? (was ? 'Still cleared.' : 'Point cleared.') : 'Not cleared yet: 80% clears a point. Read the examples again, then retry.'}${iv > 0 ? ` It comes back in grammar review ${days(iv)}.` : ''}</p>
      <div class="row" style="justify-content:center">${cleared && next ? `<a class="btn go" href="#grammar-${next.id}">Next point: <span class="jp">${gTitle(next)}</span></a>` : ''}<a class="btn${cleared && next ? '' : ' go'}" href="${back}--drill" id="re">Drill again</a><a class="btn" href="${back}">Back to lesson</a></div></section>`;
    $('#re').onclick = e => { e.preventDefault(); drill(g, ex); };
    if (sc >= 1) { burst(); sfx.depart(); } else if (cleared) sfx.depart(); else sfx.chime();
  };
  const blanks = ownBlanks(g);
  if (g.choices?.length && blanks.length) return particleRound(shuffle([...blanks, ...blanks]).slice(0, Math.min(6, blanks.length * 2)), end, g.title);
  buildRound(shuffle(ex.filter(s => chipsOf(s).length >= 2)), end, g.title);
}
// Guessing before the lesson: errors made while guessing, then corrected, improve later memory (Potts & Shanks 2014).
function pretest(g) {
  const list = sample(ownBlanks(g), 3);
  sessionStorage.setItem('kl.tried', ((sessionStorage.getItem('kl.tried') || '') + ' ' + g.id).trim());
  if (!list.length) { location.hash = 'grammar-' + g.id; return; }
  particleRound(list, (r, n) => { sessionStorage.setItem('kl.try', JSON.stringify({ id: g.id, r, n })); location.hash = 'grammar-' + g.id; }, 'Try it first', { record: false });
}
// One sentence per point that is due, points mixed together. A miss comes back once at the end of the session
// (successive relearning), and every answer updates the point's review schedule like a flashcard.
function grammarReview(anyway) {
  const t = today();
  const all = Object.entries(S.items).filter(([k, r]) => k.startsWith('g:') && r.r && D.grammar.has(k.slice(2)));
  let ids = (anyway ? all : all.filter(([, r]) => r.d <= t)).sort(([, a], [, b]) => recallChance(t - (a.lr ?? t), a.st || 1) - recallChance(t - (b.lr ?? t), b.st || 1)).map(([k]) => k.slice(2));
  ids = anyway ? sample(ids, 10) : ids.slice(0, 15);
  if (!ids.length) {
    const nextDue = all.length ? Math.min(...all.map(([, r]) => r.d)) - t : null;
    view().innerHTML = `<section class="band result"><h1>Grammar review</h1>
      ${all.length ? `<p>Nothing due. The next point comes back ${days(nextDue)}.</p><div class="row" style="justify-content:center"><a class="btn go" href="#grammar-review--any">Practise anyway</a><a class="btn" href="#grammar">All grammar</a></div>`
        : `<p>Points you drill at 70% or better come back here, mixed together, just before you would forget them.</p><div class="row" style="justify-content:center"><a class="btn go" href="#grammar">Pick a point to drill</a></div>`}</section>`;
    return;
  }
  const pick = (id, not) => { const g = D.grammar.get(id); const b = ownBlanks(g).filter(s => s !== not), m = ownBuilds(g).filter(s => s !== not);
    if (g.choices?.length && b.length && (!m.length || Math.random() < 0.6)) return { kind: 'blank', s: sample(b, 1)[0] };
    if (m.length) return { kind: 'build', s: sample(m, 1)[0] };
    const any = ownBlanks(g).concat(ownBuilds(g)); return any.length ? { kind: hasBlank(any[0]) ? 'blank' : 'build', s: any[0] } : null; };
  const items = shuffle(ids.map(id => ({ id, first: true, ...pick(id) })).filter(x => x.s));
  let firstRight = 0, firsts = items.length;
  runRound(items, (it, top, done) => (it.kind === 'blank' ? blankQ : buildQ)(it.s, top, ok => {
    if (!anyway) review('g:' + it.id, ok ? 2 : 0);
    if (it.first) { if (ok) firstRight++; else { const again = pick(it.id, it.s); if (again) items.push({ ...it, ...again, first: false }); } }
    done(ok);
  }), () => {
    bump('gr'); save();
    const nx = Object.entries(S.items).filter(([k, r]) => k.startsWith('g:') && r.r).map(([, r]) => r.d - today()).filter(d => d > 0);
    view().innerHTML = `<section class="band result">${rin(moodOf(firsts ? firstRight / firsts : 1))}<h1>Grammar review</h1><div class="big">${firstRight} / ${firsts}</div><p>right first time${firstRight < firsts ? ', and every miss practised again' : ''}.${!anyway && nx.length ? ` Next review ${days(Math.min(...nx))}.` : ''}</p>
      <div class="row" style="justify-content:center"><a class="btn go" href="#grammar">All grammar</a><a class="btn" href="#home">Home</a></div></section>`;
    if (firstRight === firsts) { burst(); sfx.depart(); } else sfx.chime();
  }, anyway ? 'Practice' : 'Review');
}

// ------------------------------------------------------------------ reading
// How much of a text you already know. Readers follow a text adequately from about 95% of its words and
// comfortably from 98% (Laufer & Ravenhorst-Kalovski 2010). Only dictionary words count here, not particles,
// so the figure is on the strict side.
export function coverage(st) {
  const toks = st.lines.flatMap(l => l.t).filter(t => typeof t === 'object' && t.w && D.byId.has(t.w));
  const known = toks.filter(t => status(t.w) >= 2).length;
  const unknown = [...new Set(toks.filter(t => status(t.w) < 2).map(t => t.w))];
  const pct = toks.length ? known / toks.length : 1;
  const label = pct >= 0.98 ? 'Easy read' : pct >= 0.95 ? 'Readable' : pct >= 0.9 ? 'A stretch' : 'Learn words first';
  return { pct, unknown, label, cls: pct >= 0.98 ? 'ok' : pct >= 0.95 ? 'mid' : 'low' };
}
const covPill = cv => `<span class="pill cov ${cv.cls}" title="${cv.label}">${Math.floor(cv.pct * 100)}% known</span>`;
function covPanel(st) {
  const cv = coverage(st); const tt = st.title.map(t => typeof t === 'string' ? t : t.p.map(p => p[0]).join('')).join('');
  return `<div class="covbox ${cv.cls}"><div class="grow"><div class="spread small"><b>${cv.label}</b><span>${Math.floor(cv.pct * 100)}% of the words are ones you know</span></div>
    <div class="meter"><i style="width:${(cv.pct * 100).toFixed(1)}%"></i><b style="left:95%"></b><b style="left:98%"></b></div></div>
    ${cv.unknown.length && cv.pct < 0.98 ? `<button class="btn small" id="prelearn" data-title="${esc(tt)}">Learn the ${cv.unknown.length} new word${cv.unknown.length === 1 ? '' : 's'} first</button>` : ''}</div>`;
}
function wirePrelearn(st) { const b = $('#prelearn'); if (b) b.onclick = () => startSet('Words in ' + b.dataset.title, coverage(st).unknown); }
function storyList(kind, title, blurb) {
  const { c, real, lv } = lvContent(); const list = c.stories.filter(s => s.kind === kind);
  view().innerHTML = `<section class="band"><h1>${title} · N${real ? lv : 5}</h1>${fallbackNote(real, lv, kind === 'reading' ? 'readings' : 'dialogues')}<p class="mute">${blurb}</p>
    <div class="list">${list.map(s => { const r = S.stories[s.id]; return `<a href="#${kind}-${s.id}"><span class="grow"><b class="jp" style="font-size:19px">${tokensHTML(s.title, { plain: true })}</b><br><span class="small mute">${esc(s.en)} · ${s.lines.length} lines · ${s.qs.length} questions</span></span>${covPill(coverage(s))}${r ? `<span class="pill">${r.score}/${r.n}</span>` : ''}</a>`; }).join('')}</div>
    ${kind === 'listening' ? '<h2 style="margin-top:26px">Quick listening</h2><p class="mute">Hear a sentence, pick what it means. Ten rounds from the example sentences.</p><a class="btn go" href="#listening-quick">Start quick listening</a>' : ''}</section>`;
}
function questions(st, root, after) {
  let answered = 0, score = 0;
  root.innerHTML = st.qs.map((q, qi) => `<div class="panel" style="margin-top:12px"><div class="row" style="flex-wrap:nowrap;align-items:flex-start">${playBtn(`data-q="${qi}"`)}<div><div class="jp" style="font-size:20px;line-height:2">${tokensHTML(q.q.t)}</div><div class="en">${esc(q.q.en)}</div></div></div>
    <div class="opts" style="margin-top:10px">${q.o.map((o, oi) => `<button class="opt jp" data-qi="${qi}" data-oi="${oi}" style="font-size:19px">${tokensHTML(o, { plain: true })}</button>`).join('')}</div></div>`).join('') + '<div id="qres" style="margin-top:14px"></div>';
  $$('[data-q]', root).forEach(b => b.onclick = () => tts.speak(st.qs[+b.dataset.q].q.tts));
  $$('.opt', root).forEach(b => b.onclick = () => {
    const q = st.qs[+b.dataset.qi]; const ok = +b.dataset.oi === q.a;
    $$(`.opt[data-qi="${b.dataset.qi}"]`, root).forEach(x => { x.disabled = true; if (+x.dataset.oi === q.a) x.classList.add('right'); });
    if (!ok) { b.classList.add('wrong'); sfx.bad(); } else { score++; sfx.ok(); }
    for (const t of q.q.t) if (typeof t === 'object' && t.w) practice(t.w, ok);
    if (++answered === st.qs.length) {
      S.stories[st.id] = { score, n: st.qs.length, t: Date.now() }; addXP(score * 4); bump('st'); save();
      $('#qres').innerHTML = `<div class="note spread"><span><b>${score} / ${st.qs.length}</b>${score === st.qs.length ? ' · full marks' : ''}. Now that you understand it, shadow it: listen and repeat each line.</span><a class="btn go small" href="#speaking-story-${st.id}">Shadow it</a></div>`;
      if (score === st.qs.length) { burst(); sfx.depart(); } else sfx.chime();
      after && after();
    }
  });
}
export function viewReading(arg) {
  const st = findStory(arg, 'reading');
  if (!st) return storyList('reading', 'Reading', 'Short passages. Tap any word for its entry; furigana follows your setting. The % shows how many of the words you already know.');
  view().innerHTML = `<section class="band story" id="rv"><a class="btn small" href="#reading">← All readings</a>
    <div class="spread" style="margin-top:14px"><div><h1 class="jp">${tokensHTML(st.title)}</h1><p class="mute">${esc(st.en)}</p></div><div class="row"><button class="btn small" id="entog"></button><button class="btn small" id="all">Read aloud</button>${S.stories[st.id] ? `<a class="btn small" href="#speaking-story-${st.id}">Shadow it</a>` : ''}</div></div>
    ${covPanel(st)}
    <div class="panel">${st.lines.map(line).join('')}</div><h2 style="margin-top:22px">Questions</h2><div id="qs"></div></section>`;
  $$('[data-say]').forEach(b => b.onclick = () => tts.speak(st.lines[+b.dataset.say].tts));
  const ok_ = alive(); $('#all').onclick = async () => { for (const ln of st.lines) { if (!ok_()) break; await tts.speak(ln.tts); } };
  enToggle($('#rv')); wirePrelearn(st);
  questions(st, $('#qs'));
}

// ------------------------------------------------------------------ listening
export function viewListening(arg) {
  if (arg === 'quick') return quick();
  const st = findStory(arg, 'listening');
  if (!st) return storyList('listening', 'Listening', 'Listen first, answer, then read the script. Two voices play the two speakers where your device has them.');
  let stop = false;
  view().innerHTML = `<section class="band story" id="lv"><a class="btn small" href="#listening">← All dialogues</a>
    <h1 class="jp" style="margin-top:14px">${tokensHTML(st.title)}</h1><p class="mute">${esc(st.en)}</p>
    ${covPanel(st)}
    <div class="row"><button class="btn go" id="play">▶ Play dialogue</button><div class="seg" id="spd">${[0.7, 0.9, 1.1].map(r => `<button data-r="${r}" aria-pressed="${Math.abs(S.settings.rate - r) < 0.05}">${r === 0.7 ? 'Slow' : r === 0.9 ? 'Normal' : 'Fast'}</button>`).join('')}</div>${S.stories[st.id] ? `<a class="btn small" href="#speaking-story-${st.id}">Shadow it</a>` : ''}</div>
    <h2 style="margin-top:22px">Questions</h2><div id="qs"></div>
    <details id="scr" style="margin-top:18px"><summary>Script</summary><div class="panel"><button class="btn small" id="entog" style="margin-bottom:8px"></button>${st.lines.map(line).join('')}</div></details></section>`;
  const ok_ = alive(); const play = async () => { stop = false; for (const ln of st.lines) { if (stop || !ok_()) break; await tts.speak(ln.tts, { alt: ln.sp === 'B' }); await new Promise(r => setTimeout(r, 350)); } };
  $('#play').onclick = play;
  $$('#spd button').forEach(b => b.onclick = () => { S.settings.rate = +b.dataset.r; save(); $$('#spd button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $$('[data-say]').forEach(b => b.onclick = () => tts.speak(st.lines[+b.dataset.say].tts, { alt: st.lines[+b.dataset.say].sp === 'B' }));
  enToggle($('#scr')); wirePrelearn(st);
  questions(st, $('#qs'), () => { $('#scr').open = true; });
  return () => { stop = true; };
}
function quick() {
  const { c } = lvContent(); const pool = c.sentences; const list = sample(pool, 10); let i = 0, right = 0; const ok_ = alive();
  const ask = () => {
    if (!ok_()) return;
    if (i >= list.length) { addXP(right * 2); save(); view().innerHTML = `<section class="band result">${rin(moodOf(right / list.length))}<h1>Quick listening</h1><div class="big">${right} / ${list.length}</div><div class="row" style="justify-content:center;margin-top:12px"><button class="btn go" id="re">Again</button><a class="btn" href="#listening">Dialogues</a></div></section>`; $('#re').onclick = quick; if (right >= 9) { burst(); sfx.depart(); } else sfx.chime(); return; }
    const s = list[i]; const opts = shuffle([s, ...sample(pool.filter(x => x.id !== s.id && x.en !== s.en), 3)]);
    view().innerHTML = `<section class="band stage"><div class="progressline"><span>${i + 1} / ${list.length}</span><div class="meter"><i style="width:${i / list.length * 100}%"></i></div><span>${right} ✓</span></div>
      <button class="mic" id="play" aria-label="Play again"><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/></svg></button><p class="mute">What did you hear?</p>
      <div class="opts" style="grid-template-columns:minmax(0,1fr)">${opts.map(o => `<button class="opt" data-id="${o.id}" style="font-size:17px">${esc(o.en)}</button>`).join('')}</div><div id="show" class="sent jp" style="text-align:center"></div></section>`;
    const play = () => tts.speak(s.tts); $('#play').onclick = play; play();
    $$('.opt').forEach(b => b.onclick = () => {
      const ok = b.dataset.id === s.id; if (ok) { right++; sfx.ok(); } else { b.classList.add('wrong'); sfx.bad(); }
      $$('.opt').forEach(x => { x.disabled = true; if (x.dataset.id === s.id) x.classList.add('right'); });
      $('#show').innerHTML = tokensHTML(s.t);
      for (const t of s.t) if (typeof t === 'object' && t.w) practice(t.w, ok);
      i++; setTimeout(ask, ok ? 1800 : 3000);
    });
  };
  ask();
}

// ------------------------------------------------------------------ speaking
// A random set of sentences, or every line of a story in order (#speaking-story-<id>) to shadow after reading it:
// shadowing helped listening only when done after the content was understood (Hamada 2014).
export function viewSpeaking(arg) {
  const { c, real, lv } = lvContent();
  const story = arg && arg.startsWith('story-') ? findStory(arg.slice(6)) : null;
  const list = story ? story.lines : sample(c.sentences.filter(s => s.jp.length <= (lv <= 3 ? 30 : 24)), 8); let i = 0, total = 0;
  const canMic = stt.kind !== 'none' || !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  const back = story ? `#${story.kind}-${story.id}` : '#home';
  const ask = () => {
    if (i >= list.length) {
      const avg = Math.round(total / list.length * 100);
      view().innerHTML = `<section class="band result">${rin(moodOf(avg / 100))}<h1>${story ? 'Shadowing done' : 'Speaking'}</h1><div class="big">${avg}%</div><p>average match over ${list.length} sentences</p><div class="row" style="justify-content:center">${story ? `<a class="btn go" href="${back}">Back to the story</a><button class="btn" id="re">Shadow again</button>` : '<button class="btn go" id="re">New set</button><a class="btn" href="#home">Home</a>'}</div></section>`;
      $('#re').onclick = () => viewSpeaking(arg); if (avg >= 90) { burst(); sfx.depart(); } else sfx.chime(); return;
    }
    const s = list[i]; let stopper = null, listening = false; const opt = { alt: s.sp === 'B' };
    view().innerHTML = `<section class="band">${i === 0 && !story ? fallbackNote(real, lv, 'speaking sets') : ''}${story ? `<a class="btn small" href="${back}">← <span class="jp">${tokensHTML(story.title, { plain: true })}</span></a>` : ''}<div class="stage">
      <div class="progressline"><span>${story ? 'Shadowing ' : ''}${i + 1} / ${list.length}</span><div class="meter"><i style="width:${i / list.length * 100}%"></i></div></div>
      <div class="card qcard" style="min-height:240px"><div class="sent jp">${s.sp ? `<span class="sp ${s.sp}">${s.sp}</span>` : ''}${tokensHTML(s.t)}</div><div class="en">${esc(s.en)}</div>
        <div class="row" style="justify-content:center"><button class="btn small" id="hear">▶ Listen</button><button class="btn small" id="slow">▶ Slowly</button></div></div>
      <button class="mic" id="mic" aria-label="Speak"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0h-2a4 4 0 0 1-8 0zM11 17h2v4h-2z"/></svg></button>
      <p class="mute" id="mstate" style="text-align:center">${canMic ? 'Listen, then tap the mic and repeat the sentence.' : 'Speech recognition isn\'t available here. Listen, say it aloud, then rate yourself.'}</p>
      <div id="heard" class="jp" style="font-size:20px;text-align:center;min-height:1.6em"></div>
      <div class="row" id="self" style="justify-content:center"><button class="btn" data-sr="0.4">Struggled</button><button class="btn" data-sr="0.75">Mostly</button><button class="btn go" data-sr="1">Nailed it</button></div></div></section>`;
    $('#hear').onclick = () => tts.speak(s.tts, opt); $('#slow').onclick = () => tts.speak(s.tts, { ...opt, rate: 0.6 });
    if (story) tts.speak(s.tts, opt);
    const finish = (sc, marks) => {
      total += sc; addXP(Math.round(sc * 5)); bump('sp'); save(); (sc >= 0.75 ? sfx.ok : sfx.tap)();
      for (const t of s.t) if (typeof t === 'object' && t.w) practice(t.w, sc >= 0.75);
      if (marks) $('#heard').innerHTML = `<div class="tokscore">${marks.map(([t, ok]) => `<span class="${ok ? 'ok' : 'miss'}">${esc(t)}</span>`).join('')}</div><div class="small mute">${Math.round(sc * 100)}% of the sentence recognised</div>`;
      $('#self').innerHTML = `<button class="btn" id="retry">Try again</button><button class="btn go" id="nx">Next</button>`;
      $('#retry').onclick = () => { total -= sc; ask(); }; $('#nx').onclick = () => { i++; ask(); };
    };
    $$('[data-sr]').forEach(b => b.onclick = () => finish(+b.dataset.sr));
    $('#mic').onclick = () => {
      if (listening) { stopper && stopper(); return; }
      tts.stop(); listening = true; $('#mic').classList.add('on'); $('#mstate').textContent = 'Listening… tap again when done';
      stopper = stt.listen({
        onPartial: t => { $('#heard').textContent = t; },
        onDone: (text) => { listening = false; $('#mic').classList.remove('on'); if (!text) { $('#mstate').textContent = 'Nothing heard. Tap the mic and try again, or rate yourself.'; return; } const r = scoreSpeech(s.t, text); $('#mstate').textContent = 'You said: ' + text; finish(r.score, r.marks); },
        onError: e => { listening = false; $('#mic').classList.remove('on'); $('#mstate').textContent = e === 'not_granted' || e === 'not-allowed' ? 'Microphone not allowed here. Say it aloud and rate yourself.' : 'Speech recognition isn\'t available here. Say it aloud and rate yourself.'; }
      });
    };
  };
  ask();
}

// ------------------------------------------------------------------ how the app teaches, and why
const METHOD = [
  ['Spaced reviews, timed for you', 'Flashcards and grammar points come back just before you would forget them. The scheduler is FSRS, which models each card\'s memory and aims for 90% recall (you can pick 85–95% in Progress).',
    'Spacing out study beats cramming for second-language vocabulary across 48 experiments (Kim & Webb 2022). In an open benchmark of about 350 million Anki reviews, FSRS predicted forgetting better than the older SM-2 method for 99.6% of users.'],
  ['Recall, not recognition', 'Cards ask you to produce the answer before you see it, and the Type it mode and Hear & Type check what you produce.',
    'Practice tests beat restudying (Rowland 2014, g = 0.50). Recall tests helped more than multiple choice (0.61 vs 0.29), and feedback after answers roughly doubled the gain (0.73 vs 0.39).'],
  ['Guess first', 'New cards say "have a guess", and an undrilled grammar point offers three questions before the lesson.',
    'Making a wrong guess and then seeing the answer improved later memory compared with studying the answer straight away (Potts & Shanks 2014).'],
  ['Get it right once, then come back', 'A missed card or grammar point returns in the same session until you get it, then again on later days.',
    'Successive relearning, practising each item until you recall it and repeating that in later spaced sessions, raised course exam results by about a letter grade (Rawson, Dunlosky & Sciartelli 2013).'],
  ['One point at a time, then mixed', 'Drills practise one grammar point. Grammar review mixes the points you have cleared.',
    'For Spanish verb endings, mixed practice beat one-at-a-time practice once the rules had been introduced and practice ran over more than one session (d = .53 to .79), but not when mixing started on day one (Pan et al. 2019).'],
  ['Know the words before you read', 'Each reading and dialogue shows how many of its words you know, and can turn the new ones into a flashcard set.',
    'Readers understand a text adequately at about 95% of its words and comfortably at 98% (Laufer & Ravenhorst-Kalovski 2010). The app counts only dictionary words, so its figure is strict.'],
  ['Understand, then shadow', 'After you answer a story\'s questions, Shadow it plays each line for you to repeat.',
    'In a one-month classroom study, shadowing improved listening only when learners did it after studying the text\'s words and meaning (Hamada 2014).'],
  ['Train the ear for length', 'Sound Twins plays words that differ only by a long vowel or small っ, in different voices and speeds.',
    'Training with many voices helped Japanese listeners learn the English r/l contrast, and the gain carried over to new voices and lasted months (Lively et al. 1994). For hearing Japanese vowel length the evidence is weaker (Hirata et al. 2006 found gains only in slow speech), so treat it as a short warm-up.'],
  ['Games for coming back, not instead of studying', 'Daily ticket quests, station stamps and rail ranks reward doing the real practice. There is no leaderboard.',
    'Across studies, gamification had small positive effects on learning (g = .49), motivation (.36) and behaviour (.25). A story frame helped behaviour most (Sailer & Homner 2020), which is why the rewards here hang on a rail journey.'],
  ['A friendly face, kept out of the way', 'Rin, the little train, greets you on Home and after each session, and the default design uses warm colours. Home\'s railway map shows your real progress in every design, and the study screens stay plain.',
    'Across 33 groups of learners, faces on non-human figures and pleasant colours helped people remember (d = .39) and understand (.32) what they studied (Brom, Stárková & D\'Mello 2018). But interesting extras placed beside the material lowered learning across 58 studies (Sundararajan & Adesope 2020), so the decoration stays off the cards.']];
export function viewMethod() {
  view().innerHTML = `<section class="band method"><a class="btn small" href="#learn">← Learn</a><h1 style="margin-top:14px">How Kotoba Line teaches</h1>
    <p class="lede">The honest summary first: no app makes Japanese fast. What the research does show is how to get more out of each minute. These are the methods this app uses, and what each one rests on.</p>
    <ol class="steps">${METHOD.map(([t, what, why]) => `<li><h3>${esc(t)}</h3><p>${esc(what)}</p><p class="small mute">${esc(why)}</p></li>`).join('')}</ol>
    <div class="note"><b>What this app can't do for you:</b> talk with people. Speaking and listening grow fastest in real conversation, so use the app to build the words and grammar you need for it, not as a replacement.</div>
    <p class="small mute" style="margin-top:14px">Full references with links are in docs/LEARNING.md in the app's repository.</p></section>`;
}
