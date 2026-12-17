// Salon hang on a rendered wall. Blender renders the room one time (video/wall/): a light
// grey wall hung with 40 museum paintings, three lit frames under picture lights, and
// a few empty archive frames. Here the wall gets the week's colour, this week's
// screenshots go into the lit frames, earlier weeks' screenshots into the archive frames,
// and the camera moves over the image: the whole wall, then a glide and a push to each
// lit frame while the voice explains it, then back to the whole wall.
import { clamp, lerp, ease, easeSine, ramp, esc, h, rng, artHTML, shotRect } from '../kit.js';
import { paintWall } from '../wallpaint.js';

const SCREEN = { w: 1920, h: 1080 };
const ARRIVE = { x0: 640, x1: 1850, y0: 110, y1: 970 };   // where a lit frame sits when the camera arrives
const PUSH = { x0: 610, x1: 1870, y0: 64, y1: 1016 };    // where its screenshot sits at the end of the push
const RENDER = '/video/wall/render';

// One wall colour a week, in turn. Deep museum colours that a white screen stands out on.
export const WALLS = ['#5a1f1c', '#1f3a30', '#22304a', '#4a2a3c', '#2d3b2a', '#6a4426', '#1d3b40', '#3d2a22', '#30304a', '#4f1f2a'];
export function wallFor(date) {
  const week = Math.round(Date.parse(`${date}T00:00:00Z`) / (7 * 864e5));
  return WALLS[((week % WALLS.length) + WALLS.length) % WALLS.length];
}

const load = src => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error(`cannot load ${src}`)); i.src = src; });

