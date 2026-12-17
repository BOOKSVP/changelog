// Makes the week's changelog video from video/weeks/<date>/script.json.
//
//   node video/make.mjs 2026-12-07              → assets/2026-12-07/week.mp4 + week-poster.jpg
//   node video/make.mjs 2026-12-07 --preview    → video/out/2026-12-07/week-preview.mp4 (960×540, fast)
//   options: --script <file in the week folder>  --from <s> --to <s>  --out <path>  --stills <t,t,…>
//
// Steps: check the script → narrate (ElevenLabs, cached by text) → timeline and mix →
// render (headless Chrome + ffmpeg) → poster → checks and a contact sheet in video/out/.
// It never calls the Anthropic API: Claude writes script.json in the weekly run.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import { ROOT, VIDEO, CACHE, STYLES, PLATES, DEFAULT_VOICE, loadScript } from './lib/week.mjs';
import { narrate } from './lib/narrate.mjs';
import { buildTimeline, mix } from './lib/timeline.mjs';
import { renderFrames, encode, still, inspect, sheet, probe } from './lib/render.mjs';

const args = process.argv.slice(2);
const date = args.find(a => /^\d{4}-\d\d-\d\d$/.test(a));
const flag = k => args.includes(`--${k}`);
const opt = k => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
if (!date) { console.error('usage: node video/make.mjs YYYY-MM-DD [--preview] [--script file] [--from s] [--to s] [--out path]'); process.exit(1); }

const file = opt('script') || 'script.json';
const script = loadScript(date, file);
const name = file === 'script.json' ? date : `${date}-${file.replace(/\.json$/, '').replace(/^script-?/, '')}`;
const style = script.style || 'salon';
const rel = p => path.relative(process.cwd(), p);

// ── 1. Check the script ────────────────────────────────────────────────────
const problems = [];
const ids = script.scenes.map(s => s.id);
if (ids[0] !== 'intro') problems.push('the first scene must be "intro"');
if (ids.at(-1) !== 'close') problems.push('the last scene must be "close"');
if (new Set(ids).size !== ids.length) problems.push('scene ids must be unique');
if (!STYLES.includes(style)) problems.push(`style must be one of ${STYLES.join(', ')}`);
const changes = script.scenes.filter(s => !['intro', 'close', 'also'].includes(s.id));
const also = script.scenes.find(s => s.id === 'also');
if (also && (!Array.isArray(also.items) || !also.items.length)) problems.push('also: list the smaller changes in "items"');
if (also && ids.indexOf('also') !== ids.length - 2) problems.push('also: put it just before "close"');
if (!changes.length) problems.push('no scene has a screenshot: a week with no screenshots gets no video');
if (changes.length > 3) problems.push(`${changes.length} changes have a screenshot scene: the wall has 3 lit frames, so choose the 3 most important`);
for (const s of changes) {
  if (!s.image || !fs.existsSync(path.join(ROOT, s.image))) problems.push(`${s.id}: image not found: ${s.image}`);
  if (!['window', 'phone', 'dialog', 'detail'].includes(s.frame)) problems.push(`${s.id}: frame must be window, phone, dialog or detail`);
  if (!PLATES.includes(s.plate)) problems.push(`${s.id}: plate must be one of ${PLATES.join(', ')}`);
  if (!s.label) problems.push(`${s.id}: no label (the bold lead of the bullet)`);
  if (s.clip) {
    if (!s.clip.src || !fs.existsSync(path.join(ROOT, s.clip.src))) problems.push(`${s.id}: clip not found: ${s.clip?.src}`);
    if (!(s.clip.to > (s.clip.from || 0))) problems.push(`${s.id}: clip needs "to" after "from" (seconds)`);
    if (s.clip.to - (s.clip.from || 0) > 20) problems.push(`${s.id}: keep a clip to 20 seconds or less`);
  }
}
for (const s of script.scenes) {
  if (!s.say) problems.push(`${s.id}: no narration`);
  // The copy rules in AGENTS.md: calm, no exclamation marks, no "excited", no emoji.
  if (/!/.test(s.say || '')) problems.push(`${s.id}: no exclamation marks`);
  if (/\bexcit/i.test(s.say || '')) problems.push(`${s.id}: no "excited"`);
  if (/\p{Extended_Pictographic}/u.test(s.say || '')) problems.push(`${s.id}: no emoji`);
}
if (problems.length) { console.error(`script ${rel(path.join(VIDEO, 'weeks', date, file))}:\n  ${problems.join('\n  ')}`); process.exit(1); }

