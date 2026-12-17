// Paints the week's colour onto the rendered wall. The render has a light grey wall;
// the mask is white where the wall shows. For each wall pixel, in linear light:
//   out = colour × (pixel ÷ the wall's typical value), channel by channel,
// so shadows, the picture lights' warm glow and the paint texture all stay.
const toLin = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; toLin[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const toSrgb = v => { v = Math.max(0, Math.min(1, v)); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); };
const SRGB = new Uint8ClampedArray(4096);
for (let i = 0; i < 4096; i++) SRGB[i] = toSrgb(i / 4095);

export function paintWall(img, mask, hex) {
  const w = img.naturalWidth, h = img.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(mask, 0, 0, w, h);
  const m = ctx.getImageData(0, 0, w, h).data;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h);
  const p = data.data;
  // The wall's typical value: the median of each channel over the wall.
  const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  let n = 0;
  for (let i = 0; i < p.length; i += 4 * 7) if (m[i] > 250) { hist[0][p[i]]++; hist[1][p[i + 1]]++; hist[2][p[i + 2]]++; n++; }
  const ref = hist.map(hh => { let s = 0; for (let v = 0; v < 256; v++) if ((s += hh[v]) >= n / 2) return Math.max(toLin[v], 1e-4); return 0.2; });
  const col = [1, 3, 5].map(k => toLin[parseInt(hex.slice(k, k + 2), 16)]);
  const k = col.map((c, i) => c / ref[i]);
  for (let i = 0; i < p.length; i += 4) {
    const a = m[i];
    if (!a) continue;
    for (let c = 0; c < 3; c++) {
      const painted = SRGB[Math.min(4095, (toLin[p[i + c]] * k[c] * 4095) | 0)];
      p[i + c] = a === 255 ? painted : (p[i + c] * (255 - a) + painted * a) / 255;
    }
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}
