import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { composeInvitation, fill, isDemo, isIndic, LANG_INFO, PACKS, passKey, readReply, reducedMotion, resolveLink, SAMPLE_EVENT, stillAsked, upgradeEvent, WORDS, type EventData, type Lang, type LinkState, type Pack, type Reply } from './model';
import { KEYS, readJSON, removeKey, writeJSON } from './storage';
import { artUrl } from './Art';
import { playerFor, trackFor, tracksFor, type Player, type Track } from './music';
import inviteConfig from './config.json';

/** the guest's mute choice, for this visit (FR-REN-10) */
const MUTE_KEY = 'ih.music.muted';
const readSession = (k: string) => {
  try {
    return sessionStorage.getItem(k);
  } catch {
    return null;
  }
};
const writeSession = (k: string, v: string) => {
  try {
    sessionStorage.setItem(k, v);
  } catch {
    /* private mode: the choice lasts until the page closes */
  }
};
import { Cover } from './sections/Cover';
import { Countdown, Hero, Letter, Petals, Scratch } from './sections/Top';
import { Couple, Family, Story } from './sections/People';
import { Ceremonies, Gallery, Venues } from './sections/Events';
import { Blessings, Contacts, Finale, Rsvp, Shagun } from './sections/Respond';
import { Footer, InAppHint, QuickBar } from './sections/Extras';
import { Memories } from './sections/Memories';
import { Card } from './formats/Card';
import { canLayer3D } from './formats/can3d';

/** Fades and lifts each `[data-rv]` block in once, as it comes into view (all at once with reduced motion). */
function useReveals(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const items = Array.from(el.querySelectorAll<HTMLElement>('[data-rv]:not(.is-in)'));
    if (reducedMotion() || !('IntersectionObserver' in window)) {
      items.forEach((i) => i.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          if (!e.isIntersecting) continue;
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.12 },
    );
    items.forEach((i) => io.observe(i));
    return () => io.disconnect();
  });
}

/** the template's palette, fonts and timings as custom properties */
function packVars(pack: Pack, palette: Pack['palette'], lang: Lang): CSSProperties {
  const P = palette;
  // a language not in Latin letters reads in the template's face for its script, in every role (B7)
  const lf = (pack.fonts.lang as Partial<Record<Lang, string>>)[lang];
  return {
    '--maroon': P.maroon,
    '--maroon-deep': P.maroonDeep,
    '--blue': P.blue,
    '--blue-deep': P.blueDeep,
    '--emerald': P.emerald,
    '--emerald-deep': P.emeraldDeep,
    '--gold': P.gold,
    '--gold-soft': P.goldSoft,
    '--ivory': P.ivory,
    '--ink': P.ink,
    '--rose': P.rose,
    '--night': P.night,
    '--f-display': lf ?? pack.fonts.display,
    '--f-script': lf ?? pack.fonts.script,
    '--f-caps': lf ?? pack.fonts.caps,
    '--f-seal': pack.fonts.caps,
    '--f-ui': pack.fonts.ui,
    '--reveal-sec': `${pack.motion.revealSec}s`,
    '--toran-sec': `${pack.motion.toranSwaySec}s`,
  } as CSSProperties;
}

/** A friendly page for a link that no longer works or is not published yet (FR-INV-04: never a raw error). */
function LinkPage({ kind, lang, children }: { kind: 'revoked' | 'unpublished' | 'private' | 'passcode'; lang: Lang; children?: ReactNode }) {
  const w = WORDS[lang];
  const pack = PACKS[SAMPLE_EVENT.template]!;
  const title = kind === 'revoked' ? w.revokedTitle : kind === 'private' ? w.privateTitle : kind === 'passcode' ? w.passTitle : w.unpublishedTitle;
  const text = kind === 'revoked' ? w.revokedText : kind === 'private' ? w.privateText : kind === 'passcode' ? w.passText : w.unpublishedText;
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = title;
  }, [lang, title]);
  return (
    <div className={`ic lang-${lang}${isIndic(lang) ? ' is-indic' : ''} ic-linkpage`} style={packVars(pack, pack.palette, lang)}>
      <main className="ic-linkpage-in">
        <span className="ic-linkpage-seal" aria-hidden="true">
          {artUrl(pack, 'seal') && <img src={artUrl(pack, 'seal')!} alt="" />}
        </span>
        <h1 className="ic-script ic-h2">{title}</h1>
        <p className="ic-sub">{text}</p>
        {children}
      </main>
    </div>
  );
}

