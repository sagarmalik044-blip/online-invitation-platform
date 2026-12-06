import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Art, artUrl, frameVars } from '../Art';
import { fill, fmtDate, fmtShort, fmtTime, reducedMotion, type Invitation } from '../model';

/** the couple's names as the invitation writes them: "Kabir & Sara" */
export const coupleLine = (inv: Invitation) => `${inv.groom.name} & ${inv.bride.name}`;

/** Petals that fall once over the page after the doors open (the art kit's petal, or a drawn one). */
export function Petals({ inv, run }: { inv: Invitation; run: boolean }) {
  const M = inv.pack.motion;
  const [done, setDone] = useState(false);
  const items = useMemo(() => {
    let s = 11;
    const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    return Array.from({ length: M.petals }, () => ({
      left: r() * 100,
      delay: r() * 2.4,
      dur: M.petalFallSec[0]! + r() * (M.petalFallSec[1]! - M.petalFallSec[0]!),
      size: 16 + r() * 16,
      drift: (r() - 0.5) * 120,
      spin: (r() - 0.5) * 720,
    }));
  }, [M]);
  useEffect(() => {
    if (!run) return;
    const t = window.setTimeout(() => setDone(true), (M.petalFallSec[1]! + 3) * 1000);
    return () => window.clearTimeout(t);
  }, [run, M]);
  if (!run || done || reducedMotion()) return null;
  const src = artUrl(inv.pack, 'petal');
  return (
    <div className="ic-petals" aria-hidden="true">
      {items.map((p, i) => (
        <span
          key={i}
          className="ic-petal"
          style={{ left: `${p.left}%`, width: p.size, height: p.size, animationDuration: `${p.dur}s`, animationDelay: `${p.delay}s`, '--drift': `${p.drift}px`, '--spin': `${p.spin}deg` } as CSSProperties}
        >
          {src ? <img src={src} alt="" /> : <i />}
        </span>
      ))}
    </div>
  );
}

export function Hero({ inv, opened }: { inv: Invitation; opened: boolean }) {
  const { pack, words } = inv;
  // the hero is built at the tap: its words rise in on the next frames, not at once
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!opened) return;
    let b = 0;
    const a = requestAnimationFrame(() => (b = requestAnimationFrame(() => setShown(true))));
    return () => {
      cancelAnimationFrame(a);
      cancelAnimationFrame(b);
    };
  }, [opened]);
  return (
    <section className={`ic-hero${shown ? ' is-in' : ''}`} aria-labelledby="ic-names">
      <Art pack={pack} k="heroPalace" className="ic-hero-art" eager />
      <Art pack={pack} k="toran" className="ic-toran" eager />
      <div className="ic-hero-words">
        <p className="ic-caps ic-hero-k">{words.wedding}</p>
        <h1 id="ic-names" className="ic-script ic-hero-names">
          <span>{inv.groom.name}</span>
          <span className="ic-amp">&amp;</span>
          <span>{inv.bride.name}</span>
        </h1>
        <p className="ic-hero-date">{fmtShort(inv.main.start)}</p>
        <p className="ic-caps ic-hero-save">{words.saveTheDate}</p>
      </div>
    </section>
  );
}

export function Letter({ inv }: { inv: Invitation }) {
  const { pack, words } = inv;
  const card = artUrl(pack, 'parchment');
  // the card (art 07) as a nine-part frame: its arch and corners keep their shape however long the letter is
  const f = pack.parchmentFrame;
  const frame = card
    ? ({
        '--card': `url("${card}")`,
        '--slice': f.slice.map((v) => `${v}%`).join(' '),
        '--bt': String((f.slice[0]! / 100) * f.ratio),
        '--br': String(f.slice[1]! / 100),
        '--bb': String((f.slice[2]! / 100) * f.ratio),
        '--bl': String(f.slice[3]! / 100),
        '--pt': String(f.pad[0]! / 100),
        '--pr': String(f.pad[1]! / 100),
        '--pb': String(f.pad[2]! / 100),
        '--pl': String(f.pad[3]! / 100),
      } as CSSProperties)
    : undefined;
  return (
    <section className="ic-sec ic-letter-sec">
      <div className={`ic-letter${card ? ' has-card' : ''}`} style={frame} data-rv="">
        {!card && <Art pack={pack} k="parchment" className="ic-letter-bg" label={false} />}
        <div className="ic-letter-in">
          <p className="ic-script ic-dear">{fill(words.dear, { name: inv.guest.name })}</p>
          <p className="ic-letter-p">{fill(words.invites, { families: inv.families })}</p>
          <p className="ic-script ic-letter-names">{coupleLine(inv)}</p>
          <p className="ic-letter-parents">
            {inv.groom.fullName}, {fill(words.sonOf, { parents: inv.groom.parents })}
            <br />
            {inv.bride.fullName}, {fill(words.daughterOf, { parents: inv.bride.parents })}
          </p>
          <Art pack={pack} k="divider" className="ic-divider" label={false} />
          <p className="ic-letter-yours">
            <span className="ic-caps">{words.yourFunctions}</span>
            <br />
            {inv.events.map((e) => e.name).join(' · ')}
          </p>
        </div>
      </div>
    </section>
  );
}

