import { useEffect, useRef, type CSSProperties } from 'react';
import { addTick } from '../engine/ticker';
import { heroFrameClip, journey, OCCASIONS, wipeAnchor } from '../engine/journey';
import { Wipe } from '../engine/wipe';
import { subscribeTheme } from '../theme/theme';
import { clamp01, ease, range, smoothstep } from '../engine/spring';
import { useLang } from '../app/i18n';
import { MotifSvg, type Motif } from '../art/Motifs';
import occasionData from '../data/occasions.json';
import { motion } from '../engine/motion';
import config from '../config/site.config.json';
import { ScreenAnim } from '../app/phoneScreen';
import { ArchArt, CssPhone, GuestBack, HANDS, HandsBack, HandsFront } from './StoryBoards';

const SB = config.story.beats;

const PEARLS = 30;
const TOKEN_MOTIF: Record<string, Motif> = { ringBox: 'ringBox', heart: 'heart', balloon: 'balloon', gift: 'gift', key: 'key', rose: 'rose', sparkle: 'sparkle' };
const motifOf = (o: string): Motif => TOKEN_MOTIF[(occasionData.tokens as Record<string, string>)[o] ?? 'sparkle'] ?? 'sparkle';

function heart(t: number) {
  return { x: 16 * Math.pow(Math.sin(t), 3), y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) };
}

/**
 * The 2d tier of the journey (and the layer shown at once if the WebGL context is lost): the same four heroes as
 * layered CSS/SVG compositions inside the same frame, scrubbed by the same journey model, with the same
 * cursor-origin colour wipes between worlds. Transform and opacity only.
 */
