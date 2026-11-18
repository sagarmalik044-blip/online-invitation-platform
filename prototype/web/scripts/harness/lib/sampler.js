// In-page sampler, injected at document start into every page the harness opens (the reference
// site and ours alike). It only reads what a visitor's browser shows: element boxes, computed
// styles, scroll position, input events and frame times. It never reads page scripts or assets.
(() => {
  if (window.__H) return;
  const now = () => performance.now();
  const H = (window.__H = { rec: null, last: null, events: [], px: -1, py: -1 });

  const log = (type, a, b, c) => {
    if (H.events.length < 200000) H.events.push([now(), type, a, b, c]);
  };
  const o = { capture: true, passive: true };
  addEventListener('pointermove', (e) => { H.px = e.clientX; H.py = e.clientY; log('pm', e.clientX, e.clientY, e.pointerType); }, o);
  addEventListener('pointerdown', (e) => log('pd', e.clientX, e.clientY, e.pointerType), o);
  addEventListener('pointerup', (e) => log('pu', e.clientX, e.clientY, e.pointerType), o);
  addEventListener('wheel', (e) => log('wh', e.deltaX, e.deltaY, e.deltaMode), o);
  addEventListener('keydown', (e) => log('kd', e.key, 0, 0), o);
  addEventListener('click', (e) => log('ck', e.clientX, e.clientY, 0), o);
  addEventListener('touchstart', (e) => { const t = e.touches[0]; log('ts', t && t.clientX, t && t.clientY, e.touches.length); }, o);
  addEventListener('touchmove', (e) => { const t = e.touches[0]; log('tm', t && t.clientX, t && t.clientY, e.touches.length); }, o);
  addEventListener('touchend', (e) => log('te', 0, 0, e.touches.length), o);
  addEventListener('scroll', (e) => {
    const t = e.target;
    log('sc', scrollY, t && t.nodeType === 1 ? t.scrollTop : -1, 0);
  }, o);

  const r2 = (v) => Math.round(v * 100) / 100;
  function decompose(tf) {
    // returns [tx, ty, tz, sx, sy, rz, rx, ry]
    if (!tf || tf === 'none') return [0, 0, 0, 1, 1, 0, 0, 0];
    const m = /matrix(3d)?\(([^)]+)\)/.exec(tf);
    if (!m) return [0, 0, 0, 1, 1, 0, 0, 0];
    const v = m[2].split(',').map(Number);
    const deg = 180 / Math.PI;
    if (m[1]) {
      return [v[12], v[13], v[14], Math.hypot(v[0], v[1], v[2]), Math.hypot(v[4], v[5], v[6]),
        Math.atan2(v[1], v[0]) * deg, Math.atan2(v[6], v[5]) * deg, Math.atan2(-v[2], v[0]) * deg].map(r2);
    }
    return [v[4], v[5], 0, Math.hypot(v[0], v[1]), Math.hypot(v[2], v[3]), Math.atan2(v[1], v[0]) * deg, 0, 0].map(r2);
  }
  function effOpacity(el) {
    let op = 1;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden') return 0;
      op *= parseFloat(cs.opacity);
    }
    return r2(op);
  }
  function read(el, what) {
    if (!el || !el.isConnected) return null;
    const out = [];
    let cs = null;
    const gcs = () => cs || (cs = getComputedStyle(el));
    for (const w of what) {
      if (w === 'r') { const b = el.getBoundingClientRect(); out.push([r2(b.top), r2(b.left), r2(b.width), r2(b.height)]); }
      else if (w === 'o') out.push(r2(parseFloat(gcs().opacity)));
      else if (w === 'eo') out.push(effOpacity(el));
      else if (w === 'm') out.push(decompose(gcs().transform));
      else if (w === 'c') out.push(gcs().color);
      else if (w === 'bg') out.push(gcs().backgroundColor);
      else if (w === 'n') out.push((el.textContent || '').replace(/\D+/g, ''));
      else if (w === 'clip') out.push(gcs().clipPath);
      else if (w === 'k') out.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + '.' + String(el.getAttribute('class') || '').trim().split(/\s+/).slice(0, 3).join('.'));
      else if (w === 'u') out.push(location.pathname);
      else if (w.startsWith('s:')) out.push(gcs().getPropertyValue(w.slice(2)));
      else out.push(null);
    }
    return out;
  }

  // Picks stable text-bearing elements in the main area: the median of their movement is the
  // visual scroll displacement, whether the page scrolls natively or translates a container.
  function pickAnchors(n) {
    const vh = innerHeight;
    const c = [];
    for (const el of document.querySelectorAll('p, h1, h2, h3, h4, li, a, span, img, video, canvas, div')) {
      if (c.length > 400) break;
      const b = el.getBoundingClientRect();
      if (b.width < 40 || b.height < 8 || b.top < 120 || b.bottom > vh * 3) continue;
      if (el.children.length > 6) continue;
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed' || cs.position === 'sticky') continue;
      if (cs.transform !== 'none') continue;
      c.push(el);
    }
    if (c.length <= n) return c;
    const step = c.length / n;
    return Array.from({ length: n }, (_, i) => c[Math.floor(i * step)]);
  }

  H.start = (spec) => {
    const probes = (spec.probes || []).map((p) => ({ ...p }));
    const resolve = (p) => {
      if (p.auto === 'anchors') return p.els || (p.els = pickAnchors(p.n || 7));
      const list = document.querySelectorAll(p.sel);
      p.els = p.all ? Array.from(list).slice(0, p.max || 300) : [list[p.idx || 0]].filter(Boolean);
      return p.els;
    };
    probes.forEach(resolve);
    const t0 = now();
    const rec = { spec, t0, t: [], win: [], data: {}, counts: {} };
    probes.forEach((p) => { rec.data[p.id] = []; rec.counts[p.id] = p.els.length; });
    H.rec = rec;
    const se = () => document.scrollingElement || document.documentElement;
    // untilGone: stop `afterMs` after this element is gone (removed, zero height, hidden or transparent)
    const gone = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return document.readyState !== 'loading';
      const b = el.getBoundingClientRect();
      if (b.height === 0 || b.width === 0) return true;
      const cs = getComputedStyle(el);
      return cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.01;
    };
    let goneAt = 0;
    const step = (ts) => {
      if (H.rec !== rec) return;
      rec.t.push(r2(ts));
      rec.win.push([scrollX, r2(scrollY), innerWidth, innerHeight, se().scrollHeight, H.px, H.py]);
      for (const p of probes) {
        if (p.live) resolve(p);
        rec.data[p.id].push(p.els.map((el) => read(el, p.what)));
      }
      if (spec.untilGone && !goneAt) {
        const g = gone(spec.untilGone);
        if (!g && !rec.seenAt) rec.seenAt = r2(ts);
        if (g && rec.seenAt) { goneAt = ts; rec.goneAt = r2(ts); }
      }
      const done = ts - t0 >= spec.durationMs || (goneAt && ts - goneAt >= (spec.afterMs || 0));
      if (!done) requestAnimationFrame(step);
      else { rec.t1 = now(); H.last = rec; H.rec = null; }
    };
    requestAnimationFrame(step);
    return true;
  };
  H.take = () => {
    const rec = H.last;
    H.last = null;
    if (!rec) return null;
    rec.events = H.events.filter((e) => e[0] >= rec.t0 - 50);
    return rec;
  };
  H.read = read;
  H.decompose = decompose;
  H.pickAnchors = pickAnchors;
})();