export async function mount({ stage, TL }) {
  const link = document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('./salon.css', import.meta.url) }));
  await new Promise(r => { link.onload = r; link.onerror = r; });
  const R = rng(`salon-${TL.date}`);
  const changes = TL.scenes.filter(s => s.kind === 'change');
  const intro = TL.scenes.find(s => s.kind === 'intro');
  const close = TL.scenes.find(s => s.kind === 'close');
  const slots = await (await fetch(`${RENDER}/slots.json`)).json();
  const litSlots = slots.frames.filter(f => f.kind === 'lit').sort((a, b) => a.slot - b.slot);
  if (changes.length > litSlots.length) throw new Error(`the wall has ${litSlots.length} lit frames; this week has ${changes.length} changes`);
  // The first N lit frames; the render onN has exactly their picture lights on.
  const N = changes.length;
  const use = litSlots.slice(0, N);
  const [off, on, mask] = await Promise.all([load(`${RENDER}/off.jpg`), load(`${RENDER}/on${N}.jpg`), load(`${RENDER}/mask.png`)]);
  const WW = off.naturalWidth, WH = off.naturalHeight;
  const wallColour = TL.wall || wallFor(TL.date);
  const offC = paintWall(off, mask, wallColour);
  const onC = paintWall(on, mask, wallColour);
  const px = r => ({ x: r.x * WW, y: r.y * WH, w: r.w * WW, h: r.h * WH });

  // The average colour of the render in a box: how the light falls on a white canvas.
  const sample = (canvas, r) => {
    const d = canvas.getContext('2d').getImageData(Math.round(r.x), Math.round(r.y), Math.max(1, Math.round(r.w)), Math.max(1, Math.round(r.h))).data;
    let s = [0, 0, 0], n = 0;
    for (let i = 0; i < d.length; i += 16) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; n++; }
    return s.map(v => v / n);
  };
  // Light on a canvas as a top-to-bottom gradient of three samples, scaled so white is 1.
  const lightOf = (canvas, a) => [0.08, 0.5, 0.92].map(f => sample(canvas, { x: a.x + a.w * 0.2, y: a.y + a.h * (f - 0.06), w: a.w * 0.6, h: a.h * 0.12 }).map(v => Math.min(1, v / 236)));
  const grad = L => `linear-gradient(180deg, ${L.map((c, i) => `rgb(${c.map(v => Math.round(v * 255)).join(',')}) ${[0, 50, 100][i]}%`).join(', ')})`;

  // ── The room ───────────────────────────────────────────────────────────────
  const world = h(`<div class="sworld" style="width:${WW}px;height:${WH}px"></div>`);
  offC.className = 'plate-off'; world.append(offC);
  // Each lit frame's light comes on by itself: a soft-edged piece of the lit render over it.
  const lights = use.map(sl => {
    const o = px(sl.outer);
    const box = { x: o.x - o.w * 0.75, y: o.y - o.h * 1.5, w: o.w * 2.5, h: o.h * 3.1 };
    box.x = Math.max(0, box.x); box.y = Math.max(0, box.y);
    box.w = Math.min(WW - box.x, box.w); box.h = Math.min(WH - box.y, box.h);
    const c = document.createElement('canvas');
    c.width = Math.round(box.w); c.height = Math.round(box.h);
    const ctx = c.getContext('2d');
    ctx.drawImage(onC, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height);
    ctx.globalCompositeOperation = 'destination-in';
    const g = ctx.createRadialGradient(c.width / 2, c.height * 0.5, Math.min(c.width, c.height) * 0.3, c.width / 2, c.height * 0.5, Math.max(c.width, c.height) * 0.52);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
    c.className = 'light';
    Object.assign(c.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
    world.append(c);
    return c;
  });

  // This week's screenshots in the lit frames.
  const nodes = use.map((sl, i) => {
    const s = changes[i], a = px(sl.art);
    // A screen recording plays as a window on the plate, as big as fits with a margin.
    let clip = null;
    if (s.clip) {
      let cw = a.w * 0.9, ch = cw / s.clip.aspect;
      if (ch > a.h * 0.86) { ch = a.h * 0.86; cw = ch * s.clip.aspect; }
      clip = { ...s.clip, rect: { x: a.x + (a.w - cw) / 2, y: a.y + (a.h - ch) / 2, w: cw, h: ch } };
    }
    const node = h(`<div class="slot lit" style="left:${a.x}px;top:${a.y}px;width:${a.w}px;height:${a.h}px">
        ${artHTML({ src: s.image, frame: s.frame, plate: s.plate, w: a.w, h: a.h })}
        ${clip ? `<div class="clipwin" style="left:${clip.rect.x - a.x}px;top:${clip.rect.y - a.y}px;width:${clip.rect.w}px;height:${clip.rect.h}px;font-size:${(a.w / 100).toFixed(3)}px"><img src="${clip.dir}/f0001.jpg" alt=""></div>` : ''}
        <i class="shade"></i></div>`);
    world.append(node);
    return { s, sl, node, art: node.querySelector('.art'), shot: node.querySelector('.art > div'), shade: node.querySelector('.shade'), outer: px(sl.outer),
      clip, clipEl: node.querySelector('.clipwin'), clipImg: node.querySelector('.clipwin img'), clipFrame: 1,
      Loff: lightOf(offC, a), Lon: lightOf(onC, a) };
  });
  // Earlier weeks in the archive frames, and the unused lit frames.
  const spare = [...slots.frames.filter(f => f.kind === 'archive'), ...litSlots.filter(sl => !use.includes(sl))];
  const past = [...TL.archive];
  for (let i = past.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [past[i], past[j]] = [past[j], past[i]]; }
  spare.forEach((sl, i) => {
    const p = past[i % Math.max(1, past.length)];
    if (!p) return;
    const a = px(sl.art);
    const node = h(`<div class="slot" style="left:${a.x}px;top:${a.y}px;width:${a.w}px;height:${a.h}px">
        ${artHTML({ src: p.src, frame: p.frame, plate: p.plate || 'slate', w: a.w, h: a.h })}<i class="shade"></i></div>`);
    node.querySelector('.shade').style.background = grad(lightOf(offC, a));
    world.append(node);
  });

  // The wall text, lettered in the empty space on the left.
  const T = px(slots.title);
  const lum = [1, 3, 5].map(k => parseInt(wallColour.slice(k, k + 2), 16)).reduce((s, v, k) => s + v * [0.2126, 0.7152, 0.0722][k], 0);
  const ink = lum > 140 ? '#231d18' : '#f1e7d8';
  const text = (cls, html) => h(`<div class="walltext ${cls}" style="left:${T.x}px;top:${T.y}px;width:${T.w}px;height:${T.h}px;color:${ink};font-size:${(T.w / 100).toFixed(2)}px">${html}</div>`);
  // The ARTSVP logo (white letters; darkened on a light wall), then the word Changelog.
  const logo = `<img class="logo" src="/logo-dark.png" alt="ARTSVP"${lum > 140 ? ' style="filter:invert(1) brightness(.2)"' : ''}>`;
  const titleA = text('', `${logo}<h1>${esc(TL.title)}</h1><p class="date">${esc(TL.dateLong)}</p>`);
  const titleB = text('end', `${logo}<h1>${esc(TL.title)}</h1><p class="date">See you next week</p>`);
  world.append(titleA, titleB);
  stage.append(world);
  stage.append(h('<i class="room-shade"></i>'));
  stage.classList.add('salon');

  // The wall label, in screen space, like the card beside a work.
  const label = h(`<div class="slabel"><div class="artist">ARTSVP</div><div class="title"></div><div class="meta"></div><div class="medium"></div><i class="dot"></i></div>`);
  stage.append(label);
  // Smaller changes: a stack of small labels, one at each cue.
  const also = TL.scenes.find(x => x.kind === 'also');
  const alsoBox = h(`<div class="also"><div class="eyebrow">Also this week</div></div>`);
  const alsoCards = (also?.items || []).map(it => alsoBox.appendChild(h(`<div class="acard"><span>${esc(it.label.replace(/\.$/, ''))}</span><i class="dot"></i></div>`)));
  stage.append(alsoBox);
  const curtain = stage.appendChild(h('<i class="curtain"></i>'));

  // ── Camera: the world point at the centre of the screen, and a zoom ─────────
  const fit = (r, box) => {
    const z = Math.min((box.x1 - box.x0) / r.w, (box.y1 - box.y0) / r.h);
    const sx = (box.x0 + box.x1) / 2, sy = (box.y0 + box.y1) / 2;
    return { z, cx: r.x + r.w / 2 - (sx - SCREEN.w / 2) / z, cy: r.y + r.h / 2 - (sy - SCREEN.h / 2) / z };
  };
  let camAt = null;
  const wide = { z: SCREEN.w / WW, cx: WW / 2, cy: WH / 2 };
  function plan() {
    // The camera starts a little in and drifts out to the whole wall.
    const wideIn = { z: wide.z * 1.06, cx: WW / 2 - WW * 0.025, cy: WH / 2 };
    for (const n of nodes) {
      n.arrive = fit(n.outer, ARRIVE);
      const r = shotRect(n.art, world);
      const img = n.art.querySelector('.shot');
      // Push until the screenshot fills the push box; a tall one shows from its top.
      // Never past 1.1 of the screenshot's own pixels. A small detail capture may take
      // the wall to 2.8× its pixels: the wall softens around it like a shallow focus.
      const contain = fit(r, PUSH);
      const shown = img.getBoundingClientRect().width;
      const z = clamp(contain.z, n.arrive.z * 1.2, Math.min(n.arrive.z * 3.4, (img.naturalWidth / shown) * 1.1, 2.8));
      const cxScreen = (PUSH.x0 + PUSH.x1) / 2;
      const top = r.h * z > PUSH.y1 - PUSH.y0 ? PUSH.y0 + 12 : (PUSH.y0 + PUSH.y1) / 2 - (r.h * z) / 2;
      n.push = { z, cx: r.x + r.w / 2 - (cxScreen - SCREEN.w / 2) / z, cy: r.y + (SCREEN.h / 2 - top) / z };
      if (n.clip) {
        n.clipPush = fit(n.clip.rect, { x0: 640, x1: 1840, y0: 90, y1: 990 });
        n.clipPush.z = Math.min(n.clipPush.z, 2.8);
        n.clipEnd = { ...n.clipPush, z: n.clipPush.z * 1.025 };
      }
    }
    const segs = [];
    let at = wideIn, atT = 0;
    const move = (t1, to, kind, t0 = atT) => { segs.push({ t0, t1, a: at, b: to, kind }); at = to; atT = t1; };
    move(intro ? intro.voiceEnd : 1.5, wide, 'drift');
    // Quick glides that land as the line starts, then a steady push while it plays.
    nodes.forEach(n => {
      move(n.s.voiceAt + 0.2, n.arrive, 'glide', atT + 0.05);
      if (n.clip) {
        move(n.clip.at, n.push, 'push');
        move(n.clip.at + 0.7, n.clipPush, 'reframe');
        move(n.s.end, n.clipEnd, 'push');
      } else move(n.s.end, n.push, 'push');
    });
    if (also) {
      // Along the top of the hang, past the paintings, while the small labels come in.
      const z = wide.z * 1.9, cy = WH * 0.3, half = SCREEN.w / 2 / z;
      move(also.voiceAt + 0.25, { z, cx: WW - half, cy }, 'glide', atT + 0.05);
      move(also.end, { z: z * 1.03, cx: WW * 0.5, cy: WH * 0.34 }, 'pan');
    }
    if (close) {
      move(close.voiceAt + 1.6, wide, 'pullback', close.start);
      move(TL.duration, { z: wide.z * 1.03, cx: WW / 2 + WW * 0.01, cy: WH / 2 }, 'drift');
    }
    camAt = t => {
      let seg = segs[0];
      if (t <= seg.t0) return { ...seg.a, kind: seg.kind };
      for (const s of segs) { if (t >= s.t0) seg = s; }
      const u = clamp((t - seg.t0) / (seg.t1 - seg.t0));
      const k = seg.kind === 'glide' || seg.kind === 'pullback' || seg.kind === 'reframe' ? ease(u) : easeSine(u);
      let z = Math.exp(lerp(Math.log(seg.a.z), Math.log(seg.b.z), k));
      if (seg.kind === 'glide') {
        const dist = Math.hypot(seg.b.cx - seg.a.cx, seg.b.cy - seg.a.cy);
        z *= 1 - Math.min(0.3, dist / (WW * 1.6)) * Math.sin(Math.PI * k);
      }
      // Never show past the edge of the render.
      const keep = (c, half, size) => (half * 2 >= size ? size / 2 : clamp(c, half, size - half));
      return { z, cx: keep(lerp(seg.a.cx, seg.b.cx, k), SCREEN.w / 2 / z, WW), cy: keep(lerp(seg.a.cy, seg.b.cy, k), SCREEN.h / 2 / z, WH), kind: seg.kind };
    };
  }

  // The picture lights come on one by one in the opening, with a small flicker.
  const lightAt = (i, t) => {
    const on = 0.45 + i * 0.32;
    const k = clamp((t - on) / 0.18);
    const flick = t > on && t < on + 0.14 ? 0.5 + 0.5 * Math.abs(Math.sin((t - on) * 80)) : 1;
    return k * flick;
  };

  return {
    render(t) {
      if (!camAt) plan();
      const c = camAt(t);
      world.style.transform = `translate(${SCREEN.w / 2 - c.cx * c.z}px, ${SCREEN.h / 2 - c.cy * c.z}px) scale(${c.z})`;
      const waits = [];
      nodes.forEach((n, i) => {
        const L = lightAt(i, t);
        lights[i].style.opacity = L;
        n.shade.style.background = grad(n.Loff.map((row, r) => row.map((v, k) => lerp(v, n.Lon[r][k], L))));
        if (n.clip) {
          // The painting comes to life: the screenshot gives way to the recording.
          const k = ramp(t, n.clip.at, 0.35, easeSine);
          n.clipEl.style.opacity = k;
          n.clipEl.style.transform = `scale(${0.96 + 0.04 * k})`;
          if (n.shot) n.shot.style.opacity = 1 - k;
          const f = clamp(Math.floor((t - n.clip.at) * n.clip.fps), 0, n.clip.frames - 1) + 1;
          if (f !== n.clipFrame) {
            n.clipFrame = f;
            n.clipImg.src = `${n.clip.dir}/f${String(f).padStart(4, '0')}.jpg`;
            waits.push(n.clipImg.decode().catch(() => {}));
          }
        }
      });
      const swap = close ? close.start + 0.2 : Infinity;
      titleA.style.opacity = 1 - ramp(t, swap, 0.45, easeSine);
      titleB.style.opacity = ramp(t, swap + 0.5, 0.7, easeSine);
      const s = changes.find(x => t >= x.voiceAt - 0.5 && t < x.voiceEnd + 0.9);
      if (s) {
        const k = Math.min(ramp(t, s.voiceAt - 0.35, 0.45), 1 - ramp(t, s.voiceEnd + 0.45, 0.4, easeSine));
        if (label.dataset.id !== s.id) {
          label.dataset.id = s.id;
          label.querySelector('.title').textContent = s.label.replace(/\.$/, '');
          label.querySelector('.meta').textContent = `${{ new: 'New', improved: 'Improved', fixed: 'Fixed' }[s.group] || 'New'}, ${TL.dateLong}`;
          label.querySelector('.medium').textContent = s.medium;
        }
        label.style.opacity = k;
        label.style.transform = `translateY(${(1 - k) * 14}px)`;
        // A red dot, as on a work that has sold: the change has shipped.
        const d = ramp(t, s.voiceEnd - 0.25, 0.28);
        const dot = label.querySelector('.dot');
        dot.style.opacity = d;
        dot.style.transform = `scale(${d < 1 ? 0.4 + 0.9 * d - 0.3 * d * d : 1})`;
      } else label.style.opacity = 0;
      if (also) {
        const out = 1 - ramp(t, also.end - 0.1, 0.35, easeSine);
        alsoBox.style.opacity = Math.min(ramp(t, also.voiceAt - 0.2, 0.3), out);
        alsoCards.forEach((c, k) => {
          const v = ramp(t, also.items[k].at, 0.3, easeSine);
          c.style.opacity = v;
          c.style.transform = `translateX(${(1 - v) * -24}px)`;
          c.querySelector('.dot').style.opacity = ramp(t, also.items[k].at + 0.5, 0.2);
        });
      }
      curtain.style.opacity = ramp(t, TL.duration - 1.0, 1.0, easeSine);
      return waits.length ? Promise.all(waits) : undefined;
    },
    probe(t) {
      if (!camAt) plan();
      const c = camAt(t);
      const s = changes.find(x => t >= x.start && t < x.end);
      return { scene: s?.id || null, camera: c.kind, zoom: +c.z.toFixed(3) };
    },
  };
}
