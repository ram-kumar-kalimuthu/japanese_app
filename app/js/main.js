import { nav, D, S, LEVELS, $, $$, esc, loadData, save, onChange, sync, tts, stt, wordsAt, kanjiAt, content, status, queue, todayStats, streak, toast, replaceStore, mergeStores, dayKey, today, gTitle } from './core.js';
import { viewCards, viewKana, viewKanji, viewWords } from './study.js';
import { viewGames } from './games.js';
import { viewGrammar, viewReading, viewListening, viewSpeaking, viewMethod } from './learn.js';
import { initFun, stations, nextStop, rank, RANKS, questsToday, QUEST_XP, allStamps, stampSVG, ICON, cap, rin } from './fun.js';
import { sfx } from './sfx.js';

const view = $('#view');
let cleanup = null;

function setLevel(lv) {
  S.settings.level = lv; document.documentElement.dataset.lv = lv; save(); renderTop(); route();
}
const SND = on => `<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/>${on ? '<path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' : '<path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'}</svg>`;
function renderTop() {
  document.documentElement.dataset.lv = S.settings.level;
  $('#levels').innerHTML = LEVELS.map(l => `<button style="--c:var(--l${l})" aria-pressed="${S.settings.level === l}" data-lv="${l}">N${l}</button>`).join('');
  $$('#levels button').forEach(b => b.onclick = () => setLevel(+b.dataset.lv));
  const t = todayStats(), st = streak();
  $('#xpbox').innerHTML = `<svg class="flame" viewBox="0 0 24 24"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9z"/></svg><b>${st}</b><span>day${st === 1 ? '' : 's'} · ${t.xp} XP</span>`;
  const snd = $('#snd'); const on = S.settings.sound !== false;
  snd.innerHTML = SND(on); snd.setAttribute('aria-pressed', on); snd.setAttribute('aria-label', on ? 'Sound effects on' : 'Sound effects off');
}
onChange(renderTop);

const ic = k => `<img class="ic" src="img/ic-${k}.png" alt="" width="58" height="58">`; // rendered by tools/render_assets.mjs
const MODS = [
  ['kana', 'Kana', 'Hiragana & katakana'], ['cards', 'Flashcards', 'Spaced repetition'], ['games', 'Games', '7 games, one word list'],
  ['grammar', 'Grammar', 'Stations, drills, review'], ['reading', 'Reading', 'Short passages'], ['listening', 'Listening', 'Dialogues'],
  ['speaking', 'Speaking', 'Shadow & check'], ['kanji', 'Kanji', 'By level'], ['words', 'Dictionary', 'Every word, one entry']];

