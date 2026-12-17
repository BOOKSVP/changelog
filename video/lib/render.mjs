// Renders the composer frame by frame in parallel headless-Chrome workers (every frame
// is a pure function of time), encodes the chunks, then joins them with the soundtrack.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { serve, launch, openPage } from './harness.mjs';

const FPS = 30;
const run = (args) => new Promise((res, rej) => spawn('ffmpeg', args, { stdio: ['ignore', 'inherit', 'inherit'] })
  .on('close', c => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));
export const probe = (file, entry) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', entry, '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim().split('\n')[0]);

// Frames [from, to) of the timeline at `name` into an intermediate, nearly lossless file.
export async function renderFrames({ name, tl, dir, scale = 1, from = 0, to = tl.duration, workers = Math.max(2, Math.min(6, os.cpus().length - 2)), log = console.log }) {
  const first = Math.round(from * FPS), last = Math.round(to * FPS), total = last - first;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const srv = await serve();
  const t0 = performance.now();
  let done = 0;
  const per = Math.ceil(total / workers);
  const jobs = [];
  for (let w = 0; w < workers; w++) {
    const f0 = first + w * per, f1 = Math.min(last, f0 + per);
    if (f0 >= f1) continue;
    jobs.push((async () => {
      const browser = await launch();
      const { page } = await openPage(browser, { port: srv.port, query: `?run=${name}`, dsf: scale });
      const file = path.join(dir, `c${String(w).padStart(2, '0')}.mp4`);
      const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '10', '-pix_fmt', 'yuv444p', file], { stdio: ['pipe', 'inherit', 'inherit'] });
      const write = buf => new Promise(res => (ff.stdin.write(buf) ? res() : ff.stdin.once('drain', res)));
      for (let f = f0; f < f1; f++) {
        await page.evaluate(t => window.__render(t), f / FPS);
        await write(await page.screenshot({ type: 'png' }));
        if (++done % 90 === 0) {
          const el = (performance.now() - t0) / 1000;
          process.stdout.write(`\r  ${done}/${total} frames  ${el.toFixed(0)}s  eta ${(el / done * (total - done)).toFixed(0)}s   `);
        }
      }
      ff.stdin.end();
      await new Promise(r => ff.on('close', r));
      await browser.close();
      return file;
    })());
  }
  const chunks = await Promise.all(jobs);
  srv.close();
  log(`\r  ${total} frames in ${((performance.now() - t0) / 1000).toFixed(0)}s                    `);
  const list = path.join(dir, 'list.txt');
  fs.writeFileSync(list, chunks.map(c => `file '${c}'`).join('\n'));
  return { list, from, seconds: total / FPS };
}

// The delivery file: H.264 + AAC, faststart. It aims for `targetMB` and must stay under
// `maxMB`: first a constant-quality pass, then a two-pass at a set bitrate if too big.
export async function encode({ list, from, seconds, mixFile, out, width = 1920, height = 1080, targetMB = 8, log = console.log }) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const base = ['-f', 'concat', '-safe', '0', '-i', list, '-ss', String(from), '-i', mixFile, '-map', '0:v', '-map', '1:a',
    '-vf', `scale=${width}:${height}:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-r', String(FPS), '-x264-params', 'keyint=300:min-keyint=30:aq-mode=3'];
  const tail = ['-c:a', 'aac', '-b:a', '128k', '-t', seconds.toFixed(3), '-movflags', '+faststart'];
  await run(['-v', 'error', '-y', ...base, '-preset', 'slow', '-crf', '20', ...tail, out]);
  let mb = fs.statSync(out).size / 1e6;
  if (mb > targetMB) {
    const kbps = Math.floor(((targetMB - 0.2) * 8000) / seconds - 128);
    log(`  ${mb.toFixed(1)} MB at constant quality: two-pass at ${kbps} kbit/s`);
    const passlog = path.join(path.dirname(list), 'pass');
    await run(['-v', 'error', '-y', ...base, '-preset', 'slow', '-b:v', `${kbps}k`, '-pass', '1', '-passlogfile', passlog, '-an', '-t', seconds.toFixed(3), '-f', 'mp4', '/dev/null']);
    await run(['-v', 'error', '-y', ...base, '-preset', 'slow', '-b:v', `${kbps}k`, '-maxrate', `${Math.round(kbps * 1.6)}k`, '-bufsize', `${kbps * 3}k`, '-pass', '2', '-passlogfile', passlog, ...tail, out]);
    mb = fs.statSync(out).size / 1e6;
  }
  return mb;
}

// One frame as a JPEG, straight from the composer.
export async function still({ name, t, out, quality = 86 }) {
  const srv = await serve();
  const browser = await launch();
  try {
    const { page } = await openPage(browser, { port: srv.port, query: `?run=${name}` });
    await page.evaluate(t => window.__render(t), t);
    await page.screenshot({ path: out, type: 'jpeg', quality });
  } finally { await browser.close(); srv.close(); }
}

// Checks the composer can load every image of the timeline, and where the camera is
// at each line's first word (for the sync report).
export async function inspect({ name, times }) {
  const srv = await serve();
  const browser = await launch();
  try {
    const { page } = await openPage(browser, { port: srv.port, query: `?run=${name}` });
    return await page.evaluate(times => window.__inspect(times), times);
  } finally { await browser.close(); srv.close(); }
}

// A contact sheet: frames at the given times, four across, left to right.
export function sheet(video, out, times, width = 480) {
  const h = Math.round(width * 9 / 16);
  const dir = path.join(path.dirname(out), '_sheet');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const files = times.map((t, i) => {
    const f = path.join(dir, `${String(i).padStart(2, '0')}.png`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', t.toFixed(2), '-i', video, '-frames:v', '1',
      '-vf', `scale=${width}:${h}`, f]);
    return f;
  });
  const cols = Math.min(4, files.length);
  const layout = files.map((_, i) => `${(i % cols) * width}_${Math.floor(i / cols) * h}`).join('|');
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...files.flatMap(f => ['-i', f]), '-filter_complex',
    files.length === 1 ? '[0:v]copy[v]' : `${files.map((_, i) => `[${i}:v]`).join('')}xstack=inputs=${files.length}:layout=${layout}:fill=black[v]`,
    '-map', '[v]', '-q:v', '3', out]);
  fs.rmSync(dir, { recursive: true, force: true });
  return out;
}
