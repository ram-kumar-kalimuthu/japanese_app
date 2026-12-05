import { alive, D, S, $, $$, esc, content, tts, stt, tokensHTML, playBtn, toast, sample, shuffle, scoreSpeech, practice, save, addXP, lvPill } from './core.js';
import { particleRound, buildRound, chipsOf } from './games.js';

const view = () => $('#view');
// a story linked from another level still opens (ids are unique across levels)
const findStory = (id, kind) => Object.values(D.lv).flatMap(c => c.stories).find(s => s.id === id && s.kind === kind);
function lvContent() { const lv = S.settings.level; const c = content(lv); return { c: c || content(5), real: !!c, lv }; }
const fallbackNote = (real, lv, what) => real ? '' : `<p class="note">N${lv} ${what} are not written yet, so this shows N5. Words and kanji for N${lv} are complete in Flashcards, Games and the Dictionary.</p>`;
const line = (ln, i) => `<div class="ln"><div class="row" style="flex-wrap:nowrap;align-items:flex-start">${playBtn(`data-say="${i}"`)}<div><div class="sent jp">${ln.sp ? `<span class="sp ${ln.sp}">${ln.sp}</span>` : ''}${tokensHTML(ln.t)}</div><div class="en">${esc(ln.en)}</div></div></div></div>`;
function enToggle(root) {
  const b = $('#entog'); if (!b) return;
  const set = () => { root.classList.toggle('hide-en', !S.settings.showEn); b.textContent = S.settings.showEn ? 'Hide English' : 'Show English'; };
  b.onclick = () => { S.settings.showEn = !S.settings.showEn; save(); set(); }; set();
}

