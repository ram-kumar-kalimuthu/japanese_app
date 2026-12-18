// Smoke test: plays through every module in a headless browser and fails on any page error.
// Usage: python3 -m http.server -d app 8000 & node tests/smoke.mjs   (needs: npm i -g playwright)
// Env: APP_URL (default http://localhost:8000/), CHROME (browser path), PLAYWRIGHT (module path),
//      WEBGL=1 to give headless Chrome software WebGL, THREE=path of a local three@0.170.0 three.module.min.js when the CDN is unreachable
//      (Home draws its 3D map when both WebGL 2 and three.js are there, and the flat map otherwise)
//      SKIN=clay|manga|pixel|paper to start in one of the four designs (Settings > Design; the test also switches designs once)
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const URL = process.env.APP_URL || 'http://localhost:8000/';
const CHROME = process.env.CHROME || undefined;
const b = await chromium.launch({ ...(CHROME ? { executablePath: CHROME } : {}), args: process.env.WEBGL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : [] });
const p = await b.newPage({ viewport: { width: 420, height: 860 } });
await p.addInitScript(sk => { try { if (sk) { const o = JSON.parse(localStorage.getItem('kotobaline.v1') || '{}'); o.settings = Object.assign(o.settings || {}, { skin: sk }); localStorage.setItem('kotobaline.v1', JSON.stringify(o)); } } catch (e) { } }, process.env.SKIN || '');
if (process.env.THREE) await p.route('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js', r => r.fulfill({ path: process.env.THREE, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + ' ' + e.stack));
const fails = []; const expect = (ok, what) => { if (!ok) fails.push(what); };
const go = async h => { await p.evaluate(h => location.hash = h, h); await p.waitForTimeout(400); };
const text = async sel => ((await p.$(sel)) ? (await p.textContent(sel)).trim().replace(/\s+/g, ' ') : '');
// Answer whatever question is on screen (options, typed answer or sentence builder), then move on:
// press Next after a miss, or wait for the round to advance by itself after a hit.
async function solveBuild() {
  for (let guard = 0; guard < 150; guard++) {
    const vis = await p.$$eval('#bank .chip', a => a.map((c, i) => c.style.visibility === 'hidden' ? -1 : i).filter(i => i >= 0));
    if (!vis.length) return;
    const before = await p.$$eval('#ans .chip', a => a.length);
    for (const i of vis) { await p.click(`#bank .chip >> nth=${i}`); await p.waitForTimeout(40); if ((await p.$$eval('#ans .chip', a => a.length)) !== before) break; }
  }
}
async function answer(pick = 0) {
  const before = await text('.progressline');
  if (await p.$('#bank .chip')) await solveBuild();
  else if (await p.$('#tin')) { await p.fill('#tin', 'a'); await p.press('#tin', 'Enter'); }
  else await p.click(`.opt:not([disabled]) >> nth=${pick}`);
  await p.waitForTimeout(250);
  const nx = await p.$('#nx'); if (nx && await nx.isVisible()) await nx.click();
  await p.waitForFunction(prev => { const pl = document.querySelector('.progressline'); return !pl || pl.textContent.trim().replace(/\s+/g, ' ') !== prev; }, before, { timeout: 15000 });
  await p.waitForTimeout(150);
}
await p.goto(URL + '#home'); await p.waitForSelector('.tiles');
await p.waitForSelector('.world canvas, .route:not([hidden]) svg'); expect((await p.$$('.quests li')).length === 3, 'home: three quests on the ticket');
console.log('home map:', (await p.$('.world canvas')) ? '3D' : 'flat fallback');
console.log('design:', await p.evaluate(() => document.documentElement.dataset.skin));
for (let y = 0; y < 4000; y += 600) { await p.evaluate(y => window.scrollTo(0, y), y); await p.waitForTimeout(60); } // icons below the fold load lazily
await p.waitForFunction(() => [...document.images].every(i => i.complete), null, { timeout: 15000 }).catch(() => {});
expect(await p.$$eval('img', a => a.length > 9 && a.every(i => i.naturalWidth > 0)), 'home: every rendered icon and the mascot load');
expect(!!(await p.$('.sign')), 'home: next-stop sign'); console.log('home', await text('.sign-top'), '|', await text('.tk-head'));
// sound switch
await p.click('#snd'); expect((await p.getAttribute('#snd', 'aria-pressed')) === 'false', 'sound switch off'); await p.click('#snd');
// flashcards: do 10 cards, alternating grades
await go('cards');
for (let i = 0; i < 40; i++) { const f = await p.$('#flip'); if (!f) break; await f.click(); await p.waitForTimeout(150); await p.click(`.grades [data-g="${i % 3 === 0 ? 0 : 2}"]`); await p.waitForTimeout(150); }
console.log('cards end:', await text('h2'));
// typed recall: a wrong answer is marked and Again is suggested
await go('cards-words-type');
if (await p.$('#tin')) { await p.fill('#tin', 'zzz'); await p.press('#tin', 'Enter'); await p.waitForTimeout(200); expect((await text('.verdict')).includes('You typed'), 'typed card verdict'); expect(!!(await p.$('.grades .g0.sugg')), 'typed miss suggests Again'); await p.click('.grades [data-g="0"]'); }
// match: just open it
await go('games-match'); console.log('match tiles', (await p.$$('.tilebtn')).length);
// speed quiz: answer 5
await go('games-speed'); for (let i = 0; i < 5; i++) { await p.click('.opt:not([disabled]) >> nth=0'); await p.waitForTimeout(1600); }
console.log('speed hud', await text('.hud'));
await go('games-particle'); for (let i = 0; i < 3; i++) await answer(); console.log('particle', await text('.progressline'));
await go('games-twins'); for (let i = 0; i < 3; i++) await answer(); console.log('twins', await text('.progressline'));
await go('games-hear'); for (let i = 0; i < 2; i++) await answer(); console.log('hear', await text('.progressline'));
await go('games-listen'); await answer(1); console.log('listen', await text('.progressline'));
await go('games-build'); await answer(); console.log('build', await text('.progressline'));
// grammar: try it first, then a full drill, then a spaced, mixed review
await go('grammar'); console.log('stations', (await p.$$('.stn')).length);
// the games above may have drawn a sentence for を at random, which counts as trying it: start this point from nothing
await p.evaluate(async () => { const c = await import('./js/core.js'); delete c.S.gram.wo; delete c.S.items['g:wo']; c.save(); });
await go('grammar-wo'); expect(!!(await p.$('.trybox')), 'try-first offered on an undrilled point');
await go('grammar-wo--try'); for (let i = 0; i < 3; i++) await answer();
await p.waitForSelector('#gv'); expect((await text('#gv .note')).includes('before reading'), 'try-first result note'); expect(!(await p.$('.trybox')), 'try-first not offered twice');
await go('grammar-wo--drill'); for (let i = 0; i < 12 && await p.$('.progressline'); i++) await answer();
console.log('drill end', await text('.result p'));
const g1 = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('kotobaline.v1')); return [s.gram.wo?.best, !!s.items['g:wo']]; });
expect(g1[0] != null && g1[1], 'drill records best and a grammar review item');
await p.evaluate(async () => { const c = await import('./js/core.js'); for (const id of ['ga-suki', 'wa-desu', 'te-kudasai']) { c.review('g:' + id, 2); c.S.items['g:' + id].d = c.today(); } c.save(); });
await go('grammar-review'); expect((await text('.progressline')).startsWith('Review'), 'grammar review starts');
for (let i = 0; i < 8 && await p.$('.progressline'); i++) await answer(1);
console.log('review end', await text('.result'));
// reading: word coverage, questions, then shadowing
await go('reading-r-family'); expect(!!(await p.$('.covbox')), 'reading shows word coverage');
for (let q = 0; q < 3; q++) await p.click(`.opt[data-qi="${q}"] >> nth=1`); console.log('reading', await text('#qres'));
expect(!!(await p.$('#qres a[href="#speaking-story-r-family"]')), 'shadow link after questions');
await go('speaking-story-r-family'); expect((await text('.progressline')).startsWith('Shadowing'), 'shadowing a story');
await p.click('[data-sr="1"]'); await p.click('#nx'); console.log('shadow', await text('.progressline'));
await go('listening-quick'); await p.click('.opt >> nth=0'); console.log('quick ok');
await go('speaking'); await p.click('[data-sr="1"]'); await p.click('#nx'); console.log('speak', await text('.progressline'));
await go('kana'); await p.click('#kq'); await p.click('.opt >> nth=0'); console.log('kana ok');
await go('words'); await p.fill('#q', 'taberu'); await p.waitForTimeout(200); console.log('search', await text('#cnt'), (await text('#res')).slice(0, 80));
await p.click('#res button >> nth=0'); await p.waitForTimeout(200); console.log('pop', (await text('#pop')).slice(0, 120));
await go('kanji-65e5'); console.log('kanji', (await text('h2')).slice(0, 60));
await go('method'); expect((await p.$$('.steps li')).length >= 8, 'method page lists the techniques');
await go('progress'); console.log('progress', await text('.stat'), '| stamps', (await p.$$('.stampcell')).length, '| got', (await p.$$('.stampcell:not(.locked)')).length);
expect(!!(await p.$('#ret')) && !!(await p.$('#sfxset')), 'retention and sound settings');
// Settings > Design: switch to another design and back; the page redraws in it, the choice is saved and Home's pictures follow it
{
  const from = await p.evaluate(() => document.documentElement.dataset.skin), to = from === 'manga' ? 'paper' : 'manga';
  expect((await p.$$('#skinset button')).length === 4, 'four designs in Settings');
  await p.click(`#skinset button[data-v="${to}"]`); await p.waitForTimeout(700);
  const now = await p.evaluate(() => ({ skin: document.documentElement.dataset.skin, saved: JSON.parse(localStorage.getItem('kotobaline.v1')).settings.skin, pressed: document.querySelector('#skinset [aria-pressed=true]')?.dataset.v, focus: document.activeElement?.dataset?.v }));
  expect(now.skin === to && now.saved === to && now.pressed === to && now.focus === to, `design switch to ${to}: ${JSON.stringify(now)}`);
  await go('home'); await p.waitForSelector('.tiles img.ic');
  expect(await p.$eval('.tiles img.ic', (im, k) => im.getAttribute('src').startsWith(`img/${k}/`), to), 'Home pictures follow the design');
  await go('progress'); await p.click(`#skinset button[data-v="${from}"]`); await p.waitForTimeout(700);
  expect(await p.evaluate(() => document.documentElement.dataset.skin) === from, 'design switch back');
  console.log('design switch:', from, '->', to, '->', from);
}
// every other level with content: games, every grammar point and drill, every reading and dialogue
for (const lv of [4, 3, 2]) {
  const d = await p.evaluate(async lv => { const r = await fetch(`data/n${lv}.json`); return r.ok ? r.json() : null; }, lv);
  if (!d) { console.log(`N${lv}: no content yet`); continue; }
  await go('home'); await p.click(`#levels button[data-lv="${lv}"]`); await p.waitForTimeout(400);
  await p.waitForSelector('.world canvas, .route:not([hidden]) svg');
  await go('cards'); for (let i = 0; i < 6; i++) { const f = await p.$('#flip'); if (!f) break; await f.click(); await p.waitForTimeout(120); await p.click('.grades [data-g="2"]'); await p.waitForTimeout(120); }
  await go('games-match'); await go('games-speed'); await p.click('.opt >> nth=0'); await p.waitForTimeout(1600);
  await go('games-particle'); await answer(); await go('games-twins'); await answer(); await go('games-hear'); await answer();
  const bad = [];
  for (let i = 0; i < 6; i++) { await go('games-build'); bad.push(...await p.$$eval('#bank .chip', a => a.map(c => c.textContent).filter(t => /[?!？！]/.test(t)))); }
  const secs = new Set(d.grammar.map(g => g.sec)).size; await go('grammar'); if ((await p.$$('.stn')).length !== secs) bad.push(`stations ${(await p.$$('.stn')).length} != ${secs}`);
  for (const g of d.grammar) { await go('grammar-' + g.id); await go('grammar-' + g.id + '--drill'); if (!(await p.$('.progressline'))) bad.push('no drill: ' + g.id); }
  for (const s of d.stories) { await go(s.kind + '-' + s.id); if (!(await p.$$('.opt')).length) bad.push('no questions: ' + s.id); if (!(await p.$('.covbox'))) bad.push('no coverage: ' + s.id); }
  await go('speaking'); await go('reading'); await go('listening'); await go('grammar-review');
  console.log(`N${lv}: ${d.grammar.length} grammar points on ${secs} stations, ${d.stories.length} stories visited`, bad.length ? 'PROBLEMS ' + bad.join(', ') : 'ok');
  if (bad.length) process.exitCode = 1;
}
await go('home');
const st = await p.evaluate(() => JSON.parse(localStorage.getItem('kotobaline.v1')));
console.log('items', Object.keys(st.items).length, 'days', JSON.stringify(st.days), 'gram', Object.keys(st.gram).length, 'stamps', Object.keys(st.stamps || {}).join(' '));
if (fails.length) { console.log('FAILED: ' + fails.join('; ')); process.exitCode = 1; }
if (errs.length) { console.log(errs.join('\n')); process.exitCode = 1; } else console.log('no page errors');
await b.close();
