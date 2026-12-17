// Thin ElevenLabs REST client: speech with word timings, and music. Copied from the
// ARTSVP demos pipeline and cut down. The key lives outside every repo, in
// ~/.config/artsvp/elevenlabs.env (ELEVENLABS_API_KEY=…), and is never logged.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ENV_FILE = path.join(os.homedir(), '.config/artsvp/elevenlabs.env');
if (!process.env.ELEVENLABS_API_KEY && fs.existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
const KEY = process.env.ELEVENLABS_API_KEY;
const BASE = 'https://api.elevenlabs.io';

async function call(method, pathname, { query, json, raw } = {}) {
  if (!KEY) throw new Error(`ELEVENLABS_API_KEY missing (expected in ${ENV_FILE})`);
  const url = new URL(pathname, BASE);
  for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null) url.searchParams.set(k, v);
  const headers = { 'xi-api-key': KEY };
  let body;
  if (json) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { method, headers, body });
    if (res.ok) return raw ? Buffer.from(await res.arrayBuffer()) : res.json();
    const text = await res.text();
    // 429 = concurrency or rate limit: back off and retry a few times.
    if ((res.status === 429 || res.status >= 500) && attempt < 5) { await new Promise(r => setTimeout(r, 1500 * attempt)); continue; }
    throw new Error(`ElevenLabs ${method} ${url.pathname} → ${res.status}: ${text.slice(0, 600)}`);
  }
}

// Credits used so far this period, for cost reports.
export const subscription = () => call('GET', '/v1/user/subscription');

// Speech + character-level timings. Returns { audio: Buffer, alignment }.
export async function speak(voiceId, text, { model = 'eleven_v4', settings, previousText, nextText, seed = 7, format = 'mp3_44100_192' } = {}) {
  const json = { text, model_id: model, seed };
  if (settings) json.voice_settings = settings;
  if (previousText) json.previous_text = previousText;
  if (nextText) json.next_text = nextText;
  const r = await call('POST', `/v1/text-to-speech/${voiceId}/with-timestamps`, { query: { output_format: format }, json });
  return { audio: Buffer.from(r.audio_base64, 'base64'), alignment: r.alignment || r.normalized_alignment };
}

export const music = (prompt, lengthMs, { format = 'mp3_44100_192' } = {}) =>
  call('POST', '/v1/music', { query: { output_format: format }, json: { prompt, music_length_ms: lengthMs, model_id: 'music_v1' }, raw: true });

// Character alignment → words with start and end seconds.
export function wordsFromAlignment({ characters, character_start_times_seconds: s, character_end_times_seconds: e }) {
  const words = [];
  let cur = null;
  characters.forEach((ch, i) => {
    if (/\s/.test(ch)) { if (cur) { words.push(cur); cur = null; } return; }
    if (!cur) cur = { text: '', start: s[i], end: e[i] };
    cur.text += ch; cur.end = e[i];
  });
  if (cur) words.push(cur);
  return words;
}

// Speech to text, with word timings: to check how a word was really said.
export async function transcribe(audio, { model = 'scribe_v1', language = 'en' } = {}) {
  if (!KEY) throw new Error(`ELEVENLABS_API_KEY missing (expected in ${ENV_FILE})`);
  const form = new FormData();
  form.append('model_id', model);
  form.append('language_code', language);
  form.append('file', new Blob([audio], { type: 'audio/mpeg' }), 'clip.mp3');
  const res = await fetch(new URL('/v1/speech-to-text', BASE), { method: 'POST', headers: { 'xi-api-key': KEY }, body: form });
  if (!res.ok) throw new Error(`ElevenLabs speech-to-text → ${res.status}: ${(await res.text()).slice(0, 400)}`);
  return res.json();
}
