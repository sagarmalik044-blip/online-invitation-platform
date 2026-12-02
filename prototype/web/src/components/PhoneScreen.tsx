import { forwardRef, type CSSProperties } from 'react';
import { fill, useLang } from '../app/i18n';

/**
 * The screen of the story phone (hero two), as real DOM text and vector UI, so it stays crisp at any device scale
 * (INTERACTION_AND_3D_SPEC: "screen = DOM overlay, not texture"). One markup for every tier:
 *  - 3D tiers: laid over the canvas and aligned to the 3D screen plane each frame (app/phoneScreen.ts);
 *  - 2d tier: inside a CSS phone frame in the storyboard;
 *  - static tier: frozen in the chat or the opened state.
 * A generic messenger (header with contact, date chip, teal outgoing and white incoming bubbles, ticks, input bar)
 * with no app name, logo or glyph of any real messenger. Then the opened invitation: a gate that glides open and a
 * faith-neutral showcase card (greeting with the guest's name, hosts, date, venue, RSVP). All words from content.
 * The whole screen is decorative (aria-hidden): its meaning is in the hero copy and the story's text alternative.
 */
export type ScreenState = 'live' | 'chat' | 'open';

/** the card's words (the story's wedding card unless another occasion's is given) */
export type CardCopy = ReturnType<typeof useLang>['c']['story']['card'];

