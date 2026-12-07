import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AVAILABLE, config, contentFor, fill, useLang, type Content } from '../app/i18n';
import { useTier } from '../app/useTier';
import { useSurface } from '../theme/useSurface';
import { useReveals } from '../app/reveals';
import { Crest, StatusBar } from '../components/PhoneScreen';
import { pageLeave } from '../app/pageLeave';
import './story.css';

gsap.registerPlugin(ScrollTrigger);
const PV = config.home.personalise;
type FnId = keyof Content['personalise']['functions'];

/**
 * Guest personalisation (E01; spec homepage row 8, WIREFRAMES §1 item 8): the same invitation on three phones, for
 * three guests: each greets its guest by name and lists only the functions that guest is invited to; the third is in
 * the site's other language. On the 3D tiers the outer phones start tucked behind the middle one and fan out
 * (rotateY ±`fanDeg`) while the section passes `fanFrom` to `fanTo` of its scroll; on 2d they fan with flat
 * transforms; static: side by side. Narrow screens: a native, snapping row. The phones are decorative
 * (aria-hidden); the captions carry the meaning.
 */
export function Personalise() {
  const { c, lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const surface = useSurface('personalise');
  const k = c.personalise;
  const otherLang = AVAILABLE.find((l) => l !== lang) ?? lang;
  useReveals(root, tier, lang);

  // the fan, on screens at least rowMaxPx wide only: built when the screen crosses that width, removed (and the phones
  // set back) when it crosses back, so a resize never leaves the row of phones with the fan's transforms
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || tier === 'static') return;
    const mm = gsap.matchMedia();
    mm.add(`(min-width: ${PV.rowMaxPx}px)`, () => {
      const phones = Array.from(el.querySelectorAll<HTMLElement>('.pv-phone'));
      const flat = tier === '2d';
      const tl = gsap.timeline({ scrollTrigger: { trigger: el.querySelector('.pv-fan'), start: 'top bottom', end: 'bottom top', scrub: PV.scrub, invalidateOnRefresh: true } });
      phones.forEach((p, i) => {
        const side = i - 1;
        if (!side) return;
        const toCentre = () => -side * (p.offsetWidth + PV.gapPx) * PV.tuck;
        tl.fromTo(
          p,
          flat ? { x: toCentre, rotate: 0, scale: PV.tuckScale } : { x: toCentre, rotationY: 0, scale: PV.tuckScale },
          flat ? { x: 0, rotate: side * PV.flatDeg, scale: 1, ease: 'none', duration: PV.fanTo - PV.fanFrom } : { x: 0, rotationY: -side * PV.fanDeg, scale: 1, ease: 'none', duration: PV.fanTo - PV.fanFrom },
          PV.fanFrom,
        );
      });
      // the timeline spans the whole section scroll (0 to 1); the fan takes its fanFrom to fanTo part
      tl.set({}, {}, 1);
    });
    // a page that leaves stops the fan; otherwise its transforms are taken back
    return () => (pageLeave.active ? mm.kill() : mm.revert());
  }, [tier, lang]);

  // each phone (388 x 826 design px) is scaled to the width of its slot
  const fan = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = fan.current;
    if (!el) return;
    const slots = Array.from(el.querySelectorAll<HTMLElement>('.pv-scale'));
    // on narrow screens the phones are a row that scrolls sideways: the row then takes keyboard focus (the arrow keys
    // scroll it) as a group named by the section's title, so a keyboard reaches every phone (axe
    // scrollable-region-focusable, F02, 2026-12-07); on wide screens nothing scrolls and it stays out of the tab order
    const focusable = () => {
      if (el.scrollWidth > el.clientWidth + 1) {
        el.tabIndex = 0;
        el.setAttribute('role', 'group');
        el.setAttribute('aria-labelledby', 'pv-title');
      } else {
        el.removeAttribute('tabindex');
        el.removeAttribute('role');
        el.removeAttribute('aria-labelledby');
      }
    };
    const fit = () => {
      slots.forEach((s) => s.style.setProperty('--k', (s.getBoundingClientRect().width / 388).toFixed(4)));
      focusable();
    };
    fit();
    const ro = new ResizeObserver(fit);
    slots.forEach((s) => ro.observe(s));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <section ref={root} id="personalise" className="section pv" data-surface={surface} aria-labelledby="pv-title">
      <div className="container">
        <div className="pv-head">
          <p className="t-eyebrow sec-eyebrow" data-rv="fade">
            <span className="sec-rule" aria-hidden="true" />
            {k.eyebrow}
          </p>
          <h2 id="pv-title" className="pv-title t-display" data-rv="fade">
            {k.title}
          </h2>
          <p className="pv-lead t-lead" data-rv="fade">
            {k.lead}
          </p>
        </div>
      </div>
      <div ref={fan} className={`pv-fan${tier === 'static' ? ' pv-fan--flat' : ''}`} data-lenis-prevent-touch="">
        {k.guests.map((g, i) => {
          const other = 'other' in g && g.other;
          const t = other ? contentFor(otherLang) : c;
          const guest = other ? (t.personalise.guests[i]?.name ?? g.name) : g.name;
          return (
            <figure key={i} className="pv-slot">
              <div className="pv-phone">
                <div className="pv-scale" aria-hidden="true">
                  <div className="pv-frame sb-phone">
                    <GuestInvite t={t} lang={other ? otherLang : lang} guest={guest} set={g.set as FnId[]} token={config.home.personalise.tokens[i] ?? ''} />
                  </div>
                </div>
              </div>
              <figcaption className="pv-cap">{g.caption}</figcaption>
            </figure>
          );
        })}
      </div>
    </section>
  );
}

/** the opened invitation on one guest's phone: their name, their functions only (phone px, scaled as a whole) */
function GuestInvite({ t, lang, guest, set, token }: { t: Content; lang: string; guest: string; set: FnId[]; token: string }) {
  const p = t.personalise;
  // each guest's own link: the story's address with this guest's token (config `home.personalise.tokens`; the audit's
  // A2-19: all three phones showed the same link)
  const url = token ? t.story.chat.linkUrl.replace(/[^/]*$/, token) : t.story.chat.linkUrl;
  return (
    <div className="ps ps--open pv-screen" lang={lang} style={{ '--pv-n': set.length } as CSSProperties}>
      <div className="pv-col">
        <StatusBar clock={t.story.chat.clock} tone="dark" />
        <div className="ps-bar">
          <span className="ps-bar-t">
            <span className="ps-bar-title">{t.story.chat.linkTitle}</span>
            <span className="ps-bar-url">{url}</span>
          </span>
        </div>
        <div className="tpl pv-tpl">
          <div className="tpl-frame" />
          <div className="pv-body">
            <Crest small />
            <span className="tpl-greet">{fill(p.dear, { name: guest })}</span>
            <span className="tpl-line">{p.invited}</span>
            <span className="pv-couple">{p.couple}</span>
            <span className="tpl-rule">
              <i />
              <b />
              <i />
            </span>
            <ul className="pv-fns">
              {set.map((f) => (
                <li key={f} className="pv-fn">
                  <span className="pv-fn-n">{p.functions[f]}</span>
                  <span className="pv-fn-w">{p.when[f]}</span>
                </li>
              ))}
            </ul>
            <span className="tpl-btn tpl-yes pv-reply">{p.reply}</span>
            <span className="tpl-foot">{fill(p.foot, { name: guest })}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
