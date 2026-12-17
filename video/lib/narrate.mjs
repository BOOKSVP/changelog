// Voice first: reads every scene in one voice and keeps the audio plus the time of
// every word. Clips are cached by voice, settings and text, in cache/voice/, so a
// re-run costs nothing and a changed line costs only that line.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { speak, wordsFromAlignment } from './elevenlabs.mjs';
import { CACHE, VOICES, DEFAULT_VOICE, ttsText } from './week.mjs';

const duration = file => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }));

export async function narrate(script, { log = console.log } = {}) {
  const slug = script.voice || DEFAULT_VOICE;
  const voice = VOICES[slug] || { id: slug, name: slug };
  const settings = script.voiceSettings || undefined;
  const dir = path.join(CACHE, 'voice', slug);
  fs.mkdirSync(dir, { recursive: true });
  const out = [];
  let billed = 0;
  for (const [i, scene] of script.scenes.entries()) {
    const text = ttsText(script, scene.say);
    const key = crypto.createHash('sha1').update(JSON.stringify([voice.id, settings || null, text])).digest('hex').slice(0, 16);
    const file = path.join(dir, `${key}.mp3`);
    const meta = file.replace(/\.mp3$/, '.json');
    if (!fs.existsSync(meta)) {
      const near = s => (s ? ttsText(script, s.say) : undefined);
      const { audio, alignment } = await speak(voice.id, text, { settings, previousText: near(script.scenes[i - 1]), nextText: near(script.scenes[i + 1]) });
      fs.writeFileSync(file, audio);
      fs.writeFileSync(meta, JSON.stringify({ text, voice: voice.id, settings: settings || null, words: wordsFromAlignment(alignment) }, null, 1));
      billed += text.length;
      log(`  voiced ${scene.id} (${text.length} characters)`);
    }
    let { words } = JSON.parse(fs.readFileSync(meta, 'utf8'));
    // A little faster than the voice reads by nature: time-stretch, pitch kept.
    let clip = file;
    const tempo = script.tempo ?? 1.07;
    if (tempo !== 1) {
      clip = file.replace(/\.mp3$/, `-t${Math.round(tempo * 100)}.wav`);
      if (!fs.existsSync(clip)) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-af', `atempo=${tempo}`, '-ar', '48000', clip]);
      words = words.map(w => ({ ...w, start: w.start / tempo, end: w.end / tempo }));
    }
    // The timings come from the spoken text; show the written words where they line up.
    const display = scene.say.split(/\s+/);
    const mapped = words.length === display.length ? words.map((w, k) => ({ ...w, text: display[k] })) : words;
    out.push({ id: scene.id, file: clip, duration: duration(clip), words: mapped, characters: text.length });
  }
  return { voice: { slug, ...voice }, scenes: out, billed, characters: out.reduce((s, x) => s + x.characters, 0) };
}
