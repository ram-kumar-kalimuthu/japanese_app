// Renders the mascot moods and the module/game icons from app/js/toy3d.js to app/img/*.webp (WebP at quality 0.9:
// about a fifth of the PNG weight). FORMAT=png OUT=/some/dir writes lossless PNGs instead, as the source for tools/skin_art.py.
// Needs the app served:  python3 -m http.server -d app 8000
// Run:  PLAYWRIGHT=/path/to/playwright/index.mjs node tools/render_assets.mjs [size]
// three.js loads from the CDN in index.html's import map; set THREE=/path/to/three.module.min.js (three@0.170.0) to use a local copy.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const BASE = process.env.BASE || 'http://localhost:8000';
const SIZE = Number(process.argv[2]) || 256;
const OUT = process.env.OUT || join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'img');
const FORMAT = process.env.FORMAT === 'png' ? 'png' : 'webp';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
});
const page = await browser.newPage();
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
if (process.env.THREE) await page.route(CDN, r => r.fulfill({ path: process.env.THREE, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
page.on('pageerror', e => console.error('page error:', e.message));
// An empty page on the app's own origin, so the module import is same-origin.
await page.route(BASE + '/__render', r => r.fulfill({ contentType: 'text/html', body:
  `<!DOCTYPE html><html><head><script type="importmap">{"imports":{"three":"${CDN}"}}</script><link href="https://fonts.googleapis.com/css2?family=Zen+Maru+Gothic:wght@900&display=block" rel="stylesheet"></head><body></body></html>` }));
await page.goto(BASE + '/__render');
const files = await page.evaluate(async ([size, type]) => {
  await document.fonts.load('900 100px "Zen Maru Gothic"', 'あ字日海はこうsea0123456789');
  const t = await import('/js/toy3d.js');
  const front = [2.3, 0.95, 1.35];
  const list = [
    { name: 'rin-happy', make: () => t.mascot('happy'), view: front, pad: 0.84 },
    { name: 'rin-cheer', make: () => t.mascot('cheer'), view: front, pad: 0.84 },
    { name: 'rin-oops', make: () => t.mascot('oops'), view: front, pad: 0.84 },
    ...Object.entries(t.ICON_MODELS).map(([k, make]) => ({ name: 'ic-' + k, make, view: k === 'hear' ? [1.6, 3.2, 4.2] : undefined }))
  ];
  return t.renderStills(list, size, type, 0.9);
}, [SIZE, 'image/' + FORMAT]);
for (const [name, url] of Object.entries(files)) {
  if (!url.startsWith('data:image/' + FORMAT)) throw new Error(`this browser cannot write ${FORMAT}`);
  writeFileSync(join(OUT, name + '.' + FORMAT), Buffer.from(url.split(',')[1], 'base64'));
  console.log(name + '.' + FORMAT);
}
await browser.close();