export const PhoneScreen = forwardRef<HTMLDivElement, { state?: ScreenState; className?: string; style?: CSSProperties; guest?: string; card?: CardCopy }>(function PhoneScreen(
  { state = 'live', className = '', style, guest: guestName, card },
  ref,
) {
  const { c, lang } = useLang();
  const s = c.story;
  // the guest the card greets (the capabilities section lets the visitor type one)
  const guest = guestName || s.guest;
  const ch = s.chat;
  const cd = card ?? s.card;
  // the link's title follows the card's occasion (another occasion's card brings its own)
  const linkTitle = (card as (CardCopy & { linkTitle?: string }) | undefined)?.linkTitle ?? ch.linkTitle;
  return (
    <div ref={ref} className={`ps ps--${state} ${className}`} data-ps-root="" data-lang={lang} aria-hidden="true" style={style}>
      {/* the messenger */}
      <div className="ps-app">
        <StatusBar clock={ch.clock} tone="light" />
        <header className="ps-head">
          <span className="ps-ico ps-back">
            <svg viewBox="0 0 24 24" width="22" height="22">
              <path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="ps-avatar">{s.hostsInitials}</span>
          <span className="ps-who">
            <span className="ps-name">{s.hosts}</span>
            <span className="ps-presence">
              <span className="ps-online" data-ps="online">
                {ch.online}
              </span>
              <span className="ps-typing-t" data-ps="typing-t">
                {ch.typing}
              </span>
            </span>
          </span>
          <span className="ps-ico">
            <svg viewBox="0 0 24 24" width="22" height="22">
              <rect x="2.5" y="6.5" width="13" height="11" rx="2.6" fill="none" stroke="currentColor" strokeWidth="1.9" />
              <path d="M15.5 10.6 21 7.4v9.2l-5.5-3.2Z" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="ps-ico">
            <svg viewBox="0 0 24 24" width="21" height="21">
              <path
                d="M6.6 3.5h3l1.5 4.2-2 1.4a12 12 0 0 0 5.8 5.8l1.4-2 4.2 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="ps-ico ps-more">
            <svg viewBox="0 0 24 24" width="20" height="20">
              <circle cx="12" cy="5.5" r="1.9" fill="currentColor" />
              <circle cx="12" cy="12" r="1.9" fill="currentColor" />
              <circle cx="12" cy="18.5" r="1.9" fill="currentColor" />
            </svg>
          </span>
        </header>
        <div className="ps-wall">
          <div className="ps-stack" data-ps="stack">
            <span className="ps-chip">{ch.today}</span>
            <div className="ps-msg ps-out">
              <span className="ps-text">{ch.out}</span>
              <span className="ps-meta">
                {ch.outTime}
                <Ticks />
              </span>
            </div>
            <div className="ps-msg ps-in">
              <span className="ps-text">{ch.in}</span>
              <span className="ps-meta">{ch.inTime}</span>
            </div>
            <div className="ps-slot">
              <div className="ps-msg ps-in ps-link" data-ps="link">
                <div className="ps-card" data-ps="card">
                  <div className="ps-thumb">
                    <MiniCard a={cd.nameA} b={cd.nameB} amp={cd.amp} />
                  </div>
                  <div className="ps-card-t">
                    <span className="ps-card-title">{linkTitle}</span>
                    <span className="ps-card-desc">{ch.linkDesc}</span>
                    <span className="ps-card-host">{ch.linkHost}</span>
                  </div>
                  <span className="ps-ripple" data-ps="ripple" />
                </div>
                <span className="ps-text">
                  <span className="ps-url">{ch.linkUrl}</span>
                  <br />
                  {ch.linkText}
                </span>
                <span className="ps-meta">{ch.linkTime}</span>
              </div>
              <div className="ps-msg ps-in ps-typing" data-ps="typing">
                <i />
                <i />
                <i />
              </div>
            </div>
          </div>
        </div>
        <footer className="ps-input">
          <span className="ps-field">
            <svg viewBox="0 0 24 24" width="22" height="22" className="ps-field-ico">
              <circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <circle cx="9" cy="10" r="1.2" fill="currentColor" />
              <circle cx="15" cy="10" r="1.2" fill="currentColor" />
              <path d="M8.3 14a4.4 4.4 0 0 0 7.4 0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <span className="ps-placeholder">{ch.input}</span>
            <svg viewBox="0 0 24 24" width="21" height="21" className="ps-field-ico">
              <path
                d="M16.5 7.5 9 15a2.1 2.1 0 0 0 3 3l7.6-7.6a4.2 4.2 0 0 0-6-6L6 12a6.3 6.3 0 0 0 9 9l6-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
            <svg viewBox="0 0 24 24" width="21" height="21" className="ps-field-ico">
              <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h2l1.5-2h4l1.5 2h2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
              <circle cx="12" cy="12.5" r="3.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
            </svg>
          </span>
          <span className="ps-mic">
            <svg viewBox="0 0 24 24" width="22" height="22">
              <rect x="9" y="3.5" width="6" height="11" rx="3" fill="currentColor" />
              <path d="M6 11.5a6 6 0 0 0 12 0M12 17.5V21" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
            </svg>
          </span>
        </footer>
      </div>

      {/* the invitation, opened from the link in the app's own browser view */}
      <div className="ps-view" data-ps="view">
        <StatusBar clock={ch.clock} tone="dark" />
        <div className="ps-bar">
          <svg viewBox="0 0 24 24" width="18" height="18" className="ps-bar-x">
            <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span className="ps-bar-t">
            <span className="ps-bar-title">{linkTitle}</span>
            <span className="ps-bar-url">
              <svg viewBox="0 0 24 24" width="11" height="11">
                <rect x="5" y="10.5" width="14" height="10" rx="2.2" fill="currentColor" />
                <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
              </svg>
              {ch.linkUrl}
            </span>
          </span>
          <svg viewBox="0 0 24 24" width="18" height="18" className="ps-bar-x">
            <circle cx="12" cy="5.5" r="1.7" fill="currentColor" />
            <circle cx="12" cy="12" r="1.7" fill="currentColor" />
            <circle cx="12" cy="18.5" r="1.7" fill="currentColor" />
          </svg>
        </div>
        <div className="tpl">
          <div className="tpl-frame" />
          <div className="tpl-body">
            <span className="tpl-m" data-rise="crest">
              <span className="tpl-mi">
                <Crest />
              </span>
            </span>
            <span className="tpl-m" data-rise="greet">
              <span className="tpl-mi tpl-greet">{fill(cd.greeting, { name: guest })}</span>
            </span>
            <span className="tpl-m" data-rise="line">
              <span className="tpl-mi tpl-line">{cd.line}</span>
            </span>
            <span className="tpl-names">
              <span className="tpl-m" data-rise="nameA">
                <span className="tpl-mi tpl-name">{cd.nameA}</span>
              </span>
              <span className="tpl-m" data-rise="amp">
                <span className="tpl-mi tpl-amp">{cd.amp}</span>
              </span>
              <span className="tpl-m" data-rise="nameB">
                <span className="tpl-mi tpl-name">{cd.nameB}</span>
              </span>
            </span>
            <span className="tpl-m" data-rise="rule">
              <span className="tpl-mi tpl-rule">
                <i />
                <b />
                <i />
              </span>
            </span>
            <span className="tpl-m" data-rise="date">
              <span className="tpl-mi tpl-when">
                <span className="tpl-date">{cd.date}</span>
                <span className="tpl-time">{cd.time}</span>
              </span>
            </span>
            <span className="tpl-m" data-rise="venue">
              <span className="tpl-mi tpl-venue">{cd.venue}</span>
            </span>
            <span className="tpl-m" data-rise="rsvp">
              <span className="tpl-mi tpl-rsvp">
                <span className="tpl-q">{cd.rsvp}</span>
                <span className="tpl-btns">
                  <span className="tpl-btn tpl-yes">{cd.yes}</span>
                  <span className="tpl-btn tpl-no">{cd.no}</span>
                </span>
              </span>
            </span>
            <span className="tpl-m" data-rise="foot">
              <span className="tpl-mi tpl-foot">{fill(cd.foot, { name: guest })}</span>
            </span>
          </div>
          <div className="tpl-gate" aria-hidden="true">
            <span className="tpl-door tpl-door--l" data-ps="door-l">
              <Door side="l" />
            </span>
            <span className="tpl-door tpl-door--r" data-ps="door-r">
              <Door side="r" />
            </span>
          </div>
        </div>
      </div>
      {/* a faint, cheap reflection on the glass; moves with the phone and the pointer */}
      <span className="ps-sheen" data-ps="sheen" />
    </div>
  );
});