// ------------------------------------------------------------------ grammar
export const gTitle = g => tokensHTML(g.ti || [g.title], { plain: true });
export function viewGrammar(arg) {
  const { c, real, lv } = lvContent();
  const [id, mode] = (arg || '').split('--');
  if (id && D.grammar.get(id)) {
    const g = D.grammar.get(id); const ex = g.ex.map(x => D.sent.get(x));
    if (mode === 'drill') return drill(g, ex);
    const own = content(g.lv).grammar; // a point linked from another level keeps its own level's order
    const gi = own.findIndex(x => x.id === id); const prev = own[gi - 1], next = own[gi + 1];
    const st = S.gram[id];
    const see = (g.see || []).map(x => D.grammar.get(x)).filter(Boolean);
    view().innerHTML = `<section class="band" id="gv"><a class="btn small" href="#grammar">← All grammar</a>
      <div class="spread" style="margin-top:14px"><h1 class="jp">${gTitle(g)}</h1><span class="row">${lvPill(g.lv)}<span class="pill">${st ? `drilled ${st.n}× · ${Math.round(st.c / st.n * 100)}%` : 'not drilled yet'}</span></span></div>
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
  view().innerHTML = `<section class="band"><h1>Grammar · N${real ? lv : 5}</h1>${fallbackNote(real, lv, 'grammar lessons')}
    <p class="mute">${c.grammar.length} points in a sensible order. Each one's examples are the same sentences the games and drills use.</p>
    <div class="list">${c.grammar.map((g, i) => { const st = S.gram[g.id]; return `<a href="#grammar-${g.id}"><span class="mute" style="width:2em">${i + 1}</span><span class="grow"><b class="jp">${gTitle(g)}</b><br><span class="small mute">${esc(g.meaning)}</span></span>${st ? `<span class="pill">${Math.round(st.c / st.n * 100)}%</span>` : ''}</a>`; }).join('')}</div></section>`;
}
function drill(g, ex) {
  const back = `#grammar-${g.id}`;
  const end = (r, n) => { view().innerHTML = `<section class="band result"><h1 class="jp">${gTitle(g)}</h1><div class="big">${r} / ${n}</div><p>${r === n ? 'Clean sweep.' : 'Read the examples again, then retry.'}</p><div class="row" style="justify-content:center"><a class="btn go" href="${back}--drill" id="re">Again</a><a class="btn" href="${back}">Back to lesson</a></div></section>`; $('#re').onclick = e => { e.preventDefault(); drill(g, ex); }; };
  const blanks = ex.filter(s => s.g[0] === g.id && s.t.some(t => typeof t === 'object' && t.b)); // a blank always tests the point a sentence is filed under
  if (g.choices?.length && blanks.length) return particleRound(shuffle([...blanks, ...blanks]).slice(0, Math.min(6, blanks.length * 2)), end, g.title);
  buildRound(shuffle(ex.filter(s => chipsOf(s).length >= 2)), end, g.title);
}

// ------------------------------------------------------------------ reading
function storyList(kind, title, blurb) {
  const { c, real, lv } = lvContent(); const list = c.stories.filter(s => s.kind === kind);
  view().innerHTML = `<section class="band"><h1>${title} · N${real ? lv : 5}</h1>${fallbackNote(real, lv, kind === 'reading' ? 'readings' : 'dialogues')}<p class="mute">${blurb}</p>
    <div class="list">${list.map(s => { const r = S.stories[s.id]; return `<a href="#${kind}-${s.id}"><span class="grow"><b class="jp" style="font-size:19px">${tokensHTML(s.title, { plain: true })}</b><br><span class="small mute">${esc(s.en)} · ${s.lines.length} lines · ${s.qs.length} questions</span></span>${r ? `<span class="pill">${r.score}/${r.n}</span>` : ''}</a>`; }).join('')}</div>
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
    if (!ok) b.classList.add('wrong'); else score++;
    for (const t of q.q.t) if (typeof t === 'object' && t.w) practice(t.w, ok);
    if (++answered === st.qs.length) {
      S.stories[st.id] = { score, n: st.qs.length, t: Date.now() }; addXP(score * 4); save();
      $('#qres').innerHTML = `<div class="note"><b>${score} / ${st.qs.length}</b> ${score === st.qs.length ? '· full marks' : ''}</div>`;
      after && after();
    }
  });
}
export function viewReading(arg) {
  const st = findStory(arg, 'reading');
  if (!st) return storyList('reading', 'Reading', 'Short passages. Tap any word for its entry; furigana follows your setting.');
  view().innerHTML = `<section class="band story" id="rv"><a class="btn small" href="#reading">← All readings</a>
    <div class="spread" style="margin-top:14px"><div><h1 class="jp">${tokensHTML(st.title)}</h1><p class="mute">${esc(st.en)}</p></div><div class="row"><button class="btn small" id="entog"></button><button class="btn small" id="all">Read aloud</button></div></div>
    <div class="panel">${st.lines.map(line).join('')}</div><h2 style="margin-top:22px">Questions</h2><div id="qs"></div></section>`;
  $$('[data-say]').forEach(b => b.onclick = () => tts.speak(st.lines[+b.dataset.say].tts));
  const ok_ = alive(); $('#all').onclick = async () => { for (const ln of st.lines) { if (!ok_()) break; await tts.speak(ln.tts); } };
  enToggle($('#rv'));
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
    <div class="row"><button class="btn go" id="play">▶ Play dialogue</button><div class="seg" id="spd">${[0.7, 0.9, 1.1].map(r => `<button data-r="${r}" aria-pressed="${Math.abs(S.settings.rate - r) < 0.05}">${r === 0.7 ? 'Slow' : r === 0.9 ? 'Normal' : 'Fast'}</button>`).join('')}</div></div>
    <h2 style="margin-top:22px">Questions</h2><div id="qs"></div>
    <details id="scr" style="margin-top:18px"><summary>Script</summary><div class="panel"><button class="btn small" id="entog" style="margin-bottom:8px"></button>${st.lines.map(line).join('')}</div></details></section>`;
  const ok_ = alive(); const play = async () => { stop = false; for (const ln of st.lines) { if (stop || !ok_()) break; await tts.speak(ln.tts, { alt: ln.sp === 'B' }); await new Promise(r => setTimeout(r, 350)); } };
  $('#play').onclick = play;
  $$('#spd button').forEach(b => b.onclick = () => { S.settings.rate = +b.dataset.r; save(); $$('#spd button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $$('[data-say]').forEach(b => b.onclick = () => tts.speak(st.lines[+b.dataset.say].tts, { alt: st.lines[+b.dataset.say].sp === 'B' }));
  enToggle($('#scr'));
  questions(st, $('#qs'), () => { $('#scr').open = true; });
  return () => { stop = true; };
}
function quick() {
  const { c } = lvContent(); const pool = c.sentences; const list = sample(pool, 10); let i = 0, right = 0; const ok_ = alive();
  const ask = () => {
    if (!ok_()) return;
    if (i >= list.length) { addXP(right * 2); save(); view().innerHTML = `<section class="band result"><h1>Quick listening</h1><div class="big">${right} / ${list.length}</div><div class="row" style="justify-content:center;margin-top:12px"><button class="btn go" id="re">Again</button><a class="btn" href="#listening">Dialogues</a></div></section>`; $('#re').onclick = quick; return; }
    const s = list[i]; const opts = shuffle([s, ...sample(pool.filter(x => x.id !== s.id && x.en !== s.en), 3)]);
    view().innerHTML = `<section class="band stage"><div class="progressline"><span>${i + 1} / ${list.length}</span><div class="meter"><i style="width:${i / list.length * 100}%"></i></div><span>${right} ✓</span></div>
      <button class="mic" id="play" aria-label="Play again"><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/></svg></button><p class="mute">What did you hear?</p>
      <div class="opts" style="grid-template-columns:minmax(0,1fr)">${opts.map(o => `<button class="opt" data-id="${o.id}" style="font-size:17px">${esc(o.en)}</button>`).join('')}</div><div id="show" class="sent jp" style="text-align:center"></div></section>`;
    const play = () => tts.speak(s.tts); $('#play').onclick = play; play();
    $$('.opt').forEach(b => b.onclick = () => {
      const ok = b.dataset.id === s.id; if (ok) right++; else b.classList.add('wrong');
      $$('.opt').forEach(x => { x.disabled = true; if (x.dataset.id === s.id) x.classList.add('right'); });
      $('#show').innerHTML = tokensHTML(s.t);
      for (const t of s.t) if (typeof t === 'object' && t.w) practice(t.w, ok);
      i++; setTimeout(ask, ok ? 1800 : 3000);
    });
  };
  ask();
}

// ------------------------------------------------------------------ speaking
export function viewSpeaking() {
  const { c, real, lv } = lvContent();
  const list = sample(c.sentences.filter(s => s.jp.length <= (lv <= 3 ? 30 : 24)), 8); let i = 0, total = 0;
  const canMic = stt.kind !== 'none' || !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  const ask = () => {
    if (i >= list.length) { view().innerHTML = `<section class="band result"><h1>Speaking</h1><div class="big">${Math.round(total / list.length * 100)}%</div><p>average match over ${list.length} sentences</p><div class="row" style="justify-content:center"><button class="btn go" id="re">New set</button><a class="btn" href="#home">Home</a></div></section>`; $('#re').onclick = viewSpeaking; return; }
    const s = list[i]; let stopper = null, listening = false;
    view().innerHTML = `<section class="band">${i === 0 ? fallbackNote(real, lv, 'speaking sets') : ''}<div class="stage">
      <div class="progressline"><span>${i + 1} / ${list.length}</span><div class="meter"><i style="width:${i / list.length * 100}%"></i></div></div>
      <div class="card" style="cursor:default;min-height:240px"><div class="sent jp">${tokensHTML(s.t)}</div><div class="en">${esc(s.en)}</div>
        <div class="row" style="justify-content:center"><button class="btn small" id="hear">▶ Listen</button><button class="btn small" id="slow">▶ Slowly</button></div></div>
      <button class="mic" id="mic" aria-label="Speak"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0h-2a4 4 0 0 1-8 0zM11 17h2v4h-2z"/></svg></button>
      <p class="mute" id="mstate" style="text-align:center">${canMic ? 'Listen, then tap the mic and repeat the sentence.' : 'Speech recognition isn\'t available here. Listen, say it aloud, then rate yourself.'}</p>
      <div id="heard" class="jp" style="font-size:20px;text-align:center;min-height:1.6em"></div>
      <div class="row" id="self" style="justify-content:center"><button class="btn" data-sr="0.4">Struggled</button><button class="btn" data-sr="0.75">Mostly</button><button class="btn go" data-sr="1">Nailed it</button></div></div></section>`;
    $('#hear').onclick = () => tts.speak(s.tts); $('#slow').onclick = () => tts.speak(s.tts, { rate: 0.6 });
    const finish = (sc, marks) => {
      total += sc; addXP(Math.round(sc * 5)); save();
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