function levelStats(lv) {
  const ws = wordsAt(lv); let known = 0, seen = 0;
  for (const v of ws) { const s = status(v.id); if (s >= 2) known++; else if (s === 1) seen++; }
  return { total: ws.length, known, seen, pct: ws.length ? known / ws.length : 0 };
}
const gramDue = () => Object.entries(S.items).filter(([k, r]) => k.startsWith('g:') && r.r && r.d <= today() && D.grammar.has(k.slice(2))).length;
const trainSVG = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="${ICON.train}" transform="translate(-12 -12)" fill="currentColor"/></g>`;

// ------------------------------------------------------------------ home: today's ride on the current level's line
function viewHome() {
  const lv = S.settings.level, c = content(lv);
  const q = queue(wordsAt(lv).map(v => v.id)), t = todayStats(), st = streak(), rk = rank();
  const gd = gramDue(), ns = nextStop(lv), qs = questsToday(), ls = levelStats(lv);
  const goal = 50, gp = Math.min(100, Math.round(t.xp / goal * 100));
  const own = c ? c.grammar : []; const pi = ns.point ? own.indexOf(ns.point) : -1;
  const prev = own[pi - 1], next = own[pi + 1];
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const rpct = rk.next ? Math.round((rk.xp - rk.from) / (rk.next - rk.from) * 100) : 100;
  view.innerHTML = `<section class="band home">
    <div class="homehead"><div><div class="eyebrow">${esc(date)}</div><h1>Today on the N${lv} line</h1></div>
      <a class="rankchip" href="#progress"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON.train}"/></svg><div><b>${esc(rk.name)}</b><div class="meter"><i style="width:${rpct}%"></i></div><small>${rk.xp.toLocaleString()} XP${rk.next ? ` · ${(rk.next - rk.xp).toLocaleString()} to ${esc(rk.nextName)}` : ''}</small></div></a></div>
    ${c ? `<div class="world" id="world" role="img" aria-label="N${lv} line: ${stations(lv).filter(s => s.clear).length} of ${stations(lv).length} stations cleared"></div><div class="route" id="route" hidden></div>
    ${ns.point ? `<a class="sign" href="#grammar-${ns.point.id}" aria-label="Next stop: ${esc(ns.point.title)}, ${esc(ns.point.meaning)}">
      <div class="sign-top"><span>Next stop · station ${ns.station.n} of ${ns.all.length}</span><span class="small">${esc(cap(ns.station.name))}</span></div>
      <div class="sign-name jp${ns.point.title.length > 10 ? ' long' : ''}">${gTitle(ns.point)}</div><div class="sign-sub">${esc(ns.point.meaning)}</div>
      <div class="sign-bar"><span class="jp">${prev ? '← ' + gTitle(prev) : ''}</span><span class="jp">${next ? gTitle(next) + ' →' : ''}</span></div></a>`
      : `<div class="sign done"><div class="sign-name">Line complete</div><div class="sign-sub">Every N${lv} station is cleared. ${lv > 2 ? `Change at N${lv - 1} when you're ready.` : 'Keep the points fresh in grammar review.'}</div></div>`}` : ''}
    <div class="homegrid">
      <div class="today"><img class="peek" src="img/rin-${t.xp >= goal ? 'cheer' : 'happy'}.png" alt="" width="96" height="96"><h2>Cards for today</h2>
        <div class="nums"><div><div class="big">${q.due.length}</div>reviews due</div><div><div class="big">${q.fresh.length}</div>new words</div>${gd ? `<div><div class="big">${gd}</div>grammar due</div>` : ''}</div>
        <div class="small">${ls.known.toLocaleString()} of ${ls.total.toLocaleString()} N${lv} words known</div>
        <div class="row"><a class="btn go" href="#cards">${q.due.length + q.fresh.length ? 'Start today\'s cards' : 'All caught up · play a game'}</a>${gd ? '<a class="btn ghost" href="#grammar-review">Grammar review</a>' : ''}</div></div>
      <div class="ticket"><div class="tk-head"><b>Today's ticket</b><span>${qs.filter(x => x.claimed).length} of ${qs.length} punched</span></div>
        <ol class="quests">${qs.map(x => `<li class="${x.claimed ? 'punched' : x.done ? 'done' : ''}"><span class="hole" aria-hidden="true"></span><a class="grow" href="${x.go}"><span>${esc(x.t)}</span><small>${x.claimed ? 'Punched · +' + QUEST_XP + ' XP' : `${x.have} / ${x.need} · +${QUEST_XP} XP`}</small></a></li>`).join('')}</ol>
        <div class="tk-foot"><div class="spread small"><span class="streak"><svg class="flame" viewBox="0 0 24 24"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9z"/></svg>${st} day streak</span><span>${t.xp} / ${goal} XP today</span></div><div class="meter"><i style="width:${gp}%"></i></div></div></div>
    </div>
    ${c ? '' : `<p class="note" style="margin-top:16px">N${lv} has all ${wordsAt(lv).length.toLocaleString()} words and ${kanjiAt(lv).length} kanji for flashcards, games and the dictionary. Its grammar lessons, readings and dialogues are not written yet; those sections use N5 until they are.</p>`}
    <div class="tiles">${MODS.map(([k, n, d]) => `<a class="tile" href="#${k}">${ic(k)}<div><b>${n}</b><span>${d}</span></div></a>`).join('')}</div>
  </section>`;
  const el = $('#route'), wl = $('#world'); if (!el) return;
  let ro = null, dio = null, gone = false, gen = 0;
  const flat = () => { if (gone) return; dio?.dispose(); dio = null; wl.hidden = true; el.hidden = false; ro = ro || new ResizeObserver(() => drawRoute(el, lv)); ro.observe(el); };
  if (!hasGL()) { flat(); return () => { gone = true; ro?.disconnect(); }; }
  const mount = () => { const my = ++gen; import('./toy3d.js').then(m => {
    if (gone || my !== gen) return; const sts = stations(lv); dio?.dispose();
    dio = m.mountDiorama(wl, { stations: sts.map(s => ({ n: s.n, clear: s.clear })), at: sts.findIndex(s => !s.clear), line: cssColour('var(--line)'), night: isNight(),
      onStation: n => { sessionStorage.setItem('kl.st', n); location.hash = 'grammar'; } });
    if (!dio) flat();
  }).catch(flat); };
  mount();
  // day or night can change while Home is open (the device setting, or the viewer's theme): light the island again
  const again = () => { if (dio) mount(); }, dark = matchMedia('(prefers-color-scheme: dark)'), mo = new MutationObserver(again);
  dark.addEventListener('change', again); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => { gone = true; dio?.dispose(); ro?.disconnect(); mo.disconnect(); dark.removeEventListener('change', again); };
}
// three.js needs WebGL 2; without it Home keeps the flat map and never downloads the 3D code.
const hasGL = () => { try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch (e) { return false; } };
const isNight = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
function cssColour(v) { const i = document.createElement('i'); i.style.color = v; document.body.appendChild(i); const c = getComputedStyle(i).color; i.remove(); return c; }
// The level's grammar stations on one line (two rows on a phone), with the train at the next stop.
function drawRoute(el, lv) {
  const W = el.clientWidth; if (!W) return;
  const sts = stations(lv), N = sts.length; if (!N) return;
  const at = sts.findIndex(s => !s.clear); const end = at < 0 ? N - 1 : at;
  const two = W < 560 && N > 6, per = two ? Math.ceil(N / 2) : N, pad = 30, row = 84, y0 = 58;
  const H = two ? y0 + row + 34 : 96;
  const step = (W - 2 * pad - (two ? 24 : 0)) / Math.max(1, per - 1);
  const P = sts.map((s, i) => { const r = i < per ? 0 : 1, j = r ? i - per : i; return { s, r, x: r ? W - pad - 24 - j * step : pad + j * step, y: y0 + r * row }; });
  const path = k => P.slice(0, k + 1).map((p, i) => i === 0 ? `M${p.x} ${p.y}` : P[i - 1].r !== p.r ? `C${P[i - 1].x + 54} ${P[i - 1].y} ${p.x + 54} ${p.y} ${p.x} ${p.y}` : `L${p.x} ${p.y}`).join(' ');
  const cur = P[end]; const lab = at < 0 ? 'Line complete' : cap(sts[at].name);
  el.style.height = H + 'px';
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="N${lv} line: ${sts.filter(s => s.clear).length} of ${N} stations cleared${at >= 0 ? `, next stop station ${at + 1}, ${esc(lab)}` : ''}">
    <path d="${path(N - 1)}" fill="none" stroke="var(--edge)" stroke-width="12" stroke-linecap="round"/>
    ${end > 0 ? `<path class="done-track" d="${path(end)}" fill="none" stroke="var(--line)" stroke-width="12" stroke-linecap="round"/>` : ''}
    ${P.map((p, i) => { const s = p.s, isNext = i === at; return `<g class="stop${s.clear ? ' clear' : ''}${isNext ? ' next' : ''}" data-n="${s.n}" tabindex="0" role="button" aria-label="Station ${s.n}: ${esc(cap(s.name))}, ${s.done} of ${s.pts.length} cleared">
      <title>${esc(cap(s.name))} · ${s.done}/${s.pts.length}</title>
      ${isNext ? `<circle class="pulse" cx="${p.x}" cy="${p.y}" r="17"/>` : ''}
      <circle cx="${p.x}" cy="${p.y}" r="${isNext ? 16 : 13}" fill="${s.clear ? 'var(--line)' : 'var(--card)'}" stroke="${s.clear || isNext ? 'var(--line)' : 'var(--edge)'}" stroke-width="${isNext ? 6 : 4}"/>
      ${s.clear ? `<path d="M${p.x - 5} ${p.y} l3.5 3.5 6.5 -7" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` : `<text x="${p.x}" y="${p.y + 4.5}" text-anchor="middle" font-size="13" font-weight="900" fill="${isNext ? 'var(--lineink)' : 'var(--mute)'}">${s.n}</text>`}</g>`; }).join('')}
    <g class="train" style="color:var(--lineink)">${trainSVG(cur.x, cur.y - 36, 1.15)}</g>
  </svg>`;
  $$('.stop', el).forEach(g => { const go = () => { sessionStorage.setItem('kl.st', g.dataset.n); location.hash = 'grammar'; }; g.onclick = go; g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }; });
}

