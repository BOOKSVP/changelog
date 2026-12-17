// The salon wall's layout, in centimetres: where every frame hangs, its size, its
// moulding and mount, and what it holds. Blender builds the room from it (wall.py), and
// the composer uses the same file to put screenshots into the slots.
//
//   node video/wall/layout.mjs [seed=salon-1] [lit=3]   → video/wall/layout.json
//
// Kinds of frame:
//   lit       this week's frames: a white canvas under a picture light
//   archive   a white canvas in the general light: an earlier week's screenshot
//   painting  a museum painting from art/ (art), or a crop of a plate (plate, crop)
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const [seed = 'salon-1', litArg = '3'] = process.argv.slice(2);
const LIT = Number(litArg);

function rng(s) {
  let a = 0;
  for (const c of String(s)) a = (Math.imul(a, 31) + c.charCodeAt(0)) | 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const R = rng(seed);
const pick = list => list[Math.floor(R() * list.length)];
const weighted = pairs => { let r = R() * pairs.reduce((s, p) => s + p[1], 0); for (const [v, w] of pairs) if ((r -= w) <= 0) return v; return pairs[0][0]; };

// The camera sees 1300 × 731 cm of wall (16:9), from 30 cm below the floor line.
const VIEW = { x0: 0, x1: 1300, z0: -30, z1: 701.25 };
const TITLE = { x0: 50, x1: 330, z0: 250, z1: 520 };
const HANG = { x0: 350, x1: 1286, z0: 52, z1: 652 };
const GAP = 9;
const LIT_W = 190;                 // outer width of a lit frame
const PLATES = ['charcoal', 'sand', 'mist', 'linen', 'rose', 'indigo', 'chalk', 'umber', 'slate', 'olive', 'ochre', 'cobalt', 'sage', 'marble', 'oak', 'gallery'];

// Moulding width (as a share of the art width, with a floor in cm) and depth by style.
const STYLE = {
  gilt: { m: 0.075, min: 5, depth: 5.5 }, black: { m: 0.035, min: 2.4, depth: 3.5 }, white: { m: 0.04, min: 2.6, depth: 3.5 },
  oak: { m: 0.05, min: 3, depth: 4 }, walnut: { m: 0.06, min: 3.5, depth: 4.5 }, silver: { m: 0.055, min: 3.5, depth: 4.5 },
};
const STYLE_ODDS = [['gilt', 34], ['black', 20], ['white', 9], ['oak', 14], ['walnut', 15], ['silver', 8]];

let plateNo = 0;
const ARCHIVE_SLOTS = 7;
let archiveLeft = ARCHIVE_SLOTS;

const frames = [];
const leaves = [];             // pieces of wall that still need a painting
// A packed salon hang: split each free area again and again (guillotine cuts), and hang
// one frame in each piece, with a small gap. Big and small works end up side by side.
function pack(x0, x1, z0, z1, depth, slotChance) {
  const w = x1 - x0, h = z1 - z0;
  const area = w * h;
  const stop = area < 4200 || (depth >= 3 && R() < (area < 9000 ? 0.7 : area < 20000 ? 0.3 : 0.04));
  if (!stop && Math.min(w, h) > 56) {
    const vertical = w / h > 1.25 ? true : h / w > 1.25 ? false : R() < 0.5;
    const t = 0.32 + R() * 0.36;
    if (vertical) { const c = x0 + w * t; pack(x0, c, z0, z1, depth + 1, slotChance); pack(c, x1, z0, z1, depth + 1, slotChance); }
    else { const c = z0 + h * t; pack(x0, x1, z0, c, depth + 1, slotChance); pack(x0, x1, c, z1, depth + 1, slotChance); }
    return;
  }
  // One frame in this piece: nearly fill it, nudged a little so edges do not line up.
  const ow = Math.max(24, w - GAP - R() * Math.min(18, w * 0.12));
  const oh = Math.max(24, h - GAP - R() * Math.min(18, h * 0.12));
  if (archiveLeft > 0 && ow > 60 && oh > 50 && ow * oh < 17000 && R() < slotChance) {
    archiveLeft--;
    const style = weighted([['black', 3], ['white', 2], ['oak', 2], ['silver', 1]]);
    place(fitted('archive', ow, oh, style, true), x0, x1, z0, z1);
  } else leaves.push({ x0, x1, z0, z1, ow, oh });
}
function place(f, x0, x1, z0, z1) {
  frames.push({ ...f, x: x0 + (x1 - x0) / 2 + (R() - 0.5) * (x1 - x0 - GAP - f.outerW), z: z0 + (z1 - z0) / 2 + (R() - 0.5) * (z1 - z0 - GAP - f.outerH) });
}
// A frame for art of a given aspect, as large as fits in ow × oh.
function framedArt(kind, aspect, ow, oh, style, mounted, extra) {
  const f = fitted(kind, ow, oh, style, mounted);
  const edge = f.moulding + f.mount;
  let aw = f.artW, ah = aw / aspect;
  if (ah > f.artH) { ah = f.artH; aw = ah * aspect; }
  return { ...f, artW: aw, artH: ah, outerW: aw + 2 * edge, outerH: ah + 2 * edge, ...extra };
}
// A frame whose outer size is ow × oh.
function fitted(kind, ow, oh, style, mounted, extra = {}) {
  const st = STYLE[style];
  const m = Math.max(st.min, Math.min(ow, oh) * st.m);
  const p = mounted ? Math.max(4, Math.min(ow, oh) * 0.08) : 0;
  return { kind, style, artW: ow - 2 * (m + p), artH: oh - 2 * (m + p), moulding: +m.toFixed(2), mount: +p.toFixed(2), depth: st.depth, outerW: ow, outerH: oh, ...extra };
}

// Lit frames sit in a row a little below the middle; the hang packs around them.
const LIT_H = LIT_W / 1.45;
const litZ = 250;
const bandW = (HANG.x1 - HANG.x0) / LIT;
const lits = [];
for (let i = 0; i < LIT; i++) {
  const cx = HANG.x0 + bandW * (i + 0.5) + (R() - 0.5) * bandW * 0.18;
  const style = ['gilt', 'black', 'walnut', 'white'][i % 4];
  const f = fitted('lit', LIT_W, LIT_H, style, style !== 'gilt', { slot: i });
  lits.push({ ...f, x: cx, z: litZ + (R() - 0.5) * 30 });
}
frames.push(...lits);
// Free areas: the strips between and beside the lit frames, and above and below each.
const LIGHT_ROOM = 34;          // the picture light needs space above its frame
let left = HANG.x0;
for (const L of lits) {
  const lx0 = L.x - L.outerW / 2 - GAP / 2, lx1 = L.x + L.outerW / 2 + GAP / 2;
  if (lx0 - left > 40) pack(left, lx0, HANG.z0, HANG.z1, 0, 0.3);
  pack(lx0, lx1, L.z + L.outerH / 2 + LIGHT_ROOM, HANG.z1, 1, 0.45);
  pack(lx0, lx1, HANG.z0, L.z - L.outerH / 2 - GAP / 2, 1, 0.45);
  left = lx1;
}
if (HANG.x1 - left > 40) pack(left, HANG.x1, HANG.z0, HANG.z1, 0, 0.3);
// The largest pieces get the museum paintings (art/art.json), each one once, matched to
// the piece's shape; the smaller pieces get crops of the plates, like modern abstracts.
const ART = JSON.parse(fs.readFileSync(path.join(HERE, 'art', 'art.json'), 'utf8'));
const unused = [...ART];
leaves.sort((p, q) => q.ow * q.oh - p.ow * p.oh);
for (const lf of leaves) {
  const shape = lf.ow / lf.oh;
  if (unused.length && lf.ow * lf.oh > 1500) {
    unused.sort((p, q) => Math.abs(Math.log(p.aspect / shape)) - Math.abs(Math.log(q.aspect / shape)));
    const art = unused.shift();
    const style = weighted([['gilt', 62], ['walnut', 16], ['black', 12], ['silver', 6], ['oak', 4]]);
    // Trim the painting by up to 18% towards the piece's shape, from the centre.
    const t = Math.min(art.aspect * 1.18, Math.max(art.aspect / 1.18, shape));
    const crop = t > art.aspect ? { x: 0, y: +((1 - art.aspect / t) / 2).toFixed(4), w: 1, h: +(art.aspect / t).toFixed(4) }
                                : { x: +((1 - t / art.aspect) / 2).toFixed(4), y: 0, w: +(t / art.aspect).toFixed(4), h: 1 };
    place(framedArt('painting', t, lf.ow, lf.oh, style, false, { art: art.file, crop }), lf.x0, lf.x1, lf.z0, lf.z1);
  } else {
    const style = weighted(STYLE_ODDS);
    const f = fitted('painting', lf.ow, lf.oh, style, style !== 'gilt' && R() < 0.2);
    const aspect = f.artW / f.artH;
    const cropH = Math.min(1, 1.5 / aspect) * (0.4 + R() * 0.55);
    const cropW = cropH * aspect / 1.5;
    f.plate = PLATES[plateNo++ % PLATES.length];
    f.crop = { x: +(R() * (1 - cropW)).toFixed(3), y: +(R() * (1 - cropH)).toFixed(3), w: +cropW.toFixed(3), h: +cropH.toFixed(3) };
    place(f, lf.x0, lf.x1, lf.z0, lf.z1);
  }
}
frames.forEach((f, i) => { f.id = `f${String(i).padStart(2, '0')}`; });
let a = 0;
for (const f of frames) if (f.kind === 'archive') f.slot = a++;
for (const f of frames) for (const k of ['artW', 'artH', 'outerW', 'outerH', 'x', 'z']) f[k] = +f[k].toFixed(2);

const out = { seed, units: 'cm', view: VIEW, title: TITLE, hang: HANG, lit: LIT, frames };
fs.writeFileSync(path.join(HERE, 'layout.json'), JSON.stringify(out, null, 1));
console.log(`layout.json: ${frames.length} frames (${LIT} lit, ${a} archive slots, ${frames.filter(f => f.art).length} museum paintings, ${frames.filter(f => f.plate).length} plate crops)`);