/**
 * A guest's invitation website (owner decision L-38), built from a template pack and the host's event data. Its own
 * page (`/invite/`), apart from the marketing site: guests open it from WhatsApp, often in an in-app browser, so it
 * loads none of the marketing site's code. In the studio's preview (`?preview=1`) it follows the host's draft as the
 * host types (FR-CUST-02); the marketplace's live demo (`&demo=1`) keeps the sample event.
 */
export function InviteApp() {
  const [link, setLink] = useState<LinkState>(() => resolveLink(window.location.search));
  const preview = link.kind === 'ok' && link.source === 'preview' && !isDemo(window.location.search);

  // the studio sends every change of the draft; another tab's save arrives as a storage event
  useEffect(() => {
    if (!preview) return;
    const take = (event: EventData) => setLink((l) => (l.kind === 'ok' ? { ...l, event } : l));
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { type?: string; event?: EventData } | null;
      if (d?.type === 'ih-draft' && d.event) take(upgradeEvent(d.event));
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEYS.draft && e.newValue) take(upgradeEvent(JSON.parse(e.newValue) as EventData));
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('storage', onStorage);
    };
  }, [preview]);

  if (link.kind === 'ended') return <Ended link={link} />;
  if (link.kind === 'passcode')
    return (
      <LinkPage kind="passcode" lang={link.lang}>
        <PassForm code={link.event.passcode} lang={link.lang} onPass={() => {
          try {
            sessionStorage.setItem(passKey(link.event.id), '1');
          } catch {
            /* private mode: the passcode is asked again next time */
          }
          setLink(resolveLink(window.location.search));
        }} />
      </LinkPage>
    );
  if (link.kind !== 'ok') return <LinkPage kind={link.kind} lang={link.lang} />;
  // the printable card format (L-39 design prototype, B9)
  if (new URLSearchParams(window.location.search).get('format') === 'card') return <CardPage link={link} />;
  return <Invitation link={link} />;
}

/** the card format in the template's palette and fonts, for this guest in their language */
function CardPage({ link }: { link: Extract<LinkState, { kind: 'ok' }> }) {
  const inv = useMemo(() => composeInvitation(link.event, link.guest, link.lang, link.source), [link]);
  return (
    <div className={`ic lang-${inv.lang}${isIndic(inv.lang) ? ' is-indic' : ''} ic-cardwrap`} style={packVars(inv.pack, inv.palette, inv.lang)}>
      <Card inv={inv} />
    </div>
  );
}

/** the passcode on the event's shared link (FR-EVT-04); the host gave it with the link */
function PassForm({ code, lang, onPass }: { code: string; lang: Lang; onPass: () => void }) {
  const w = WORDS[lang];
  const [wrong, setWrong] = useState(false);
  return (
    <form
      className="ic-form ic-pass"
      onSubmit={(e) => {
        e.preventDefault();
        const v = String(new FormData(e.currentTarget).get('code') || '').trim();
        if (v && v.toLowerCase() === code.trim().toLowerCase()) onPass();
        else setWrong(true);
      }}
    >
      <label className="ic-field">
        <span className="ic-caps">{w.passLabel}</span>
        <input name="code" type="text" autoComplete="off" maxLength={12} required aria-invalid={wrong || undefined} />
      </label>
      {wrong && (
        <p className="ic-form-err" role="alert">
          {w.passWrong}
        </p>
      )}
      <button type="submit" className="ic-btn ic-btn--solid">
        {w.passOpen}
      </button>
    </form>
  );
}

/**
 * After the link's lifetime (FR-INV-13, FR-EXP-09): guests who took part (a blessing or shagun) see the hosts'
 * thank-you with a few photos first (FR-NTF-07); then a short page about making such an invitation. Nothing else
 * from the invitation is shown.
 */
