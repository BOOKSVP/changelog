// Paths, the week's script.json, and the archive of earlier screenshots.
import fs from 'node:fs';
import path from 'node:path';

export const VIDEO = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const ROOT = path.resolve(VIDEO, '..');
export const CACHE = path.join(VIDEO, 'cache');

// The changelog voice is a clone (see VOICE.md). The others are from the ARTSVP demos
// shortlist: British voices from the ElevenLabs Voice Library.
export const DEFAULT_VOICE = 'changelog';
export const VOICES = {
  changelog: { id: 'mGWLGP4AapSpZ1ceZRS9', name: 'ARTSVP changelog (cloned)' },
  katherine: { id: 'NtS6nEHDYMQC9QczMQuq', name: 'Katherine – Calm Luxury Narrator' },
  elizabeth: { id: 'AXdMgz6evoL7OPd7eU12', name: 'Elizabeth – Precise, Clear and Natural' },
  alexander: { id: 'mZ8K1MPRiT5wDQaasg3i', name: 'Alexander Kensington – Studio Quality' },
  archer: { id: 'Fahco4VZzobUeiPqni1S', name: 'Archer – Conversational' },
};

export const STYLES = ['salon', 'auction'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const longDate = d => { const [y, m, day] = d.split('-').map(Number); return `${day} ${MONTHS[m - 1]} ${y}`; };

export function loadScript(date, file = 'script.json') {
  const p = path.join(VIDEO, 'weeks', date, file);
  if (!fs.existsSync(p)) throw new Error(`no script: ${path.relative(ROOT, p)}`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

// Words the voice would otherwise guess at ("ARTSVP" → "Art-S-V-P").
// Said as the word Art, then the three letters: full stops keep the S off "Art".
const PRONOUNCE = { 'changelog.artsvp.com': 'changelog dot Art. S. V. P. dot com', ARTSVP: 'Art. S. V. P.' };
export function ttsText(script, text) {
  let out = text;
  for (const [word, spoken] of Object.entries({ ...PRONOUNCE, ...(script.pronounce || {}) })) out = out.replaceAll(word, spoken);
  return out;
}

// Plate descriptions from assets/plates/CREDITS.md, for the medium line on a label.
export function plateNotes() {
  const md = fs.readFileSync(path.join(ROOT, 'assets/plates/CREDITS.md'), 'utf8');
  const notes = {};
  for (const line of md.split('\n')) {
    const m = line.match(/^\|\s*`(\w+)`\s*\|\s*(\w+)\s*\|\s*([^|]+?)\s*\|/);
    if (m) notes[m[1]] = { tone: m[2], what: m[3] };
  }
  return notes;
}
export const PLATES = fs.readdirSync(path.join(ROOT, 'assets/plates')).filter(f => f.endsWith('.jpg')).map(f => f.slice(0, -4)).sort();

// Every framed screenshot of the entries before `date`, newest first: the archive the
// salon wall hangs around this week's frames.
const IMG_RE = /^\s*!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)\s*$/;
const FRAMES = ['window', 'phone', 'dialog', 'detail'];
export function archive(date) {
  const dir = path.join(ROOT, 'entries');
  const seen = new Set();
  const out = [];
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort().reverse()) {
    const raw = fs.readFileSync(path.join(dir, f), 'utf8');
    const d = (raw.match(/^date:\s*"?(\d{4}-\d\d-\d\d)/m) || [])[1];
    if (!d || d >= date) continue;
    for (const line of raw.split('\n')) {
      const m = line.match(IMG_RE);
      if (!m || /^https?:/.test(m[2]) || seen.has(m[2])) continue;
      const words = (m[3] || '').toLowerCase().split(/\s+/);
      const frame = words.find(w => FRAMES.includes(w));
      if (!frame || !fs.existsSync(path.join(ROOT, m[2]))) continue;
      seen.add(m[2]);
      out.push({ src: m[2], alt: m[1], frame, plate: words.find(w => PLATES.includes(w)) || null, date: d });
    }
  }
  return out;
}
