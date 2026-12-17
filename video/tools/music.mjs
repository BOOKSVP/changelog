// The music bed, made one time and committed as music/bed.mp3. Every week uses it
// again, so music has no weekly cost. Re-run only to replace the bed.
//
//   node tools/music.mjs [seconds=70]
import fs from 'node:fs';
import path from 'node:path';
import { music, subscription } from '../lib/elevenlabs.mjs';
import { VIDEO } from '../lib/week.mjs';

const seconds = Number(process.argv[2] || 70);
const PROMPT = [
  'Calm, modern instrumental bed for a short weekly product update with a voiceover, about 96 bpm, in a major key.',
  'Light, a little bright and quietly optimistic: plucked piano and soft marimba over warm pads, a gentle pulse and a light brushed shaker.',
  'Contemporary and elegant, like the opening morning of an art fair.',
  'No vocals, no big drums, no build or drop; steady from start to finish with a clean, soft ending.',
].join(' ');
const out = path.join(VIDEO, 'music', 'bed.mp3');
const usage = () => subscription().then(s => s.character_count, () => null);   // needs the user_read permission
const before = await usage();
const audio = await music(PROMPT, seconds * 1000);
const after = await usage();
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, audio);
fs.writeFileSync(path.join(VIDEO, 'music', 'bed.json'), JSON.stringify({ prompt: PROMPT, seconds, model: 'music_v1', made: new Date().toISOString().slice(0, 10) }, null, 1));
console.log(`${path.relative(VIDEO, out)}  ${(audio.length / 1e6).toFixed(2)} MB`);
console.log(before === null ? 'credits used: unknown (the key cannot read the subscription)' : `credits used: ${after - before}`);
