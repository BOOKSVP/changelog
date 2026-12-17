// Paints a wall render in several colours, side by side, for review.
//   node video/wall/preview.mjs <render dir> <out.jpg> [on|off] '#5a1f1c' '#1f3a30' …
import fs from 'node:fs';
import path from 'node:path';
import { serve, launch } from '../lib/harness.mjs';
import { ROOT } from '../lib/week.mjs';

const [dir, out, pass = 'on', ...colours] = process.argv.slice(2);
const rel = path.relative(ROOT, path.resolve(dir));
if (rel.startsWith('..')) throw new Error('the render folder must be inside the repo');
const list = colours.length ? colours : ['#5a1f1c', '#1f3a30', '#22304a', '#7a5e36'];
const cols = list.length > 1 ? 2 : 1;
const html = `<!doctype html><body style="margin:0;background:#000;display:grid;grid-template-columns:repeat(${cols},1fr);width:1920px">
<script type="module">
import { paintWall } from '/video/composer/wallpaint.js';
const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = s; });
const [img, mask] = await Promise.all([load('/${rel}/${pass}.jpg'), load('/${rel}/mask.png')]);
for (const hex of ${JSON.stringify(list)}) { const c = paintWall(img, mask, hex); c.style.width = '${1920 / cols}px'; document.body.append(c); }
window.done = true;
</script>`;
const page = path.join(ROOT, 'video/out/wall-preview.html');
fs.mkdirSync(path.dirname(page), { recursive: true });
fs.writeFileSync(page, html);
const srv = await serve(); const browser = await launch();
const rows = Math.ceil(list.length / cols);
const pg = await browser.newPage({ viewport: { width: 1920, height: Math.round(rows * 1080 / cols) } });
pg.on('pageerror', e => console.log('page error', e.message));
await pg.goto(`http://127.0.0.1:${srv.port}/video/out/wall-preview.html`);
await pg.waitForFunction('window.done', null, { timeout: 120000 });
await pg.screenshot({ path: out, type: 'jpeg', quality: 88, });
await browser.close(); srv.close();
console.log('wrote', out);