function viewLearn() {
  const c5 = content(5);
  view.innerHTML = `<section class="band"><h1>Learn</h1>
  <a class="methodlink" href="#method"><div><b>How Kotoba Line teaches</b><span>Spaced reviews, recall, guessing first, reading at 95% known words: the methods and the research behind them.</span></div><span aria-hidden="true">→</span></a>
  <div class="tiles">${MODS.filter(m => ['kana', 'grammar', 'reading', 'listening', 'speaking', 'kanji', 'words'].includes(m[0])).map(([k, n, d]) => `<a class="tile" href="#${k}">${ic(k)}<div><b>${n}</b><span>${d}</span></div></a>`).join('')}</div>
  <h2 style="margin-top:28px">What's in each level</h2>
  <div class="scroll"><table><thead><tr><th>Level</th><th>Words</th><th>Kanji</th><th>Grammar</th><th>Sentences</th><th>Readings + dialogues</th></tr></thead><tbody>
  ${LEVELS.map(l => { const c = content(l); return `<tr><td><span class="pill lvl n${l}">N${l}</span></td><td>${wordsAt(l).length.toLocaleString()}</td><td>${kanjiAt(l).length}</td><td>${c ? c.grammar.length : '—'}</td><td>${c ? c.sentences.length : '—'}</td><td>${c ? c.stories.length : '—'}</td></tr>`; }).join('')}
  </tbody></table></div>
  <p class="small mute" style="margin-top:10px">${c5 ? 'Every sentence is built from the same word table as the flashcards, and a build check stops any reading that doesn\'t match it.' : ''}</p></section>`;
}

