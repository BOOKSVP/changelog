// Auction lots: the week as a sale catalogue. Each change is a lot on its own page, with
// catalogue type; the pages turn at an auctioneer's pace, the camera pushes into each
// screenshot while the voice reads the lot, and a gavel falls at the end.
import { clamp, lerp, ease, easeSine, easeOut, ramp, esc, h, artHTML, shotRect } from '../kit.js';

const IMG = { x: 110, y: 150, w: 1080, h: 790 };
const GROUP = { new: 'New', improved: 'Improved', fixed: 'Fixed' };
const WORDS = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];

export async function mount({ stage, TL }) {
  const link = document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('./auction.css', import.meta.url) }));
  await new Promise(r => { link.onload = r; link.onerror = r; });
  stage.classList.add('auction');
  const lots = TL.scenes.filter(s => s.kind === 'change');
  const intro = TL.scenes.find(s => s.kind === 'intro');
  const close = TL.scenes.find(s => s.kind === 'close');
  const gavelT = TL.sfx.find(f => f.kind === 'gavel')?.t ?? TL.duration - 2;
  const N = lots.length;

  const book = h('<div class="book"></div>');
  stage.append(book);
  stage.append(h(`<header class="runhead"><b>ARTSVP</b><span>Changelog sale</span><span>${esc(TL.dateLong)}</span></header>`));
  const board = h(`<footer class="board"><span class="lotno">Lot 1 of ${N}</span><span class="ticks">${lots.map(() => '<i></i>').join('')}</span><span class="site">changelog.artsvp.com</span></footer>`);
  stage.append(board);

  // Page 0: the cover. Pages 1…N: the lots. Page N+1: the close.
  const cover = h(`<section class="page cover"><div class="inner">
      <div class="eyebrow">Changelog sale</div>
      <h1>This week<br>at <span>ARTSVP</span></h1>
      <div class="rule"></div>
      <p class="date">${esc(TL.dateLong)}</p>
      <p class="lots">Lots 1–${N}</p></div></section>`);
  book.append(cover);
  const pages = [cover];
  const lotNodes = lots.map((s, i) => {
    const ratio = IMG.w / IMG.h;
    const page = h(`<section class="page lot">
        <div class="plateimg" style="left:${IMG.x}px;top:${IMG.y}px;width:${IMG.w}px;height:${IMG.h}px">
          <div class="zoom">${artHTML({ src: s.image, frame: s.frame, plate: s.plate, w: IMG.w, h: IMG.h })}</div></div>
        <div class="text">
          <div class="lotlabel">Lot</div>
          <div class="num">${i + 1}</div>
          <div class="rule"></div>
          <h2>${esc(s.label.replace(/\.$/, ''))}</h2>
          <p class="meta">${esc(GROUP[s.group] || 'New')} · ${esc(TL.dateLong)}</p>
          <p class="medium">${esc(s.medium)}</p>
          <p class="prov"><span>Provenance</span>The ARTSVP admin, Northbank Art Fair demo</p>
        </div></section>`);
    book.append(page);
    pages.push(page);
    return { s, page, zoom: page.querySelector('.zoom'), art: page.querySelector('.art'), text: page.querySelector('.text'), ratio };
  });
  const closeSay = close && /^also/i.test(close.say) ? close.say : '';
  const end = h(`<section class="page end"><div class="inner">
      ${closeSay ? `<p class="also">${esc(closeSay)}</p>` : ''}
      <div class="sold">Sold</div>
      <div class="gavel"><svg viewBox="0 0 300 200"><g class="g-arm"><rect x="40" y="88" width="190" height="16" rx="8" fill="#5b3a21"/><rect x="200" y="58" width="58" height="76" rx="12" fill="#6e4628"/><rect x="200" y="74" width="58" height="8" fill="#3f2615"/><rect x="200" y="110" width="58" height="8" fill="#3f2615"/></g><ellipse cx="229" cy="158" rx="64" ry="9" fill="#4a2f1b"/><rect x="170" y="134" width="118" height="22" rx="6" fill="#6e4628"/></svg></div>
      <p class="url">changelog.artsvp.com</p></div></section>`);
  book.append(end);
  pages.push(end);
  const curtain = stage.appendChild(h('<i class="curtain"></i>'));

  // Page turns: page k is centred from its line's first word; the turn fills the gap.
  const turns = [];   // { t0, t1, from, to }
  lots.forEach((s, i) => turns.push({ t0: s.start - 0.05, t1: s.voiceAt - 0.02, to: i + 1 }));
  if (close) turns.push({ t0: close.start - 0.05, t1: close.voiceAt + 0.1, to: N + 1 });
  const pageAt = t => {
    let p = 0;
    for (const tr of turns) {
      if (t >= tr.t1) p = tr.to;
      else if (t > tr.t0) return lerp(tr.to - 1, tr.to, ease(clamp((t - tr.t0) / (tr.t1 - tr.t0))));
    }
    return p;
  };
  let pushes = null;
  const plan = () => {
    // The point of each art to push into: the screenshot's centre, a little high.
    pushes = lotNodes.map(n => {
      const r = shotRect(n.art, n.zoom);
      return { ox: r.x + r.w / 2, oy: r.y + r.h * 0.42, z: clamp(Math.min(IMG.w / r.w, IMG.h / r.h) * 0.98, 1.12, 1.5) };
    });
  };

  return {
    render(t) {
      if (!pushes) plan();
      const p = pageAt(t);
      pages.forEach((pg, k) => {
        const off = k - p;
        pg.style.transform = `translateX(${off * 1920}px)`;
        pg.style.visibility = Math.abs(off) < 1.02 ? 'visible' : 'hidden';
      });
      lotNodes.forEach((n, i) => {
        const s = n.s, P = pushes[i];
        const k = easeSine(clamp((t - (s.voiceAt - 0.1)) / (s.voiceEnd + 0.3 - (s.voiceAt - 0.1))));
        const z = lerp(1, P.z, k);
        n.zoom.style.transformOrigin = `${P.ox}px ${P.oy}px`;
        n.zoom.style.transform = `scale(${z})`;
        // The text trails the page a little, for depth.
        const off = (i + 1) - p;
        n.text.style.transform = `translateX(${off * 260}px)`;
      });
      cover.querySelector('.inner').style.transform = `translateX(${-p * 260}px) scale(${1 + 0.03 * easeSine(clamp(t / (intro ? intro.end : 3)))})`;
      // The lot board.
      const cur = clamp(Math.round(p), 1, N);
      board.querySelector('.lotno').textContent = p < 0.5 ? `${N} lots` : p > N + 0.5 ? 'Sale closed' : `Lot ${cur} of ${N}`;
      board.querySelectorAll('.ticks i').forEach((tk, i) => tk.classList.toggle('on', p >= i + 0.5));
      // The gavel falls, the page jumps, Sold lands.
      const g = end.querySelector('.g-arm');
      const swing = t < gavelT - 0.35 ? -38 : t < gavelT ? lerp(-38, 0, Math.pow(clamp((t - (gavelT - 0.35)) / 0.35), 2.2)) : -12 * Math.exp(-(t - gavelT) * 9) * Math.abs(Math.sin((t - gavelT) * 14));
      g.style.transform = `rotate(${swing}deg)`;
      const hit = t >= gavelT ? Math.exp(-(t - gavelT) * 22) : 0;
      end.querySelector('.inner').style.transform = `translateY(${hit * 9}px)`;
      const sold = end.querySelector('.sold');
      const sk = t >= gavelT ? easeOut(clamp((t - gavelT) / 0.22)) : 0;
      sold.style.opacity = sk;
      sold.style.transform = `rotate(-6deg) scale(${lerp(1.6, 1, sk)})`;
      end.querySelector('.url').style.opacity = ramp(t, gavelT + 0.5, 0.6);
      curtain.style.opacity = ramp(t, TL.duration - 1.3, 1.3, easeSine);
    },
    probe(t) {
      const p = pageAt(t);
      const s = lots.find(x => t >= x.start && t < x.end);
      return { scene: s?.id || null, camera: Math.abs(p - Math.round(p)) < 1e-3 && s ? 'push' : 'turn', page: +p.toFixed(2) };
    },
  };
}