function Ended({ link }: { link: Extract<LinkState, { kind: 'ended' }> }) {
  const inv = useMemo(() => composeInvitation(link.event, link.guest, link.lang, link.source), [link]);
  const { pack, words: w, lang } = inv;
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.style.backgroundColor = inv.palette.maroonDeep;
    document.title = link.thanks ? `${w.thanksTitle} · ${inv.groom.name} & ${inv.bride.name}` : w.promoTitle;
  }, [lang, inv, link.thanks, w]);
  const photos = inv.gallery.filter((p): p is string => !!p).slice(0, 3);
  const seal = artUrl(pack, 'seal');
  // the page about InvitationHub (FR-EXP-09): this invitation's design with a link to it, credited to this event
  const P = inviteConfig.promo;
  const hero = artUrl(pack, 'heroPalace');
  const designBase = fill(P.designUrl, { slug: pack.marketSlug ?? '' });
  const designHref = pack.marketSlug ? `${designBase}${designBase.includes('?') ? '&' : '?'}${P.attribution}=${encodeURIComponent(link.event.id)}` : inviteConfig.promoUrl;
  const offer = P.offer.code ? ((P.offer.text as Partial<Record<Lang, string>>)[lang] ?? P.offer.text.en) : '';
  return (
    <div className={`ic lang-${lang}${isIndic(lang) ? ' is-indic' : ''} ic-ended`} style={packVars(pack, inv.palette, lang)}>
      <main>
        {link.thanks && (
          <section className="ic-sec ic-thanks" aria-labelledby="ic-thanks-t">
            {seal && <img className="ic-thanks-seal" src={seal} alt="" />}
            <h1 id="ic-thanks-t" className="ic-script ic-h2">
              {w.thanksTitle}
            </h1>
            {inv.thankYou && <p className="ic-thanks-text">{inv.thankYou}</p>}
            <p className="ic-script ic-thanks-names">
              {inv.groom.name} &amp; {inv.bride.name}
            </p>
            {photos.length > 0 && (
              <div className="ic-thanks-photos">
                {photos.map((p, i) => (
                  <img key={i} src={p} alt="" loading="lazy" />
                ))}
              </div>
            )}
          </section>
        )}
        <section className="ic-sec ic-promo" aria-labelledby="ic-promo-t">
          <p className="ic-caps ic-promo-k">{w.endedKicker}</p>
          <h2 id="ic-promo-t" className="ic-script ic-h2">
            {w.promoTitle}
          </h2>
          {/* the admin's blocks, in their order (UJ-15); none set: the default page with the call to action (UJ-15.F4) */}
          {P.blocks.map((b) =>
            b === 'design' && hero ? (
              <figure key={b} className="ic-promo-design">
                <img src={hero} alt="" loading="lazy" />
                <figcaption>
                  <span className="ic-caps">{w.promoDesignK}</span>
                  <strong className="ic-script">{pack.name}</strong>
                  <a className="ic-btn ic-btn--solid" href={designHref}>
                    {w.promoDesignCta}
                  </a>
                </figcaption>
              </figure>
            ) : b === 'benefits' ? (
              <ul key={b} className="ic-promo-list">
                {w.promoPoints.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            ) : b === 'offer' && offer ? (
              <div key={b} className="ic-promo-offer">
                <p>{offer}</p>
                <p className="ic-caps">{fill(w.promoOfferCode, { code: P.offer.code })}</p>
              </div>
            ) : b === 'faq' ? (
              <div key={b} className="ic-promo-faq">
                <h3 className="ic-caps">{w.promoFaqTitle}</h3>
                {w.promoFaq.map((f) => (
                  <details key={f.q}>
                    <summary>{f.q}</summary>
                    <p>{f.a}</p>
                  </details>
                ))}
              </div>
            ) : null,
          )}
          <a className={`ic-btn ${P.blocks.includes('design') && hero ? 'ic-btn--ghost' : 'ic-btn--solid'}`} href={inviteConfig.promoUrl}>
            {w.promoCta}
          </a>
        </section>
      </main>
    </div>
  );
}

