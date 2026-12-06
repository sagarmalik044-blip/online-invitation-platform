import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Art, artUrl } from '../Art';
import { fill, reducedMotion, type Invitation } from '../model';

/**
 * The opening: the palace gateway with its doors shut and the couple's seal on them. "Tap to open" (or a tap on the
 * doors) swings the doors inward in 3D, the view moves through the arch and the gateway fades, revealing the hero;
 * the page cannot scroll until then. The gateway art is laid out in its own 2:3 box that covers the screen, so the
 * doors stay on the arch opening at every screen size (`pack.coverOpening`, percent of that box).
 */
export function Cover({ inv, onOpened, onGone }: { inv: Invitation; onOpened: () => void; onGone: () => void }) {
  const { pack, words } = inv;
  const [state, setState] = useState<'shut' | 'opening' | 'gone'>('shut');
  // the gateway fades in once its pictures are ready, so it never builds up piece by piece; on a slow connection it
  // shows anyway after `motion.coverWaitSec`
  const [ready, setReady] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const M = pack.motion;

  useEffect(() => {
    if (state === 'gone') return;
    document.documentElement.classList.add('ic-locked');
    return () => document.documentElement.classList.remove('ic-locked');
  }, [state]);

  useEffect(() => {
    let live = true;
    const urls = (['coverWall', 'doors', 'seal'] as const).map((k) => artUrl(pack, k)).filter((u): u is string => !!u);
    const decode = (u: string) => {
      const i = new Image();
      i.src = u;
      return i.decode().catch(() => undefined);
    };
    const done = () => live && setReady(true);
    const t = window.setTimeout(done, pack.motion.coverWaitSec * 1000);
    void Promise.all(urls.map(decode)).then(done);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [pack]);

  const open = () => {
    if (state !== 'shut') return;
    setState('opening');
    onOpened();
    const total = reducedMotion() ? 450 : (M.doorsSec * 0.55 + M.coverFadeSec) * 1000;
    window.setTimeout(() => {
      setState('gone');
      onGone();
    }, total);
  };

  if (state === 'gone') return null;
  const o = pack.coverOpening;
  const hasWall = !!artUrl(pack, 'coverWall');
  const vars = {
    '--doors-sec': `${M.doorsSec}s`,
    '--cover-fade-sec': `${M.coverFadeSec}s`,
    '--fade-delay': `${M.doorsSec * 0.55}s`,
  } as CSSProperties;
  return (
    <div className={`ic-cover${state === 'opening' ? ' is-opening' : ''}${hasWall ? ' has-wall' : ''}${ready ? ' is-ready' : ''}`} style={vars}>
      <div className="ic-cover-stage">
        <div className="ic-cover-light" aria-hidden="true" />
        <div
          className="ic-doors"
          style={{ left: `${o.x}%`, top: `${o.y}%`, width: `${o.w}%`, height: `${o.h}%`, borderTopLeftRadius: `${o.archRadius}% ${o.archRadius * 0.62}%`, borderTopRightRadius: `${o.archRadius}% ${o.archRadius * 0.62}%` }}
          onClick={open}
          aria-hidden="true"
        >
          {/* one picture of both closed doors (art 02): each leaf shows its own half and turns on its hinge */}
          <div className="ic-door ic-door--l">
            <Art pack={pack} k="doors" eager />
          </div>
          <div className="ic-door ic-door--r">
            <Art pack={pack} k="doors" label={false} eager />
          </div>
          <div className="ic-seal">
            <Art pack={pack} k="seal" label={false} eager />
            <span className="ic-seal-i">{inv.initials}</span>
          </div>
        </div>
        <Art pack={pack} k="coverWall" className="ic-wall" eager />
      </div>
      {/* the guest's name on the gateway (wireframe §8), in the faces the gateway already loads */}
      <p className="ic-cover-dear">{fill(words.coverGreeting, { name: inv.guest.name })}</p>
      <button ref={btn} type="button" className="ic-open" onClick={open} aria-label={words.openLabel}>
        {words.tapToOpen}
      </button>
    </div>
  );
}
