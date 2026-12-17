// Helpers shared by the composer and its styles.
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ease = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
export const easeSine = k => -(Math.cos(Math.PI * k) - 1) / 2;
export const easeOut = k => 1 - Math.pow(1 - k, 3);
export const ramp = (t, a, d = 0.5, f = easeOut) => f(clamp((t - a) / d));
export const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

// Seeded random numbers, so a week always gets the same wall.
export function rng(seed) {
  let a = 0;
  for (const c of String(seed)) a = (Math.imul(a, 31) + c.charCodeAt(0)) | 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A screenshot on a plate, as on the site. `w` and `h` in stage or world pixels.
export function artHTML({ src, frame, plate, w, h: ht, bare = false, bgPos = '50% 50%' }) {
  const bg = `<img class="bg" src="/assets/plates/${plate}.jpg" alt="" style="object-position:${bgPos}">`;
  const shot = bare ? '' : `<div class="f-${frame}"><img class="shot" src="/${src}" alt=""></div>`;
  return `<div class="art${bare ? ' bare' : ''}" style="width:${w}px;height:${ht}px;font-size:${(w / 100).toFixed(3)}px">${bg}${shot}</div>`;
}

// The part of a framed screenshot that shows, in the coordinates of `root` (no transforms).
export function shotRect(artEl, root) {
  const o = root.getBoundingClientRect();
  const a = artEl.getBoundingClientRect();
  const holder = artEl.querySelector('.f-window, .f-phone') || artEl.querySelector('.shot');
  if (!holder) return { x: a.left - o.left, y: a.top - o.top, w: a.width, h: a.height };
  const r = holder.getBoundingClientRect();
  const x0 = Math.max(a.left, r.left), y0 = Math.max(a.top, r.top), x1 = Math.min(a.right, r.right), y1 = Math.min(a.bottom, r.bottom);
  return { x: x0 - o.left, y: y0 - o.top, w: x1 - x0, h: y1 - y0 };
}

