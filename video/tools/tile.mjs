// Review aid: tiles images three across.  node tools/tile.mjs out.jpg a.jpg b.jpg …
import { execFileSync } from 'node:child_process';
const [out, ...files] = process.argv.slice(2);
const w = 640, h = 360, cols = Math.min(3, files.length);
const scaled = files.map((_, i) => `[${i}:v]scale=${w}:${h}[a${i}]`).join(';');
const layout = files.map((_, i) => `${(i % cols) * w}_${Math.floor(i / cols) * h}`).join('|');
execFileSync('ffmpeg', ['-v', 'error', '-y', ...files.flatMap(f => ['-i', f]), '-filter_complex',
  `${scaled};${files.map((_, i) => `[a${i}]`).join('')}xstack=inputs=${files.length}:layout=${layout}:fill=black[v]`, '-map', '[v]', '-q:v', '3', out]);
console.log(out);