export function Journey2D({ visible }: { visible: boolean }) {
  const { c } = useLang();
  const root = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!visible) return;
    const el = root.current!;
    const wipe = new Wipe({ base: base.current!, top: top.current!, ring: ring.current! });
    const unTheme = subscribeTheme(() => wipe.reset());
    const scenes = Array.from(el.querySelectorAll<HTMLElement>('[data-j2]'));
    const word = el.querySelector<HTMLElement>('.j2-word');
    // hero two: the storyboard (phone and chat, the opening, the hands, the path to the door)
    const sb = (k: string) => el.querySelector<HTMLElement>(`[data-sb="${k}"]`);
    const set = sb('set');
    const hb = sb('hb');
    const hf = sb('hf');
    const s2 = sb('s2');
    const s1 = sb('s1');
    const path = el.querySelector<SVGPathElement>('[data-sb="path"]');
    const guest = sb('guest');
    const arch = sb('arch');
    const doorLight = el.querySelector<SVGPathElement>('[data-sb="arch"] .sb-doorlight');
    const screenEl = el.querySelector<HTMLElement>('[data-sb="set"] .ps');
    const screen = screenEl ? new ScreenAnim(screenEl) : null;
    document.fonts.ready.then(() => screen?.measure());
    const pathLen = path?.getTotalLength() ?? 1;
    if (path) path.style.strokeDasharray = String(pathLen);
    const storyAt = journey.heroes.indexOf('invite');
    const last: Record<string, string> = {};
    const put = (e: HTMLElement | SVGElement | null, k: string, prop: string, v: string) => {
      if (!e || last[k] === v) return;
      last[k] = v;
      (e.style as unknown as Record<string, string>)[prop] = v;
    };
    const ringA = el.querySelector<SVGGElement>('.r2-a');
    const ringBs = Array.from(el.querySelectorAll<SVGGElement>('.r2-b'));
    const pearls = Array.from(el.querySelectorAll<SVGCircleElement>('.r2-pearl'));
    const tokens = Array.from(el.querySelectorAll<HTMLElement>('.o2-token'));
    let amb = 0;
    const un = addTick((dt) => {
      if (!motion.paused) amb += dt;
      // hero one in its inset frame (L-36): the 2d scene shows through the frame, as the 3D canvas does; hero one's
      // scene sits at the frame's middle and rises with it (the 3D camera sinks for the same effect)
      if (journey.framed && scenes[0]) put(scenes[0], 'heroLift', 'translate', journey.heroShift > 0 ? `0 ${(-journey.heroShift).toFixed(1)}px` : '');
      const w = journey.opening ? 0 : journey.wipe;
      wipe.update(`w:${journey.opening ? 'opening' : journey.worldFrom}`, `w:${journey.opening ? 'opening' : journey.worldTo}`, w, journey.originX, journey.originY, window.innerWidth, window.innerHeight);
      // frame: hero one's inset frame (L-36), else the journey's end card (the same clips as the canvas); measured
      // against the layer's own box, which leaves out the scroll bar's gutter on this tier
      const hc = heroFrameClip(el.clientWidth || window.innerWidth, window.innerHeight);
      put(el, 'clip', 'clipPath', hc || (journey.inset > 0.2 ? `inset(${journey.inset.toFixed(1)}px round ${journey.radius.toFixed(1)}px)` : ''));
      const cam = journey.cam;
      scenes.forEach((s, i) => {
        const d = cam - i;
        const vis = Math.abs(d) < 1;
        s.style.visibility = vis ? 'visible' : 'hidden';
        if (!vis) return;
        const fIn = clamp01(1 + d);
        const fOut = clamp01(d);
        const op = Math.min(smoothstep(0.35, 0.9, fIn), 1 - smoothstep(0.1, 0.6, fOut));
        s.style.opacity = op.toFixed(3);
        s.style.transform = `translate3d(0, ${((1 - fIn) * 60 - fOut * 80).toFixed(1)}px, 0) scale(${(1 + fOut * 0.25).toFixed(3)})`;
      });
      // hero one: the word breathes in its light
      if (word) word.style.transform = `translate3d(${(-50).toFixed(0)}%, -50%, 0) scale(${(1 + Math.sin(amb * 0.8) * 0.006).toFixed(4)})`;
      // hero two: the invitation story as a scrubbed storyboard
      if (storyAt >= 0 && Math.abs(cam - storyAt) < 1) {
        const u2 = journey.u[storyAt] ?? 0;
        screen?.update(u2);
        const W = window.innerWidth;
        const H = window.innerHeight;
        const portrait = W / H < 0.9;
        const io = ease.inOutCubic;
        // beats 1-3: the phone alone, large, on the right (centred above the words on portrait screens)
        const phoneH = (HANDS.phoneW * 826) / 388;
        const k1 = portrait ? Math.min((0.5 * H) / phoneH, (0.74 * W) / HANDS.phoneW) : (0.74 * H) / phoneH;
        const c1x = portrait ? 0.5 * W : 0.72 * W;
        const c1y = portrait ? 0.36 * H : 0.5 * H;
        // beat 4: the hands rise to receive it and the view pulls back to show them
        const k2 = portrait ? Math.min((0.46 * H) / HANDS.h, (0.94 * W) / HANDS.w) : (0.66 * H) / HANDS.h;
        const c2x = portrait ? 0.5 * W : 0.69 * W;
        const c2y = portrait ? 0.34 * H : 0.54 * H;
        const pb = io(range(SB.hands + 0.02, SB.transport, u2));
        const k = k1 + (k2 - k1) * pb;
        const fx = HANDS.phoneX + HANDS.phoneW / 2 + (HANDS.w / 2 - HANDS.phoneX - HANDS.phoneW / 2) * pb;
        const fy = HANDS.phoneY + phoneH / 2 + (HANDS.h / 2 - HANDS.phoneY - phoneH / 2) * pb;
        const cx = c1x + (c2x - c1x) * pb;
        const cy = c1y + (c2y - c1y) * pb;
        put(set, 'set', 'transform', `translate3d(${(cx - fx * k).toFixed(1)}px, ${(cy - fy * k).toFixed(1)}px, 0) scale(${k.toFixed(4)})`);
        const rise = io(range(SB.hands, SB.hands + 0.08, u2));
        put(hb, 'hb', 'transform', `translate3d(0, ${((1 - rise) * 420).toFixed(1)}px, 0)`);
        put(hf, 'hf', 'transform', `translate3d(0, ${((1 - rise) * 420).toFixed(1)}px, 0)`);
        // beat 5: the arrival scene opens out of the phone's screen (a growing disc, crisp), then the path draws,
        // she glides along it to the door, and the door's light comes on
        const open = io(range(SB.transport, SB.transport + 0.06, u2));
        const sx = cx + (HANDS.phoneX + HANDS.phoneW / 2 - fx) * k;
        const sy = cy + (HANDS.phoneY + phoneH / 2 - fy) * k;
        const rad = open * Math.hypot(Math.max(sx, W - sx), Math.max(sy, H - sy)) * 1.04;
        // shown = inherit (never "visible"), so both layers still hide with their scene and the 2d layer
        put(s2, 's2v', 'visibility', open > 0.001 ? 'inherit' : 'hidden');
        put(s2, 's2c', 'clipPath', open >= 0.999 ? 'none' : `circle(${rad.toFixed(1)}px at ${sx.toFixed(1)}px ${sy.toFixed(1)}px)`);
        put(s1, 's1v', 'visibility', open >= 0.999 ? 'hidden' : 'inherit');
        // the arrival art: 600 x 800, fitted to the height, its door held on the right of the words
        const k3 = portrait ? Math.min(W / 600, (0.62 * H) / 800) * 1.0 : (0.98 * H) / 800;
        const ax = portrait ? 0.5 * W - 400 * k3 : 0.66 * W - 400 * k3;
        const ay = portrait ? 0.04 * H : H - 800 * k3;
        put(arch, 'arch', 'transform', `translate3d(${ax.toFixed(1)}px, ${ay.toFixed(1)}px, 0) scale(${k3.toFixed(4)})`);
        const draw = io(range(SB.transport + 0.01, SB.transport + 0.075, u2));
        if (path) put(path, 'dash', 'strokeDashoffset', ((1 - draw) * pathLen).toFixed(1));
        const g = ease.inOutSine(range(SB.transport + 0.05, 0.975, u2));
        if (path && guest) {
          const p = path.getPointAtLength(pathLen * (0.32 + 0.68 * g));
          const gs = 1.25 - 0.78 * g;
          put(guest, 'guest', 'transform', `translate3d(${(p.x - 45 * gs).toFixed(1)}px, ${(p.y - 189 * gs).toFixed(1)}px, 0) scale(${gs.toFixed(4)})`);
        }
        if (doorLight) put(doorLight, 'door', 'opacity', (0.35 + 0.65 * smoothstep(SB.transport + 0.06, SB.transport + 0.14, u2)).toFixed(3));
        // the next world opens out of the door
        if (u2 > 0.9 || journey.flight > 0) {
          wipeAnchor.hero = storyAt;
          wipeAnchor.x = ax + 430 * k3;
          wipeAnchor.y = ay + 560 * k3;
          wipeAnchor.t = performance.now();
        }
      }
      // hero three: rings glide together, pearls gather into a heart
      const u3 = journey.u[2] ?? 0;
      const join = ease.inOutCubic(range(0, 0.62, u3));
      const sep = 1 - join;
      if (ringA) ringA.setAttribute('transform', `translate(${(-sep * 160 + Math.cos(amb * 0.4) * sep * 20).toFixed(1)} ${(Math.sin(amb * 0.5) * sep * 24).toFixed(1)})`);
      const tb = `translate(${(sep * 160 - Math.cos(amb * 0.4) * sep * 20).toFixed(1)} ${(-Math.sin(amb * 0.5) * sep * 24).toFixed(1)})`;
      for (const rb of ringBs) rb.setAttribute('transform', tb);
      for (let i = 0; i < pearls.length; i++) {
        const k = i / (pearls.length - 1);
        const g = ease.inOutCubic(range(0.1 + k * 0.5, 0.42 + k * 0.5, u3));
        const a = k * Math.PI * 6 + amb * 0.12;
        const rad = 330 + k * 160;
        const sx = Math.cos(a) * rad;
        const sy = Math.sin(a) * rad * 0.6;
        const h = heart(k * Math.PI * 2);
        const hx = h.x * 11.5;
        const hy = h.y * 11.5 - 10;
        const p = pearls[i]!;
        p.setAttribute('cx', (sx + (hx - sx) * g).toFixed(1));
        p.setAttribute('cy', (sy + (hy - sy) * g).toFixed(1));
      }
      // hero four: the carousel of keepsakes
      const n = tokens.length;
      for (let i = 0; i < n; i++) {
        let d = i - journey.occ;
        d = ((d % n) + n + n / 2) % n - n / 2;
        const ang = (d / n) * Math.PI * 2;
        const x = Math.sin(ang) * 34;
        const z = Math.cos(ang);
        const s = 0.55 + 0.45 * ((z + 1) / 2) + (Math.abs(d) < 0.5 ? 0.25 * (1 - Math.abs(d) * 2) : 0);
        const t = tokens[i]!;
        t.style.transform = `translate3d(calc(${x.toFixed(2)}vw - 50%), calc(${((1 - z) * -4).toFixed(2)}vh - 50%), 0) scale(${s.toFixed(3)})`;
        t.style.opacity = (0.25 + 0.75 * ((z + 1) / 2)).toFixed(3);
        t.style.zIndex = String(Math.round(z * 10 + 10));
      }
    }, 7);
    return () => {
      un();
      unTheme();
    };
  }, [visible]);

  return (
    <div ref={root} className={`j2${visible ? ' is-on' : ''}`} aria-hidden="true">
      <div ref={base} className="bd-layer" />
      <div ref={top} className="bd-layer bd-top" />
      <div ref={ring} className="bd-layer bd-ring" />
      <div className="j2-scene j2-name" data-j2="">
        <div className="j2-word">
          <span className="j2-halo" />
          <span className="j2-text">
            {c.brand.wordA}
            <span className="wm-b">{c.brand.wordB}</span>
          </span>
        </div>
        <div className="j2-dust">
          {Array.from({ length: 28 }).map((_, i) => (
            // deterministic scatter of start points and timings, so the motes never line up
            <i
              key={i}
              style={
                {
                  '--x': `${(i * 37.7) % 96 + 2}%`,
                  '--y': `${-((i * 53.3) % 40)}%`,
                  '--d': `${10 + ((i * 7.3) % 7)}s`,
                  '--dl': `${-((i * 3.7) % 12)}s`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      </div>
      <div className="j2-scene j2-invite" data-j2="">
        <div className="sb-s1" data-sb="s1">
          <div className="sb-hands-set sb-set" data-sb="set">
            <div className="sb-layer" data-sb="hb">
              <HandsBack />
            </div>
            <CssPhone style={{ transform: `translate(${HANDS.phoneX}px, ${HANDS.phoneY}px) scale(${(HANDS.phoneW / 388).toFixed(4)})` }} />
            <div className="sb-layer" data-sb="hf">
              <HandsFront />
            </div>
          </div>
        </div>
        <div className="sb-s2" data-sb="s2">
          <div className="sb-arrival sb-arr" data-sb="arch">
            <svg viewBox="0 0 600 800" className="sb-svg" aria-hidden="true">
              <ellipse cx="400" cy="690" rx="320" ry="74" className="sb-floor" />
              <path data-sb="path" d="M 150 800 C 250 730 410 700 430 648" className="sb-path" strokeWidth="16" />
            </svg>
            <ArchArt className="sb-arch sb-arch--static" />
            <div className="sb-guest-2d" data-sb="guest">
              <GuestBack className="sb-svg" />
            </div>
          </div>
        </div>
      </div>
      <div className="j2-scene j2-rings" data-j2="">
        <svg viewBox="-500 -340 1000 680" preserveAspectRatio="xMidYMid meet">
          <g className="r2-pearls">
            {Array.from({ length: PEARLS }).map((_, i) => (
              <circle key={i} className="r2-pearl" r={8 + (i % 4)} fill="url(#ih-pearl)" />
            ))}
          </g>
          <g className="r2-b">
            <circle cx="40" cy="0" r="92" fill="none" stroke="url(#ih-rose)" strokeWidth="20" />
          </g>
          <g className="r2-a">
            <circle cx="-40" cy="0" r="92" fill="none" stroke="url(#ih-gold)" strokeWidth="22" />
          </g>
          {/* the rose ring passes over the gold one at the lower crossing: linked, not stacked */}
          <g className="r2-b r2-b2">
            <path d="M 21.2 90.1 A 92 92 0 0 1 -18.9 70.7" fill="none" stroke="url(#ih-rose)" strokeWidth="20" />
          </g>
        </svg>
      </div>
      <div className="j2-scene j2-occasions" data-j2="">
        {OCCASIONS.map((o) => (
          <div key={o} className="o2-token">
            <MotifSvg motif={motifOf(o)} size={180} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Final-state compositions for the static tier (no motion). The story hero uses StoryBoards instead. */
Journey2D.Static = function Static({ id, occ }: { id: string; occ: number }) {
  const { c } = useLang();
  if (id === 'name')
    return (
      <div className="s2-word">
        <span className="j2-halo" />
        <span className="j2-text">
          {c.brand.wordA}
          <span className="wm-b">{c.brand.wordB}</span>
        </span>
      </div>
    );
  if (id === 'rings') return <MotifSvg motif="rings" size={240} />;
  return <MotifSvg motif={motifOf(OCCASIONS[occ] ?? 'wedding')} size={220} />;
};