export function StatusBar({ clock, tone }: { clock: string; tone: 'light' | 'dark' }) {
  return (
    <div className={`ps-status ps-status--${tone}`}>
      <span className="ps-clock tabular">{clock}</span>
      <span className="ps-cam" />
      <span className="ps-sys">
        <svg viewBox="0 0 20 14" width="17" height="12">
          <rect x="1" y="9" width="3" height="4" rx="0.8" fill="currentColor" />
          <rect x="6" y="6.5" width="3" height="6.5" rx="0.8" fill="currentColor" />
          <rect x="11" y="4" width="3" height="9" rx="0.8" fill="currentColor" />
          <rect x="16" y="1" width="3" height="12" rx="0.8" fill="currentColor" />
        </svg>
        <svg viewBox="0 0 20 14" width="16" height="12">
          <path d="M10 12.6 7.6 10a3.4 3.4 0 0 1 4.8 0Z" fill="currentColor" />
          <path d="M4.9 7.4a7.3 7.3 0 0 1 10.2 0M2 4.5a11.4 11.4 0 0 1 16 0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <svg viewBox="0 0 28 14" width="25" height="12">
          <rect x="1" y="1.5" width="22" height="11" rx="3" fill="none" stroke="currentColor" strokeWidth="1.3" opacity="0.7" />
          <rect x="3" y="3.5" width="15" height="7" rx="1.6" fill="currentColor" />
          <rect x="24.2" y="5" width="2" height="4" rx="1" fill="currentColor" opacity="0.7" />
        </svg>
      </span>
    </div>
  );
}

function Ticks() {
  return (
    <svg viewBox="0 0 18 11" width="17" height="11" className="ps-ticks">
      <path d="M1 6.2 3.9 9 9.6 2.2M7 8.4l.6.6 5.7-6.8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** a miniature of the invitation for the link preview: names on ivory inside a fine gold frame */
function MiniCard({ a, b, amp }: { a: string; b: string; amp: string }) {
  return (
    <span className="mini">
      <span className="mini-frame" />
      <span className="mini-crest">
        <Crest small />
      </span>
      <span className="mini-n">{a}</span>
      <span className="mini-amp">{amp}</span>
      <span className="mini-n">{b}</span>
    </span>
  );
}

/** a botanical crest: two leafy sprigs meeting under a small bud (gold line art; faith-neutral) */
export function Crest({ small = false }: { small?: boolean }) {
  const leaf = (x: number, y: number, a: number, s: number) => (
    <path
      key={`${x}-${y}`}
      d={`M0 0 C ${4 * s} ${-3 * s} ${9 * s} ${-3 * s} ${13 * s} 0 C ${9 * s} ${3 * s} ${4 * s} ${3 * s} 0 0 Z`}
      transform={`translate(${x} ${y}) rotate(${a})`}
      className="crest-leaf"
    />
  );
  const sprig = (flip: boolean) => (
    <g transform={flip ? 'translate(120 0) scale(-1 1)' : undefined}>
      <path d="M58 40 C 44 38 26 30 12 14" className="crest-stem" />
      {leaf(48, 37.6, -150, 1)}
      {leaf(44, 36.4, 168, 0.95)}
      {leaf(36, 32.6, -134, 0.95)}
      {leaf(31, 30.2, 182, 0.9)}
      {leaf(24, 25.4, -120, 0.85)}
      {leaf(20, 22.6, 196, 0.8)}
      {leaf(15, 17.2, -104, 0.72)}
    </g>
  );
  return (
    <svg viewBox="0 0 120 48" width={small ? 46 : 118} height={small ? 18 : 47} className="crest">
      {sprig(false)}
      {sprig(true)}
      <circle cx="60" cy="38" r="3.4" className="crest-bud" />
      <path d="M60 31.5c1.6 1.9 1.6 3.4 0 4.6-1.6-1.2-1.6-2.7 0-4.6Z" className="crest-bud" />
    </svg>
  );
}

/** one leaf of the gate: an arch-topped inset panel with a fine gold line and half of the brand spark at the seam */
function Door({ side }: { side: 'l' | 'r' }) {
  const seamX = side === 'l' ? 180 : 0;
  return (
    <svg viewBox="0 0 180 712" preserveAspectRatio="none" className="door-svg">
      <rect x="0" y="0" width="180" height="712" className="door-bg" />
      <rect x={side === 'l' ? 14 : 4} y="14" width="162" height="684" className="door-line" />
      <path d={side === 'l' ? 'M30 640 V170 a60 60 0 0 1 120 0 V640 Z' : 'M30 640 V170 a60 60 0 0 1 120 0 V640 Z'} className="door-line" />
      <circle cx={seamX} cy="356" r="30" className="door-medal" />
      <path
        d={`M${seamX} 334 L${seamX + 4.2} 351.8 L${seamX + 22} 356 L${seamX + 4.2} 360.2 L${seamX} 378 L${seamX - 4.2} 360.2 L${seamX - 22} 356 L${seamX - 4.2} 351.8 Z`}
        className="door-spark"
      />
    </svg>
  );
}