function Invitation({ link }: { link: Extract<LinkState, { kind: 'ok' }> }) {
  const inv = useMemo(() => composeInvitation(link.event, link.guest, link.lang, link.source), [link]);
  const { pack, words, lang } = inv;
  const root = useRef<HTMLDivElement>(null);
  const startOpen = inv.source === 'preview' && new URLSearchParams(window.location.search).get('open') === '1';
  const [opened, setOpened] = useState(startOpen);
  // while the closed gateway covers the page, nothing behind it takes focus (a keyboard user tabbed to the hidden
  // language switch and changed the language without seeing it, 2026-12-05)
  const [coverUp, setCoverUp] = useState(() => !startOpen && inv.sections.includes('cover'));
  const token = inv.guest.token;
  // a reply from the event's shared link joins the hosts' list of such replies; this visitor keeps theirs for the visit
  const visitKey = `ih.publicReply.${inv.eventId}`;
  const [reply, setReplyState] = useState<Reply | null>(() => {
    if (inv.source === 'preview') return null;
    if (inv.source === 'public') {
      try {
        const v = sessionStorage.getItem(visitKey);
        return v ? (JSON.parse(v) as Reply) : null;
      } catch {
        return null;
      }
    }
    return readReply(token, inv.guest.events);
  });
  const setReply = (r: Reply | null) => {
    setReplyState(r);
    // the host's preview never stores a reply
    if (inv.source === 'preview') return;
    if (inv.source === 'public') {
      if (!r) return;
      writeJSON(KEYS.publicReplies(inv.eventId), [...readJSON<Reply[]>(KEYS.publicReplies(inv.eventId), []), r]);
      try {
        sessionStorage.setItem(visitKey, JSON.stringify(r));
      } catch {
        /* private mode */
      }
      return;
    }
    if (r) writeJSON(KEYS.reply(token), r);
    else removeKey(KEYS.reply(token));
  };
  useReveals(root);

  // music starts at the tap that opens the gateway (FR-REN-10); the guest's mute choice lasts for the visit
  const track = trackFor(tracksFor(pack.music.tracks as Track[]), pack.music.default, inv.music);
  const music = useRef<Player | null>(null);
  const [muted, setMuted] = useState(() => readSession(MUTE_KEY) === '1');
  const startMusic = () => {
    if (!track || music.current) return;
    music.current = playerFor(track);
    music.current?.start();
    if (muted) music.current?.setMuted(true);
  };
  useEffect(() => () => music.current?.stop(), []);
  // the 3D layer after the tap (L-39 design prototype, B9; `&fx=3d`), loaded only then and only where it can run
  const fx3d = new URLSearchParams(window.location.search).get('fx') === '3d';
  const stop3d = useRef<(() => void) | null>(null);
  useEffect(() => () => stop3d.current?.(), []);
  const start3d = () => {
    if (!fx3d || stop3d.current) return;
    if (!canLayer3D()) return;
    void import('./formats/layer3d').then((m) => {
      if (!stop3d.current && root.current) stop3d.current = m.startLayer3D(root.current, inv.palette);
    });
  };
  const toggleMute = () => {
    const m = !muted;
    setMuted(m);
    writeSession(MUTE_KEY, m ? '1' : '0');
    if (music.current) music.current.setMuted(m);
    else if (!m) startMusic();
  };

  // the host sees when each guest opened their link (FR-EVT-07; this device only in the prototype)
  useEffect(() => {
    if (inv.source !== 'studio') return;
    const was = readJSON<{ first: number; last: number; count: number } | null>(KEYS.opened(token), null);
    const now = Date.now();
    writeJSON(KEYS.opened(token), { first: was?.first ?? now, last: now, count: (was?.count ?? 0) + 1 });
  }, [inv.source, token]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.style.backgroundColor = inv.palette.maroonDeep;
    document.title = `${inv.groom.name} & ${inv.bride.name} · ${words.wedding}`;
  }, [lang, inv, words.wedding]);

  const hero = artUrl(pack, 'heroPalace');
  // data saver on: no falling petals and no swaying garland (FR-REN-05, FR-EXP-03)
  const lite = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  // the languages this event offers (FR-EXP-07): two make a single toggle, more a list where one tap applies
  const offered = link.event.langs.length ? link.event.langs : [lang];
  const otherLang = offered.find((l) => l !== lang) ?? lang;
  const q = new URLSearchParams(window.location.search);
  const watermark = inv.source === 'preview' && q.get('wm') === '1';
  q.delete('open');
  const hrefFor = (l: Lang) => {
    const x = new URLSearchParams(q);
    x.set('lang', l);
    return `?${x.toString()}`;
  };

  const SECTIONS: Record<string, ReactNode> = {
    cover: null,
    hero: <Hero key="hero" inv={inv} opened={opened} />,
    letter: <Letter key="letter" inv={inv} />,
    countdown: <Countdown key="countdown" inv={inv} />,
    scratch: <Scratch key="scratch" inv={inv} />,
    couple: <Couple key="couple" inv={inv} />,
    story: <Story key="story" inv={inv} />,
    family: <Family key="family" inv={inv} />,
    ceremonies: <Ceremonies key="ceremonies" inv={inv} />,
    gallery: <Gallery key="gallery" inv={inv} />,
    venues: <Venues key="venues" inv={inv} />,
    rsvp: <Rsvp key="rsvp" inv={inv} reply={reply} onReply={setReply} />,
    blessings: <Blessings key="blessings" inv={inv} reply={reply} />,
    memories: <Memories key="memories" inv={inv} />,
    shagun: <Shagun key="shagun" inv={inv} />,
    contacts: <Contacts key="contacts" inv={inv} />,
    finale: <Finale key="finale" inv={inv} />,
  };

  return (
    <div ref={root} className={`ic ic--${pack.id} lang-${lang}${isIndic(lang) ? ' is-indic' : ''}${lite ? ' ic--lite' : ''}${stillAsked() ? ' ic--still' : ''}`} style={packVars(pack, inv.palette, lang)}>
      {/* on a wide screen the invitation is a phone-width column; the hero art, blurred, fills the sides */}
      <div className="ic-backdrop" aria-hidden="true" style={hero ? { backgroundImage: `url("${hero}")` } : undefined} />
      {coverUp && (
        <Cover
          inv={inv}
          onOpened={() => {
            setOpened(true);
            startMusic();
            start3d();
          }}
          onGone={() => setCoverUp(false)}
        />
      )}
      {track && opened && (
        <button type="button" className={`ic-mute${muted ? ' is-muted' : ''}`} onClick={toggleMute} aria-label={muted ? words.musicOn : words.musicOff}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
            {muted ? (
              <path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            ) : (
              <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            )}
          </svg>
        </button>
      )}
      {offered.length > 1 && (
        <nav className="ic-bar" aria-label={words.lang} inert={coverUp}>
          {/* a short glow when the invitation opens, so the guest sees the language can change (FR-EXP-07); each
              language's name in its own script (its endonym) */}
          {offered.length === 2 ? (
            <a className={`ic-bar-btn${opened && !startOpen ? ' is-glow' : ''}`} href={hrefFor(otherLang)} lang={otherLang} hrefLang={otherLang}>
              {LANG_INFO[otherLang].endonym}
            </a>
          ) : (
            <details className="ic-langs">
              <summary className={`ic-bar-btn${opened && !startOpen ? ' is-glow' : ''}`}>
                <span lang={lang}>{LANG_INFO[lang].endonym}</span>
                <span className="sr-only"> · {words.lang}</span>
              </summary>
              <ul>
                {offered
                  .filter((l) => l !== lang)
                  .map((l) => (
                    <li key={l}>
                      <a href={hrefFor(l)} lang={l} hrefLang={l}>
                        {LANG_INFO[l].endonym}
                      </a>
                    </li>
                  ))}
              </ul>
            </details>
          )}
        </nav>
      )}
      {/* the sections behind the closed gateway are built at the tap, so the guest's phone downloads only the gateway
          before it (NFR-PF-05: at most 600 KB before the first tap) */}
      <main inert={coverUp}>
        {!coverUp || opened ? (
          <>
            {inv.sections.map((s) => SECTIONS[s] ?? null)}
            <Footer inv={inv} />
          </>
        ) : null}
      </main>
      {opened && !coverUp && <QuickBar inv={inv} />}
      {opened && !coverUp && inv.source !== 'preview' && <InAppHint inv={inv} />}
      <Petals inv={inv} run={opened && !startOpen && !lite && !fx3d} />
      {/* the studio's preview of a template not bought yet (`&wm=1`, FR-MKT-09); in the product the server sends
          watermarked pictures to anyone without the purchase */}
      {watermark && (
        <div className="ic-watermark" aria-hidden="true">
          {words.watermark}
        </div>
      )}
    </div>
  );
}