// ── 2. Narration ───────────────────────────────────────────────────────────
console.log(`narration (${script.voice || DEFAULT_VOICE})`);
const narration = await narrate(script);
console.log(`  ${narration.characters} characters in the script, ${narration.billed} sent to ElevenLabs this run`);

// ── 3. Timeline and mix ────────────────────────────────────────────────────
const dir = path.join(CACHE, name);
fs.mkdirSync(dir, { recursive: true });
// Screen recordings become numbered frames, so every render frame shows an exact one.
const clips = {};
for (const s of changes.filter(x => x.clip)) {
  const c = s.clip;
  const crop = c.crop ? `crop=${c.crop},` : '';
  const key = crypto.createHash('sha1').update(JSON.stringify([c.src, fs.statSync(path.join(ROOT, c.src)).size, c.from || 0, c.to, crop])).digest('hex').slice(0, 12);
  const out = path.join(CACHE, 'clips', key);
  if (!fs.existsSync(path.join(out, 'done'))) {
    fs.mkdirSync(out, { recursive: true });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(c.from || 0), '-to', String(c.to), '-i', path.join(ROOT, c.src),
      '-vf', `${crop}scale=1440:-2:flags=lanczos,fps=30`, '-q:v', '3', path.join(out, 'f%04d.jpg')]);
    fs.writeFileSync(path.join(out, 'done'), '');
  }
  const frames = fs.readdirSync(out).filter(f => f.endsWith('.jpg')).length;
  const [w, h] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path.join(out, 'f0001.jpg')], { encoding: 'utf8' }).trim().split(',').map(Number);
  clips[s.id] = { dir: `/video/cache/clips/${key}`, frames, fps: 30, aspect: w / h };
  console.log(`  clip ${s.id}: ${frames} frames from ${c.src}`);
}
const tl = buildTimeline({ date, script, narration, style, clips });
fs.writeFileSync(path.join(dir, 'timeline.json'), JSON.stringify(tl));
const mixFile = path.join(dir, 'mix.wav');
mix(tl, mixFile);
const speech = tl.scenes.reduce((s, x) => s + (x.voiceEnd - x.voiceAt), 0);
console.log(`timeline ${tl.duration.toFixed(1)} s (${speech.toFixed(1)} s of speech), ${changes.length} frames, style ${style}`);
if (tl.duration >= 60) console.warn(`  ⚠ ${tl.duration.toFixed(1)} s is not shorter than 60 s: shorten the narration`);

// --stills 0,4.5,9: a few frames as JPEGs in video/out/<name>/, for a quick look.
if (opt('stills')) {
  const outDir = path.join(VIDEO, 'out', name);
  fs.mkdirSync(outDir, { recursive: true });
  for (const t of opt('stills').split(',').map(Number)) {
    const f = path.join(outDir, `still-${t.toFixed(1)}.jpg`);
    await still({ name, t, out: f });
    console.log(`  ${rel(f)}`);
  }
  process.exit(0);
}

