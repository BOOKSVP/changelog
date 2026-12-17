// Plumbing for rendering: a static server over the repo root (so the composer can load
// /assets/… and /video/cache/…), and a headless Chrome page that exposes
// window.__render(t).
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { ROOT } from './week.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.json': 'application/json',
};

export function serve(root = ROOT) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(root, url);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'max-age=3600' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ port: server.address().port, close: () => server.close() })));
}

// CHROME_PATH, else the newest Playwright headless shell, else Google Chrome.
export function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  if (fs.existsSync(cache)) {
    const shells = fs.readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-'))
      .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
    for (const d of shells) {
      for (const sub of ['chrome-headless-shell-mac-arm64', 'chrome-headless-shell-mac-x64', 'chrome-mac']) {
        const p = path.join(cache, d, sub, 'chrome-headless-shell');
        if (fs.existsSync(p)) return p;
      }
    }
  }
  for (const app of ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'])
    if (fs.existsSync(app)) return app;
  // Otherwise the browser that "npm run setup" installs for playwright-core (Linux and Mac).
  return undefined;
}

export function launch() {
  return chromium.launch({
    executablePath: findChrome(),
    args: ['--force-color-profile=srgb', '--hide-scrollbars', '--font-render-hinting=none', '--disable-lcd-text',
           '--enable-gpu-rasterization', '--ignore-gpu-blocklist'],
  });
}

export async function openPage(browser, { port, query, width = 1920, height = 1080, dsf = 1 }) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dsf });
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.error('[page]', m.text()); } });
  page.on('pageerror', e => { errors.push(e.message); console.error('[pageerror]', e.message); });
  await page.goto(`http://127.0.0.1:${port}/video/composer/index.html${query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready === true || window.__failed, null, { timeout: 120000 });
  const failed = await page.evaluate(() => window.__failed || null);
  if (failed) throw new Error(`composer: ${failed}`);
  return { page, context, errors };
}