function remaining(to: number) {
  const ms = Math.max(0, to - Date.now());
  const s = Math.floor(ms / 1000);
  return { ms, parts: [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60] };
}

export function Countdown({ inv }: { inv: Invitation }) {
  const { pack, words } = inv;
  const to = useMemo(() => new Date(inv.main.start).getTime(), [inv.main.start]);
  const [r, setR] = useState(() => remaining(to));
  useEffect(() => {
    const id = window.setInterval(() => setR(remaining(to)), 1000);
    return () => window.clearInterval(id);
  }, [to]);
  // no date yet (the studio's preview while the host fills it in): no countdown
  if (Number.isNaN(to)) return null;
  return (
    <section className="ic-sec ic-count" aria-labelledby="ic-count-t">
      <h2 id="ic-count-t" className="ic-script ic-h2" data-rv="">
        {words.countdown}
      </h2>
      {r.ms === 0 ? (
        <p className="ic-count-today">{words.today}</p>
      ) : (
        <ol className="ic-count-row" data-rv="" aria-label={words.countdown} style={frameVars(pack.frames.jharokha)}>
          {r.parts.map((v, i) => (
            <li key={i} className="ic-window">
              <Art pack={pack} k="jharokha" className="ic-window-art" label={i === 0} />
              <span className="ic-window-in">
                <span className="ic-window-v">{String(v).padStart(2, '0')}</span>
                <span className="ic-caps ic-window-u">{words.units[i]}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** The date under a scratch-off gold foil; a button reveals it for keyboard and screen-reader users. */
export function Scratch({ inv }: { inv: Invitation }) {
  const { pack, words, lang } = inv;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [clear, setClear] = useState(false);
  useEffect(() => {
    const c = canvas.current;
    if (!c || clear) return;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth;
    const h = c.clientHeight;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    ctx.scale(dpr, dpr);
    const paint = (img?: HTMLImageElement) => {
      ctx.globalCompositeOperation = 'source-over';
      if (img) {
        // the foil fills the card without stretching (the middle of the picture, like object-fit: cover)
        const r = Math.max(w / img.naturalWidth, h / img.naturalHeight);
        const sw = w / r;
        const sh = h / r;
        ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, 0, 0, w, h);
      } else {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#b8893a');
        g.addColorStop(0.45, '#e9cf8a');
        g.addColorStop(0.55, '#d8b464');
        g.addColorStop(1, '#a87a2e');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.fillStyle = 'rgba(58,10,22,0.82)';
      ctx.font = `600 15px ${pack.fonts.caps}`;
      ctx.textAlign = 'center';
      ctx.fillText(words.scratchHint, w / 2, h / 2 + 5);
    };
    const src = artUrl(pack, 'goldFoil');
    if (src) {
      const img = new Image();
      img.onload = () => paint(img);
      img.src = src;
    } else paint();
    let down = false;
    let n = 0;
    const at = (e: PointerEvent) => {
      const b = c.getBoundingClientRect();
      return [e.clientX - b.left, e.clientY - b.top] as const;
    };
    const scratch = (e: PointerEvent) => {
      const [x, y] = at(e);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.fill();
      if (++n % 8 === 0) {
        const data = ctx.getImageData(0, 0, c.width, c.height).data;
        let gone = 0;
        let all = 0;
        for (let i = 3; i < data.length; i += 4 * 64) {
          all++;
          if (data[i]! < 40) gone++;
        }
        if (gone / all > pack.motion.scratchClearShare) setClear(true);
      }
    };
    const onDown = (e: PointerEvent) => {
      down = true;
      c.setPointerCapture(e.pointerId);
      scratch(e);
    };
    const onMove = (e: PointerEvent) => down && scratch(e);
    const onUp = () => (down = false);
    c.addEventListener('pointerdown', onDown);
    c.addEventListener('pointermove', onMove);
    c.addEventListener('pointerup', onUp);
    c.addEventListener('pointercancel', onUp);
    return () => {
      c.removeEventListener('pointerdown', onDown);
      c.removeEventListener('pointermove', onMove);
      c.removeEventListener('pointerup', onUp);
      c.removeEventListener('pointercancel', onUp);
    };
  }, [clear, pack, words.scratchHint]);
  return (
    <section className="ic-sec ic-scratch-sec" aria-labelledby="ic-scratch-t">
      <h2 id="ic-scratch-t" className="ic-script ic-h2" data-rv="">
        {words.scratchTitle}
      </h2>
      <div className={`ic-scratch${clear ? ' is-clear' : ''}`} data-rv="">
        <div className="ic-scratch-under">
          <p className="ic-scratch-date">{fmtDate(inv.main.start, lang)}</p>
          <p className="ic-scratch-time">{fill(words.fromTime, { time: fmtTime(inv.main.start, lang) })}</p>
        </div>
        {!clear && <canvas ref={canvas} className="ic-scratch-foil" aria-hidden="true" />}
      </div>
      {!clear && (
        <button type="button" className="ic-btn ic-btn--ghost" onClick={() => setClear(true)}>
          {words.reveal}
        </button>
      )}
    </section>
  );
}
