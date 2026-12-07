import { useEffect, useRef, useState } from 'react';
import { config, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { useSurface } from '../theme/useSurface';
import { useReveals } from '../app/reveals';
import { addTick } from '../engine/ticker';
import { pointer } from '../engine/pointer';
import { CssPhone } from './StoryBoards';
import type { CardCopy } from '../components/PhoneScreen';
import './story.css';

const CAP = config.home.capabilities;
/** share of the stage the phone may fill */
const PHONE_FILL = 0.96;
const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

/**
 * What every invitation does (E01; spec homepage row 2, the interactive showcase): a phone with the opened invitation
 * and a field for a guest's name; the card greets that name as it is typed (the content's sample guest until then).
 * The six capabilities rise one by one. On the 3D tiers with a fine pointer the phone leans towards the pointer, up
 * to `tiltDeg`, on a critically damped spring; 2d and static: no tilt. The phone is decorative (aria-hidden): the
 * field, its label and its hint carry the meaning.
 */
export function Capabilities() {
  const { c, lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const tilt = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const surface = useSurface('capabilities');
  const [name, setName] = useState('');
  const [occ, setOcc] = useState<string>(CAP.occasions[0] ?? 'wedding');
  const k = c.capabilities;
  const cards = c.capCards as unknown as Record<string, CardCopy | undefined>;
  const card = occ === 'wedding' ? undefined : cards[occ];
  useReveals(root, tier, lang);

  // the phone (388 x 826 design px) is scaled to fill its stage and centred on it
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) el.style.setProperty('--k', Math.min((r.width * PHONE_FILL) / 388, (r.height * PHONE_FILL) / 826).toFixed(4));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = tilt.current;
    if (!el || !tier.startsWith('3d') || !window.matchMedia('(pointer: fine)').matches) return;
    let x = 0;
    let y = 0;
    let vx = 0;
    let vy = 0;
    const w = CAP.tiltOmega;
    const un = addTick((dt) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      const tx = pointer.inside ? clamp1((pointer.x - (r.left + r.width / 2)) / (window.innerWidth / 2)) * CAP.tiltDeg : 0;
      const ty = pointer.inside ? clamp1((pointer.y - (r.top + r.height / 2)) / (window.innerHeight / 2)) * CAP.tiltDeg : 0;
      // critically damped spring (no overshoot), integrated in steps of at most 1/60 s
      let left = Math.min(dt, 0.1);
      while (left > 0) {
        const h = Math.min(left, 1 / 60);
        vx += (w * w * (tx - x) - 2 * w * vx) * h;
        vy += (w * w * (ty - y) - 2 * w * vy) * h;
        x += vx * h;
        y += vy * h;
        left -= h;
      }
      el.style.transform = `perspective(1600px) rotateY(${x.toFixed(2)}deg) rotateX(${(-y).toFixed(2)}deg)`;
    }, 16);
    return () => {
      un();
      el.style.transform = '';
    };
  }, [tier]);

  return (
    <section ref={root} id="capabilities" className="section caps" data-surface={surface} aria-labelledby="caps-title">
      <div className="container caps-grid">
        <div className="caps-head">
          <p className="t-eyebrow sec-eyebrow" data-rv="fade">
            <span className="sec-rule" aria-hidden="true" />
            {k.eyebrow}
          </p>
          <h2 id="caps-title" className="caps-title t-display" data-rv="fade">
            {k.title}
          </h2>
          <div className="caps-try" data-rv="fade">
            {/* the words and the field are one label, so the whole of it is the tap target on a phone (C03) */}
            <label className="caps-field">
              <span className="caps-label">{k.tryLabel}</span>
              <input
                id="caps-name"
                className="caps-input"
                type="text"
                autoComplete="off"
                autoCapitalize="words"
                spellCheck={false}
                maxLength={CAP.nameMax}
                placeholder={c.story.guest}
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-describedby="caps-hint"
              />
            </label>
            <p id="caps-hint" className="caps-hint">
              {k.tryHint}
            </p>
            <fieldset className="caps-occ">
              <legend className="caps-label">{c.capCards.label}</legend>
              <div className="caps-occ-row">
                {CAP.occasions.map((o) => (
                  <label key={o} className="caps-occ-opt">
                    <input type="radio" name="caps-occ" value={o} checked={occ === o} onChange={() => setOcc(o)} />
                    <span>{c.templates[o as keyof typeof c.templates].name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </div>
        <ol className="caps-list" data-rv="items">
          {k.items.map((it, i) => (
            <li key={i} className="caps-item">
              <span className="caps-idx tabular" aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="caps-t">{it.t}</span>
              <span className="caps-d">{it.d}</span>
            </li>
          ))}
        </ol>
        <div ref={stage} className="caps-stage" aria-hidden="true">
          <div ref={tilt} className="caps-tilt">
            <div className="caps-phone">
              <CssPhone state="open" guest={name.trim() || undefined} card={card} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
