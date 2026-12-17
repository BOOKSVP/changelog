// Joins the narration and the script into one timeline that the composer plays, and
// mixes the soundtrack: the voice, the music bed ducked under it, and any sound
// effects, mastered to −16 LUFS.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { VIDEO, ROOT, CACHE, archive, plateNotes, longDate } from './week.mjs';

// Seconds around each line: `pre` before the voice, `pad` after it, then `gap` (the
// camera moves on in the gap). The close holds for `tail` after its last word.
const PACE = {
  salon: { intro: { pre: 0.5, pad: 0.1, gap: 0.6 }, change: { pre: 0.1, pad: 0.2, gap: 0.6 }, also: { pre: 0.1, pad: 0.15, gap: 0.35 }, close: { pre: 0.1, tail: 2.6 } },
  auction: { intro: { pre: 0.9, pad: 0.1, gap: 0.6 }, change: { pre: 0.1, pad: 0.3, gap: 0.6 }, also: { pre: 0.1, pad: 0.2, gap: 0.5 }, close: { pre: 0.1, tail: 3.3 } },
};

// intro and close by id; "also" lists the smaller changes; any other scene is a change.
const kindOf = s => (s.id === 'intro' ? 'intro' : s.id === 'close' ? 'close' : s.id === 'also' ? 'also' : 'change');

export function buildTimeline({ date, script, narration, style, clips = {} }) {
  const pace = PACE[style];
  const notes = plateNotes();
  let t = 0;
  const scenes = [];
  let lot = 0;
  for (const s of script.scenes) {
    const n = narration.scenes.find(x => x.id === s.id);
    const kind = kindOf(s);
    const p = { ...pace[kind], ...(s.pre !== undefined && { pre: s.pre }), ...(s.pad !== undefined && { pad: s.pad }), ...(s.gap !== undefined && { gap: s.gap }) };
    const start = t, voiceAt = t + p.pre, voiceEnd = voiceAt + n.duration;
    const end = kind === 'close' ? voiceEnd + p.tail : voiceEnd + p.pad + p.gap;
    const scene = { id: s.id, kind, say: s.say, start, voiceAt, voiceEnd, end, file: n.file,
      words: n.words.map(w => ({ text: w.text, start: +(voiceAt + w.start).toFixed(3), end: +(voiceAt + w.end).toFixed(3) })) };
    if (kind === 'change') {
      Object.assign(scene, { lot: ++lot, image: s.image, frame: s.frame, plate: s.plate, label: s.label, group: s.group || 'new',
        medium: notes[s.plate] ? `Screenshot on ${notes[s.plate].what.replace(/, close-up$/, '').replace(/^./, c => c.toLowerCase())}` : 'Screenshot' });
      // A screen recording that takes over the frame at the cue word.
      if (s.clip) {
        const cue = s.clip.cue && scene.words.find(w => w.text.replace(/[^\w]/g, '').toLowerCase() === s.clip.cue.toLowerCase());
        scene.clip = { ...clips[s.id], at: cue ? cue.start - 0.15 : voiceAt + (voiceEnd - voiceAt) * 0.35 };
        if (s.clip.cue && !cue) console.warn(`  ⚠ ${s.id}: cue word "${s.clip.cue}" is not in the line; the clip starts a third of the way in`);
      }
    }
    if (kind === 'also') {
      // Each smaller change's label shows at its cue word, or spread along the line.
      const items = (s.items || []).map((it, k, all) => {
        const it2 = typeof it === 'string' ? { label: it } : it;
        const cue = it2.cue && scene.words.find(w => w.text.replace(/[^\w]/g, '').toLowerCase() === it2.cue.toLowerCase());
        return { label: it2.label, at: cue ? cue.start - 0.1 : voiceAt + (voiceEnd - voiceAt) * (k / all.length) };
      });
      scene.items = items;
    }
    scenes.push(scene);
    t = end;
  }
  const close = scenes.find(s => s.kind === 'close');
  const sfx = style === 'auction' && close ? [{ kind: 'gavel', t: +(close.voiceEnd + 0.55).toFixed(3) }] : [];
  return {
    date, dateLong: longDate(date), style, wall: script.wall || null, title: script.title || 'Changelog',
    duration: +t.toFixed(3), poster: script.poster ?? null, sfx,
    music: { file: script.music?.file || 'video/music/bed.mp3', from: script.music?.from || 0, gain: script.music?.gain ?? -15 },
    archive: style === 'salon' ? archive(date) : [], scenes,
  };
}

// A wooden gavel on a block, made with ffmpeg: a damped knock, a click, a short room.
function gavel() {
  const file = path.join(CACHE, 'sfx', 'gavel.wav');
  if (fs.existsSync(file)) return file;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const expr = '0.85*sin(2*PI*165*t)*exp(-26*t)+0.45*sin(2*PI*330*t+1)*exp(-40*t)+0.3*sin(2*PI*1120*t)*exp(-85*t)+0.55*(random(0)*2-1)*exp(-320*t)';
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `aevalsrc=${expr}:s=48000:d=0.9`,
    '-af', 'lowpass=f=5000,aecho=0.8:0.45:38|71:0.22|0.12,volume=0.9', '-ac', '2', file]);
  return file;
}

export function mix(tl, out) {
  const inputs = [], parts = [];
  tl.scenes.forEach((s, i) => {
    inputs.push('-i', s.file);
    parts.push(`[${i}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${Math.round(s.voiceAt * 1000)}:all=1[v${i}]`);
  });
  const n = tl.scenes.length;
  const dur = tl.duration.toFixed(3);
  let graph = `${parts.join(';')};${tl.scenes.map((_, i) => `[v${i}]`).join('')}amix=inputs=${n}:normalize=0,apad=whole_dur=${dur}[voice];[voice]asplit=2[vk][vm];`;
  // The music: video/music/bed.mp3, or the week's own track (script "music").
  const bed = path.join(ROOT, tl.music.file);
  if (!fs.existsSync(bed)) throw new Error(`music not found: ${tl.music.file}`);
  inputs.push('-ss', String(tl.music.from), '-i', bed);
  // The bed sits low, dips further under speech, and fades out across the end card.
  graph += `[${n}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${dur},asetpts=PTS-STARTPTS,volume=${tl.music.gain}dB,afade=t=in:d=0.6,afade=t=out:st=${(tl.duration - 3.2).toFixed(3)}:d=3.2[bed];` +
    `[bed][vk]sidechaincompress=threshold=0.02:ratio=5:attack=40:release=600:makeup=1[ducked];`;
  const extra = [];
  tl.sfx.forEach((fx, k) => {
    inputs.push('-i', gavel());
    graph += `[${n + 1 + k}:a]aresample=48000,adelay=${Math.round(fx.t * 1000)}:all=1,apad=whole_dur=${dur}[fx${k}];`;
    extra.push(`[fx${k}]`);
  });
  graph += `[vm][ducked]${extra.join('')}amix=inputs=${2 + extra.length}:normalize=0,atrim=0:${dur}[pre]`;
  const raw = out.replace(/\.wav$/, '-raw.wav');
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', graph, '-map', '[pre]', '-ar', '48000', '-c:a', 'pcm_s16le', raw]);
  // Two-pass loudness: measure, then normalise to −16 LUFS, −1.5 dBTP.
  const probe = spawnSync('ffmpeg', ['-hide_banner', '-i', raw, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const m = JSON.parse(probe.slice(probe.lastIndexOf('{'), probe.lastIndexOf('}') + 1));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-af',
    `loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`,
    '-ar', '48000', '-c:a', 'pcm_s16le', out]);
  fs.rmSync(raw);
}
