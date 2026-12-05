// Smoke test: plays through every module in a headless browser and fails on any page error.
// Usage: python3 -m http.server -d app 8000 & node tests/smoke.mjs   (needs: npm i -g playwright)
// Env: APP_URL (default http://localhost:8000/), CHROME (browser path), PLAYWRIGHT (module path)
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const URL = process.env.APP_URL || 'http://localhost:8000/';
const CHROME = process.env.CHROME || undefined;
const b = await chromium.launch(CHROME ? { executablePath: CHROME } : {});
const p = await b.newPage({ viewport: { width: 420, height: 860 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + ' ' + e.stack));
const go = async h => { await p.evaluate(h => location.hash = h, h); await p.waitForTimeout(400); };
await p.goto(URL + '#home'); await p.waitForSelector('.tiles');
// flashcards: do 10 cards, alternating grades
await go('cards');
for (let i = 0; i < 40; i++) { const f = await p.$('#flip'); if (!f) break; await f.click(); await p.waitForTimeout(150); await p.click(`.grades [data-g="${i % 3 === 0 ? 0 : 2}"]`); await p.waitForTimeout(150); }
console.log('cards end:', (await p.textContent('h2')).trim());
// match: solve by reading data
await go('games-match');
const state = await p.evaluate(() => [...document.querySelectorAll('.tilebtn')].map(b => b.textContent));
console.log('match tiles', state.join(' | '));
// speed quiz: answer 5 randomly
await go('games-speed'); for (let i = 0; i < 5; i++) { await p.click('.opt >> nth=0'); await p.waitForTimeout(1200); }
console.log('speed hud', await p.textContent('.hud'));
await go('games-particle'); for (let i = 0; i < 3; i++) { await p.click('.opt >> nth=0'); await p.waitForTimeout(2600); }
console.log('particle', await p.textContent('.progressline'));
await go('games-build'); const chips = await p.$$eval('#bank .chip', a => a.length); console.log('build chips', chips, await p.textContent('h2'));
await go('grammar-wo--drill'); console.log('drill', await p.textContent('.progressline'));
await go('grammar-te-kudasai--drill'); console.log('drill2', await p.textContent('.progressline'));
await go('reading-r-family'); for (let q = 0; q < 3; q++) await p.click(`.opt[data-qi="${q}"] >> nth=1`); console.log('reading', await p.textContent('#qres'));
await go('listening-quick'); await p.click('.opt >> nth=0'); console.log('quick ok');
await go('speaking'); await p.click('[data-sr="1"]'); await p.click('#nx'); console.log('speak', await p.textContent('.progressline'));
await go('kana'); await p.click('#kq'); await p.click('.opt >> nth=0'); console.log('kana ok');
await go('words'); await p.fill('#q', 'taberu'); await p.waitForTimeout(200); console.log('search', await p.textContent('#cnt'), (await p.textContent('#res')).slice(0, 80));
await p.click('#res button >> nth=0'); await p.waitForTimeout(200); console.log('pop', (await p.textContent('#pop')).slice(0, 120));
await go('kanji-65e5'); console.log('kanji', (await p.textContent('h2')).slice(0, 60));
await go('progress'); console.log('progress', await p.textContent('.stat'));
// every other level with content: games, every grammar point and drill, every reading and dialogue
for (const lv of [4, 3, 2]) {
  const d = await p.evaluate(async lv => { const r = await fetch(`data/n${lv}.json`); return r.ok ? r.json() : null; }, lv);
  if (!d) { console.log(`N${lv}: no content yet`); continue; }
  await go('home'); await p.click(`#levels button[data-lv="${lv}"]`); await p.waitForTimeout(400);
  await go('cards'); for (let i = 0; i < 6; i++) { const f = await p.$('#flip'); if (!f) break; await f.click(); await p.waitForTimeout(120); await p.click('.grades [data-g="2"]'); await p.waitForTimeout(120); }
  await go('games-match'); await go('games-speed'); await p.click('.opt >> nth=0'); await p.waitForTimeout(1200);
  await go('games-particle'); await p.click('.opt >> nth=0'); await p.waitForTimeout(2600);
  const bad = [];
  for (let i = 0; i < 6; i++) { await go('games-build'); bad.push(...await p.$$eval('#bank .chip', a => a.map(c => c.textContent).filter(t => /[?!？！]/.test(t)))); }
  for (const g of d.grammar) { await go('grammar-' + g.id); await go('grammar-' + g.id + '--drill'); if (!(await p.$('.progressline'))) bad.push('no drill: ' + g.id); }
  for (const s of d.stories) { await go(s.kind + '-' + s.id); if (!(await p.$$('.opt')).length) bad.push('no questions: ' + s.id); }
  await go('speaking'); await go('reading'); await go('listening'); await go('grammar');
  console.log(`N${lv}: ${d.grammar.length} grammar points, ${d.stories.length} stories visited`, bad.length ? 'PROBLEMS ' + bad.join(', ') : 'ok');
  if (bad.length) process.exitCode = 1;
}
await go('home'); 
const st = await p.evaluate(() => JSON.parse(localStorage.getItem('kotobaline.v1')));
console.log('items', Object.keys(st.items).length, 'days', JSON.stringify(st.days), 'gram', Object.keys(st.gram).length);
if (errs.length) { console.log(errs.join('\n')); process.exitCode = 1; } else console.log('no page errors');
await b.close();