// ── 4. Render ──────────────────────────────────────────────────────────────
const preview = flag('preview');
const outDir = path.join(VIDEO, 'out', name);
fs.mkdirSync(outDir, { recursive: true });
// Only the week's own script.json writes to assets/; a test script stays in video/out/.
const toAssets = !preview && !opt('out') && file === 'script.json';
const out = opt('out') ? path.resolve(opt('out')) : preview ? path.join(outDir, 'week-preview.mp4') : toAssets ? path.join(ROOT, 'assets', date, 'week.mp4') : path.join(outDir, 'week.mp4');
const from = Number(opt('from') || 0), to = Math.min(tl.duration, Number(opt('to') || tl.duration));
console.log(`render ${preview ? '960×540 preview' : '1920×1080'} ${from}–${to.toFixed(1)} s`);
const frames = await renderFrames({ name, tl, dir: path.join(dir, 'chunks'), scale: preview ? 0.5 : 1, from, to });
const mb = await encode({ ...frames, mixFile, out, width: preview ? 960 : 1920, height: preview ? 540 : 1080 });
fs.rmSync(path.join(dir, 'chunks'), { recursive: true, force: true });
console.log(`  wrote ${rel(out)}  ${mb.toFixed(2)} MB`);

// ── 5. Poster ──────────────────────────────────────────────────────────────
const posterT = tl.poster ?? Math.min(tl.duration, (tl.scenes[0].voiceAt || 1.5) + 0.4);
{
  const poster = toAssets ? path.join(ROOT, 'assets', date, 'week-poster.jpg') : path.join(outDir, preview ? 'poster-preview.jpg' : 'week-poster.jpg');
  await still({ name, t: posterT, out: poster });
  console.log(`  wrote ${rel(poster)}  ${(fs.statSync(poster).size / 1024).toFixed(0)} KB`);
}

// ── 6. Checks ──────────────────────────────────────────────────────────────
const dur = probe(out, 'format=duration');
const size = fs.statSync(out).size / 1e6;
const loud = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', out, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
const lufs = Number((loud.match(/I:\s+(-?[\d.]+) LUFS/g) || []).pop()?.match(/-?[\d.]+/)[0]);
const { width, height } = { width: probe(out, 'stream=width'), height: probe(out, 'stream=height') };
const cues = tl.scenes.map(s => +(s.voiceAt + 0.4).toFixed(2));
const look = await inspect({ name, times: cues });
const missing = look.images.filter(i => !i.ok).map(i => i.src);
const thisWeek = changes.map(s => s.image);
const shown = thisWeek.filter(src => look.images.some(i => i.ok && i.src === `/${src}`));
console.log('\nchecks');
const line = (ok, text) => console.log(`  ${ok ? '✓' : '✗'} ${text}`);
line(dur < 60, `duration ${dur.toFixed(1)} s (under 60 s)`);
if (!preview) line(size <= 10 && width === 1920 && height === 1080, `${width}×${height}, ${size.toFixed(2)} MB (10 MB at most, 8 MB target)`);
line(Math.abs(lufs + 16) <= 1, `loudness ${lufs} LUFS (−16 target)`);
line(shown.length === thisWeek.length, `screenshots this week: ${shown.length} of ${thisWeek.length} load`);
line(!missing.length, missing.length ? `images that did not load: ${missing.join(', ')}` : `all ${look.images.length} images on the page load`);
console.log('  sync: the camera has landed 0.4 s after each line starts');
for (const [i, s] of tl.scenes.entries()) {
  const p = look.sync[i];
  const ok = s.kind !== 'change' || (p.scene === s.id && ['push', 'reframe'].includes(p.camera));
  line(ok, `${s.id.padEnd(14)} voice ${s.voiceAt.toFixed(2)}–${s.voiceEnd.toFixed(2)} s  camera ${p.camera}${p.scene ? ` at ${p.scene}` : ''}`);
}

// ── 7. Contact sheet ───────────────────────────────────────────────────────
const times = [0.3, posterT];
for (const s of tl.scenes.filter(x => x.kind === 'change')) times.push(s.voiceAt + 0.1, (s.voiceAt + s.voiceEnd) / 2, s.voiceEnd + 0.4);
const close = tl.scenes.at(-1);
times.push(close.voiceAt + 0.5, close.voiceEnd + 0.8, tl.duration - 0.9);
const sheetFile = sheet(out, path.join(outDir, preview ? 'sheet-preview.jpg' : 'sheet.jpg'), times.filter(t => t >= from && t < to).map(t => t - from));
console.log(`\ncontact sheet ${rel(sheetFile)}`);
