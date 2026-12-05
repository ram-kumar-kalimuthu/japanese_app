import { nav, D, S, LEVELS, LINE, $, $$, esc, loadData, save, onChange, sync, tts, stt, wordsAt, kanjiAt, content, status, queue, todayStats, streak, toast, replaceStore, mergeStores, dayKey, today } from './core.js';
import { viewCards, viewKana, viewKanji, viewWords } from './study.js';
import { viewGames } from './games.js';
import { viewGrammar, viewReading, viewListening, viewSpeaking } from './learn.js';

const view = $('#view');
let cleanup = null;

function setLevel(lv) {
  S.settings.level = lv; document.documentElement.dataset.lv = lv; save(); renderTop(); route();
}
function renderTop() {
  document.documentElement.dataset.lv = S.settings.level;
  $('#levels').innerHTML = LEVELS.map(l => `<button style="--c:${LINE[l]}" aria-pressed="${S.settings.level === l}" data-lv="${l}">N${l}</button>`).join('');
  $$('#levels button').forEach(b => b.onclick = () => setLevel(+b.dataset.lv));
  const t = todayStats(), st = streak();
  $('#xpbox').innerHTML = `<svg class="flame" viewBox="0 0 24 24"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9z"/></svg><b>${st}</b><span>day${st === 1 ? '' : 's'} · ${t.xp} XP</span>`;
}
onChange(renderTop);

const ICONS = {
  kana: '<svg viewBox="0 0 48 48"><rect class="ico" x="4" y="4" width="40" height="40" rx="12"/><text x="24" y="32" text-anchor="middle" font-size="22" font-weight="700" fill="currentColor" style="fill:var(--lineink)">あ</text></svg>',
  cards: '<svg viewBox="0 0 48 48"><rect class="ico" x="12" y="6" width="28" height="34" rx="6"/><rect class="ico" x="6" y="10" width="28" height="34" rx="6"/><path class="ico" d="M14 27h12M14 33h8"/></svg>',
  games: '<svg viewBox="0 0 48 48"><rect class="ico" x="4" y="14" width="40" height="22" rx="11"/><path class="ico" d="M14 20v10M9 25h10"/><circle cx="32" cy="23" r="2.5" style="fill:var(--lineink)"/><circle cx="37" cy="28" r="2.5" style="fill:var(--lineink)"/></svg>',
  grammar: '<svg viewBox="0 0 48 48"><rect class="ico" x="4" y="8" width="40" height="32" rx="8"/><path class="ico" d="M12 18h10M12 25h24M12 32h16"/><circle cx="32" cy="18" r="4" class="ico"/></svg>',
  reading: '<svg viewBox="0 0 48 48"><path class="ico" d="M4 10h16a4 4 0 0 1 4 4v26a4 4 0 0 0-4-4H4zM44 10H28a4 4 0 0 0-4 4v26a4 4 0 0 1 4-4h16z"/></svg>',
  listening: '<svg viewBox="0 0 48 48"><path class="ico" d="M8 30v-6a16 16 0 0 1 32 0v6"/><rect class="ico" x="6" y="28" width="9" height="14" rx="4"/><rect class="ico" x="33" y="28" width="9" height="14" rx="4"/></svg>',
  speaking: '<svg viewBox="0 0 48 48"><rect class="ico" x="17" y="4" width="14" height="26" rx="7"/><path class="ico" d="M10 22a14 14 0 0 0 28 0M24 36v8M16 44h16"/></svg>',
  kanji: '<svg viewBox="0 0 48 48"><rect class="ico" x="4" y="4" width="40" height="40" rx="12"/><text x="24" y="33" text-anchor="middle" font-size="24" font-weight="700" style="fill:var(--lineink)">字</text></svg>',
  words: '<svg viewBox="0 0 48 48"><circle class="ico" cx="21" cy="21" r="13"/><path class="ico" d="M31 31l11 11"/></svg>'
};
const MODS = [
  ['kana', 'Kana', 'Hiragana & katakana'], ['cards', 'Flashcards', 'Spaced repetition'], ['games', 'Games', 'Match, speed, build'],
  ['grammar', 'Grammar', 'Patterns + drills'], ['reading', 'Reading', 'Short passages'], ['listening', 'Listening', 'Dialogues'],
  ['speaking', 'Speaking', 'Shadow & check'], ['kanji', 'Kanji', 'By level'], ['words', 'Dictionary', 'Every word, one entry']];

function levelStats(lv) {
  const ws = wordsAt(lv); let known = 0, seen = 0;
  for (const v of ws) { const s = status(v.id); if (s >= 2) known++; else if (s === 1) seen++; }
  return { total: ws.length, known, seen, pct: ws.length ? known / ws.length : 0 };
}

