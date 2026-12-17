// The composer draws any moment of the video from cache/<run>/timeline.json as a pure
// function of time, so the renderer can capture frames in any order and in parallel.
//   window.__render(t)       draws time t
//   window.__inspect(times)  which images loaded, and where the camera is at each time
const qs = new URLSearchParams(location.search);
const RUN = qs.get('run');

try {
  if (!RUN) throw new Error('no ?run=');
  const TL = await (await fetch(`/video/cache/${RUN}/timeline.json`)).json();
  await Promise.all(['400', '700', '900'].map(w => document.fonts.load(`${w} 20px Lato`)));
  const stage = document.getElementById('stage');
  const style = await import(`./styles/${TL.style}.js`);
  const view = await style.mount({ stage, TL });
  await Promise.all([...document.images].map(i => (i.complete ? Promise.resolve() : new Promise(r => { i.onload = i.onerror = r; })).then(() => i.decode().catch(() => {}))));
  window.__render = t => view.render(t);
  window.__inspect = times => ({
    images: [...document.images].map(i => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 })),
    sync: times.map(t => ({ t, ...(view.probe ? view.probe(t) : {}) })),
  });
  view.render(Number(qs.get('t') || 0));
  window.__ready = true;
} catch (e) {
  console.error(e);
  window.__failed = e.message || String(e);
}