function viewProgress() {
  const t = today();
  const cells = []; for (let d = t - 7 * 26 + 1; d <= t; d++) { const x = S.days[dayKey(d)]?.xp || 0; cells.push(`<i class="${x >= 50 ? 'a3' : x >= 20 ? 'a2' : x > 0 ? 'a1' : ''}" title="${dayKey(d)}: ${x} XP"></i>`); }
  const words = Object.entries(S.items).filter(([k, r]) => r.r && (k[0] === 'w' || k[0] === 'x')).length;
  const kn = D.kanji.filter(k => status('k:' + k.c) >= 2).length;
  const cleared = LEVELS.reduce((a, l) => a + stations(l).reduce((b, s) => b + s.done, 0), 0);
  const st = S.settings, rk = rank();
  const stamps = allStamps(), got = stamps.filter(x => S.stamps?.[x.id]).length;
  const cell = x => { const d = S.stamps?.[x.id]; return `<div class="stampcell${d ? '' : ' locked'}" title="${esc(x.desc)}">${stampSVG(x, !d)}<b>${esc(x.name)}</b><small>${d ? esc(d) : esc(x.desc)}</small></div>`; };
  view.innerHTML = `<section class="band"><h1>Progress</h1>
  <div class="rankcard"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON.train}"/></svg><div class="grow"><div class="small mute">Your rank</div><b>${esc(rk.name)}</b>
    <div class="meter"><i style="width:${rk.next ? Math.round((rk.xp - rk.from) / (rk.next - rk.from) * 100) : 100}%"></i></div>
    <small>${rk.xp.toLocaleString()} XP${rk.next ? ` · ${(rk.next - rk.xp).toLocaleString()} XP to ${esc(rk.nextName)}` : ' · top rank'}</small></div>
    <ol class="ranks">${RANKS.map(([x, n], i) => `<li class="${i <= rk.i ? 'on' : ''}"><b>${esc(n)}</b><small>${x.toLocaleString()} XP</small></li>`).join('')}</ol></div>
  <div class="stat" style="margin-top:14px"><div><b>${streak()}</b>day streak</div><div><b>${words.toLocaleString()}</b>words learning</div><div><b>${kn}</b>kanji learning</div><div><b>${cleared}</b>grammar points cleared</div></div>
  <h2 style="margin-top:26px">Stamp book <span class="small mute">${got} of ${stamps.length}</span></h2>
  <h3 class="small mute">Milestones</h3><div class="stamps">${stamps.filter(x => !x.lv).map(cell).join('')}</div>
  ${[S.settings.level, ...LEVELS.filter(l => l !== S.settings.level)].map((l, i) => { const own = stamps.filter(x => x.lv === l), n = own.filter(x => S.stamps?.[x.id]).length; return `<details class="stampset"${i === 0 ? ' open' : ''}><summary>N${l} line stations <span class="small mute">${n} of ${own.length}</span></summary><div class="stamps">${own.map(cell).join('')}</div></details>`; }).join('')}
  <h2 style="margin-top:26px">Last six months</h2><div class="cal">${cells.join('')}</div>
  <h2 style="margin-top:26px">Words by level</h2>
  ${LEVELS.map(l => { const s = levelStats(l); return `<div class="lvrow" style="--line:var(--l${l})"><span class="pill lvl n${l}">N${l}</span><div class="meter"><i style="width:${(s.pct * 100).toFixed(1)}%"></i></div><span>${s.known.toLocaleString()} / ${s.total.toLocaleString()}</span></div>`; }).join('')}
  </section>
  <section class="band"><h2>Settings</h2><div class="two">
    <div class="field"><label>Furigana (reading over kanji)</label><div class="seg" id="furi">${[['auto', 'Auto'], ['all', 'Always'], ['off', 'Off']].map(([k, n]) => `<button data-v="${k}" aria-pressed="${st.furi === k}">${n}</button>`).join('')}</div><span class="small mute">Auto hides it over kanji from levels below the one you are studying.</span></div>
    <div class="field"><label for="newpd">New cards per day</label><select id="newpd">${[5, 10, 15, 20, 30, 50].map(n => `<option ${n === st.newPerDay ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <div class="field"><label>Target recall</label><div class="seg" id="ret">${[0.85, 0.9, 0.95].map(r => `<button data-v="${r}" aria-pressed="${Math.abs((st.retention || 0.9) - r) < 0.001}">${Math.round(r * 100)}%</button>`).join('')}</div><span class="small mute">How sure the scheduler should be that you still remember a card when it shows it. Higher means more reviews; 90% is the usual balance.</span></div>
    <div class="field"><label>Sound effects</label><div class="seg" id="sfxset">${[[true, 'On'], [false, 'Off']].map(([v, n]) => `<button data-v="${v}" aria-pressed="${(st.sound !== false) === v}">${n}</button>`).join('')}</div><span class="small mute">Chimes for right answers, punched tickets and stamps. Japanese audio is separate.</span></div>
    <div class="field"><label for="voice">Japanese voice</label><select id="voice"><option value="">Best available</option>${tts.voices.map(v => `<option ${v.name === st.voice ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select><span class="small mute">${tts.voices.length ? tts.voices.length + ' Japanese voice(s) on this device.' : 'No Japanese voice found on this device. Install one in your system speech settings for audio.'}</span></div>
    <div class="field"><label for="rate">Speech speed: <span id="ratev">${st.rate}</span>×</label><input type="range" id="rate" min="0.5" max="1.3" step="0.1" value="${st.rate}"><button class="btn small" id="testv" style="align-self:flex-start">Test voice</button></div>
  </div></section>
  <section class="band"><h2>Your data</h2>
    <p class="small mute">Progress is saved in this browser${sync.state === 'synced' ? ' and in your private copy on this page, so it follows you between devices' : ''}. To move it by hand, copy it here and paste it on the other device.</p>
    <div class="row"><button class="btn" id="copy">Copy progress</button><button class="btn" id="merge">Paste &amp; merge</button><button class="btn" id="reset">Reset everything</button></div>
    <textarea id="dump" placeholder="Paste copied progress here, then press Paste & merge" style="margin-top:10px" hidden></textarea>
    <p class="small mute" id="resetq" hidden>Press Reset again within five seconds to erase all progress.</p>
  </section>
  <section class="band"><h2>Sources and licences</h2><ul class="small">${D.meta.licenses.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
  <p class="small mute">Build check: ${D.meta.checks.errors} errors, ${D.meta.checks.free_ruby} hand-set readings (names and number-counter sounds) listed for review. <a href="#method">How the app teaches</a>.</p></section>`;
  $$('#furi button').forEach(b => b.onclick = () => { st.furi = b.dataset.v; save(); viewProgress(); });
  $$('#ret button').forEach(b => b.onclick = () => { st.retention = +b.dataset.v; save(); $$('#ret button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $$('#sfxset button').forEach(b => b.onclick = () => { st.sound = b.dataset.v === 'true'; save(); $$('#sfxset button').forEach(x => x.setAttribute('aria-pressed', x === b)); sfx.ok(); });
  $('#newpd').onchange = e => { st.newPerDay = +e.target.value; save(); };
  $('#voice').onchange = e => { st.voice = e.target.value; save(); };
  $('#rate').oninput = e => { st.rate = +e.target.value; $('#ratev').textContent = st.rate; save(); };
  $('#testv').onclick = () => tts.speak('こんにちは。いっしょに日本語を勉強しましょう。');
  $('#copy').onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(S)); toast('Progress copied'); } catch (e) { const d = $('#dump'); d.hidden = false; d.value = JSON.stringify(S); d.select(); toast('Copy the text in the box'); } };
  $('#merge').onclick = () => { const d = $('#dump'); if (d.hidden || !d.value.trim()) { d.hidden = false; d.focus(); return; } try { const o = JSON.parse(d.value); if (!o.items) throw 0; replaceStore(mergeStores(S, o)); toast('Progress merged'); viewProgress(); } catch (e) { toast('That text is not copied progress'); } };
  let armed = 0; $('#reset').onclick = () => { if (Date.now() - armed < 5000) { replaceStore({ settings: S.settings }); toast('Progress erased'); viewProgress(); } else { armed = Date.now(); $('#resetq').hidden = false; } };
}

const ROUTES = { home: viewHome, cards: viewCards, games: viewGames, learn: viewLearn, progress: viewProgress, kana: viewKana, kanji: viewKanji, words: viewWords, grammar: viewGrammar, reading: viewReading, listening: viewListening, speaking: viewSpeaking, method: viewMethod };
const TAB = { home: 'home', cards: 'cards', games: 'games', progress: 'progress' };
function route() {
  if (cleanup) { try { cleanup(); } catch (e) { } cleanup = null; }
  nav.gen++; tts.stop(); $('#pop').hidden = true;
  const h = (location.hash || '#home').slice(1);
  const base = h.split('-')[0];
  const fn = ROUTES[base] || viewHome;
  cleanup = fn(h.slice(base.length + 1)) || null;
  const tab = TAB[base] || 'learn';
  $$('#tabs a').forEach(a => a.toggleAttribute('aria-current', false) || (a.dataset.t === tab && a.setAttribute('aria-current', 'page')));
  window.scrollTo(0, 0);
}
export const rerender = route;

(async function start() {
  $('#snd').onclick = () => { S.settings.sound = S.settings.sound === false; save(); if (S.settings.sound) sfx.ok(); };
  renderTop(); tts.load(); stt.init();
  try {
    await loadData(p => { $('#bootbar').style.width = p + '%'; $('#bootmsg').textContent = `Loading words, kanji and lessons… ${p}%`; });
  } catch (e) { $('#bootmsg').textContent = 'Could not load the lesson data. Reload the page to try again.'; return; }
  window.addEventListener('hashchange', route);
  route();
  initFun();
  sync.init();
})();