function viewHome() {
  const lv = S.settings.level, c = content(lv);
  const ids = wordsAt(lv).map(v => v.id);
  const q = queue(ids), t = todayStats();
  const goal = 50, gp = Math.min(100, Math.round(t.xp / goal * 100));
  view.innerHTML = `<section class="band">
    <div class="hero">
      <div class="map" id="map" role="img" aria-label="Route map of your progress from N5 to N2"></div>
      <div class="today">
        <div><h2>Today on the N${lv} line</h2>
        <div class="row" style="gap:22px;align-items:flex-end"><div><div class="big">${q.due.length}</div>reviews due</div><div><div class="big">${q.fresh.length}</div>new words</div></div></div>
        <div><div class="spread small" style="font-weight:700"><span>Daily goal</span><span>${t.xp} / ${goal} XP</span></div><div class="meter"><i style="width:${gp}%"></i></div></div>
        <a class="btn go" href="#cards">${q.due.length + q.fresh.length ? 'Start today\'s cards' : 'All caught up · play a game'}</a>
      </div>
    </div>
    ${c ? '' : `<p class="note" style="margin-top:16px">N${lv} has all ${wordsAt(lv).length.toLocaleString()} words and ${kanjiAt(lv).length} kanji for flashcards, games and the dictionary. Its grammar lessons, readings and dialogues are not written yet; those sections use N5 until they are.</p>`}
    <div class="tiles">${MODS.map(([k, n, d]) => `<a class="tile" href="#${k}">${ICONS[k]}<div><b>${n}</b><span>${d}</span></div></a>`).join('')}</div>
  </section>`;
  const map = $('#map');
  const draw = () => {
    const W = map.clientWidth, H = map.clientHeight; if (!W) return;
    const narrow = W < 460;
    const pts = LEVELS.map((l, i) => {
      const x = narrow ? W * 0.28 + (i % 2) * W * 0.36 : 60 + i * (W - 120) / 3;
      const y = narrow ? 50 + i * (H - 120) / 3 : (i % 2 ? H * 0.36 : H * 0.62);
      return { l, x, y, s: levelStats(l) };
    });
    const segs = pts.slice(0, -1).map((a, i) => { const b = pts[i + 1]; return `<line x1="${a.x}" y1="${a.y}" x2="${a.x + (b.x - a.x) * a.s.pct}" y2="${a.y + (b.y - a.y) * a.s.pct}" stroke="${LINE[a.l]}" stroke-width="10" stroke-linecap="round"/>`; }).join('');
    map.innerHTML = `<svg viewBox="0 0 ${W} ${H}">
      <polyline points="${pts.map(p => p.x + ',' + p.y).join(' ')}" fill="none" stroke="var(--edge)" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>
      ${pts.slice(0, -1).map((a, i) => `<line x1="${a.x}" y1="${a.y}" x2="${pts[i + 1].x}" y2="${pts[i + 1].y}" stroke="${LINE[a.l]}" stroke-opacity=".22" stroke-width="10" stroke-linecap="round"/>`).join('')}
      ${segs}
      ${pts.map(p => `<g class="st" data-lv="${p.l}" tabindex="0" role="button" aria-label="Switch to N${p.l}">
        <circle cx="${p.x}" cy="${p.y}" r="${p.l === S.settings.level ? 30 : 24}" fill="var(--card)" stroke="${LINE[p.l]}" stroke-width="${p.l === S.settings.level ? 9 : 6}"/>
        <text x="${p.x}" y="${p.y + 6}" text-anchor="middle" font-size="18" font-weight="900" fill="${LINE[p.l]}">N${p.l}</text>
        <text x="${p.x}" y="${p.y + (narrow ? 0 : (p.y > H / 2 ? 54 : -42))}" dx="${narrow ? (p.x < W / 2 ? -42 : 42) : 0}" text-anchor="${narrow ? (p.x < W / 2 ? 'end' : 'start') : 'middle'}" font-size="14" fill="var(--ink)">${p.s.known.toLocaleString()} / ${p.s.total.toLocaleString()}</text>
      </g>`).join('')}
      <text x="18" y="${H - 16}" font-size="13" fill="var(--mute)">Words known per level · tap a station to switch</text>
    </svg>`;
    $$('.st', map).forEach(g => { const go = () => setLevel(+g.dataset.lv); g.onclick = go; g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') go(); }; });
  };
  const ro = new ResizeObserver(draw); ro.observe(map);
  return () => ro.disconnect();
}

function viewLearn() {
  const c5 = content(5);
  view.innerHTML = `<section class="band"><h1>Learn</h1>
  <div class="tiles">${MODS.filter(m => ['kana', 'grammar', 'reading', 'listening', 'speaking', 'kanji', 'words'].includes(m[0])).map(([k, n, d]) => `<a class="tile" href="#${k}">${ICONS[k]}<div><b>${n}</b><span>${d}</span></div></a>`).join('')}</div>
  <h2 style="margin-top:28px">What's in each level</h2>
  <div class="scroll"><table><thead><tr><th>Level</th><th>Words</th><th>Kanji</th><th>Grammar</th><th>Sentences</th><th>Readings + dialogues</th></tr></thead><tbody>
  ${LEVELS.map(l => { const c = content(l); return `<tr><td><span class="pill lvl n${l}">N${l}</span></td><td>${wordsAt(l).length.toLocaleString()}</td><td>${kanjiAt(l).length}</td><td>${c ? c.grammar.length : '—'}</td><td>${c ? c.sentences.length : '—'}</td><td>${c ? c.stories.length : '—'}</td></tr>`; }).join('')}
  </tbody></table></div>
  <p class="small mute" style="margin-top:10px">${c5 ? 'Every sentence is built from the same word table as the flashcards, and a build check stops any reading that doesn\'t match it.' : ''}</p></section>`;
}

function viewProgress() {
  const t = today();
  const cells = []; for (let d = t - 7 * 26 + 1; d <= t; d++) { const x = S.days[dayKey(d)]?.xp || 0; cells.push(`<i class="${x >= 50 ? 'a3' : x >= 20 ? 'a2' : x > 0 ? 'a1' : ''}" title="${dayKey(d)}: ${x} XP"></i>`); }
  const total = Object.values(S.items).filter(r => r.r).length;
  const kn = D.kanji.filter(k => status('k:' + k.c) >= 2).length;
  const gram = Object.keys(S.gram).length;
  const st = S.settings;
  view.innerHTML = `<section class="band"><h1>Progress</h1>
  <div class="stat"><div><b>${streak()}</b>day streak</div><div><b>${total.toLocaleString()}</b>cards learning</div><div><b>${kn}</b>kanji learning</div><div><b>${gram}</b>grammar points drilled</div></div>
  <h2 style="margin-top:26px">Last six months</h2><div class="cal">${cells.join('')}</div>
  <h2 style="margin-top:26px">Words by level</h2>
  ${LEVELS.map(l => { const s = levelStats(l); return `<div class="lvrow" style="--line:${LINE[l]}"><span class="pill lvl n${l}">N${l}</span><div class="meter"><i style="width:${(s.pct * 100).toFixed(1)}%"></i></div><span>${s.known.toLocaleString()} / ${s.total.toLocaleString()}</span></div>`; }).join('')}
  </section>
  <section class="band"><h2>Settings</h2><div class="two">
    <div class="field"><label>Furigana (reading over kanji)</label><div class="seg" id="furi">${[['auto', 'Auto'], ['all', 'Always'], ['off', 'Off']].map(([k, n]) => `<button data-v="${k}" aria-pressed="${st.furi === k}">${n}</button>`).join('')}</div><span class="small mute">Auto hides it over kanji from levels below the one you are studying.</span></div>
    <div class="field"><label for="newpd">New cards per day</label><select id="newpd">${[5, 10, 15, 20, 30, 50].map(n => `<option ${n === st.newPerDay ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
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
  <p class="small mute">Build check: ${D.meta.checks.errors} errors, ${D.meta.checks.free_ruby} hand-set readings (names and number-counter sounds) listed for review.</p></section>`;
  $$('#furi button').forEach(b => b.onclick = () => { st.furi = b.dataset.v; save(); viewProgress(); });
  $('#newpd').onchange = e => { st.newPerDay = +e.target.value; save(); };
  $('#voice').onchange = e => { st.voice = e.target.value; save(); };
  $('#rate').oninput = e => { st.rate = +e.target.value; $('#ratev').textContent = st.rate; save(); };
  $('#testv').onclick = () => tts.speak('こんにちは。いっしょに日本語を勉強しましょう。');
  $('#copy').onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(S)); toast('Progress copied'); } catch (e) { const d = $('#dump'); d.hidden = false; d.value = JSON.stringify(S); d.select(); toast('Copy the text in the box'); } };
  $('#merge').onclick = () => { const d = $('#dump'); if (d.hidden || !d.value.trim()) { d.hidden = false; d.focus(); return; } try { const o = JSON.parse(d.value); if (!o.items) throw 0; replaceStore(mergeStores(S, o)); toast('Progress merged'); viewProgress(); } catch (e) { toast('That text is not copied progress'); } };
  let armed = 0; $('#reset').onclick = () => { if (Date.now() - armed < 5000) { replaceStore({ settings: S.settings }); toast('Progress erased'); viewProgress(); } else { armed = Date.now(); $('#resetq').hidden = false; } };
}

const ROUTES = { home: viewHome, cards: viewCards, games: viewGames, learn: viewLearn, progress: viewProgress, kana: viewKana, kanji: viewKanji, words: viewWords, grammar: viewGrammar, reading: viewReading, listening: viewListening, speaking: viewSpeaking };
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
  renderTop(); tts.load(); stt.init();
  try {
    await loadData(p => { $('#bootbar').style.width = p + '%'; $('#bootmsg').textContent = `Loading words, kanji and lessons… ${p}%`; });
  } catch (e) { $('#bootmsg').textContent = 'Could not load the lesson data. Reload the page to try again.'; return; }
  window.addEventListener('hashchange', route);
  route();
  sync.init();
})();
