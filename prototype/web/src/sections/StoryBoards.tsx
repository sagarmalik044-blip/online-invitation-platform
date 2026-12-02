import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react';
import { useLang } from '../app/i18n';
import { PhoneScreen, type CardCopy } from '../components/PhoneScreen';

/**
 * Vector art for the invitation story where there is no WebGL (2d tier, context loss) and for the static tier:
 * the guest's hands holding the phone (porcelain, a gold bangle), and the arrival at the venue door (a round-top
 * arch with roses and greenery, a ribbon of light, the guest seen from behind). Flat SVG with gradients only: crisp
 * at any size, no blur, no filters. Colours from the theme (--brand-*).
 * Shared coordinates: the hands art is 760 x 640 with the phone (a CSS frame of 388 x 826) at x 280, y 10, 200 wide.
 */

export const HANDS = { w: 760, h: 640, phoneX: 280, phoneY: 10, phoneW: 200 };

/** forearms and palms (behind the phone) */
export function HandsBack() {
  return (
    <svg viewBox="0 0 760 640" className="sb-svg" aria-hidden="true">
      <defs>
        <linearGradient id="sb-skin-l" x1="0" y1="0" x2="1" y2="0.2">
          <stop offset="0" stopColor="color-mix(in srgb, var(--brand-skin) 80%, #4d3f35)" />
          <stop offset="0.45" stopColor="var(--brand-skin)" />
          <stop offset="1" stopColor="color-mix(in srgb, var(--brand-skin) 84%, #4d3f35)" />
        </linearGradient>
        <linearGradient id="sb-skin-r" x1="1" y1="0" x2="0" y2="0.2">
          <stop offset="0" stopColor="color-mix(in srgb, var(--brand-skin) 80%, #4d3f35)" />
          <stop offset="0.45" stopColor="var(--brand-skin)" />
          <stop offset="1" stopColor="color-mix(in srgb, var(--brand-skin) 84%, #4d3f35)" />
        </linearGradient>
      </defs>
      <path d="M 110 640 C 150 600 196 556 228 520 C 248 498 262 476 272 452 C 280 432 284 408 300 392 L 360 380 L 372 440 C 352 470 326 500 306 530 C 290 556 272 600 262 640 Z" fill="url(#sb-skin-l)" />
      <path d="M 650 640 C 610 600 564 556 532 520 C 512 498 498 476 488 452 C 480 432 476 408 460 392 L 400 380 L 388 440 C 408 470 434 500 454 530 C 470 556 488 600 498 640 Z" fill="url(#sb-skin-r)" />
      {/* a fine gold bangle on her left wrist */}
      <path d="M 212 506 C 230 526 258 538 284 532" className="sb-gold" strokeLinecap="round" />
      <path d="M 220 524 C 236 540 258 548 280 546" className="sb-gold" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** the thumbs, resting on the phone's sides (never on its screen) */
export function HandsFront() {
  return (
    <svg viewBox="0 0 760 640" className="sb-svg" aria-hidden="true">
      <path d="M 258 472 C 255 430 255 380 260 340 C 262 322 280 318 284 334 C 288 356 286 400 282 440 C 280 462 272 476 264 482 Z" className="sb-skin" />
      <path d="M 502 472 C 505 430 505 380 500 340 C 498 322 480 318 476 334 C 472 356 474 400 478 440 C 480 462 488 476 496 482 Z" className="sb-skin" />
      <path d="M 266 452 C 264 410 266 370 272 344" fill="none" stroke="color-mix(in srgb, var(--brand-skin) 70%, #4d3f35)" strokeWidth="1.4" strokeLinecap="round" opacity="0.5" />
      <path d="M 494 452 C 496 410 494 370 488 344" fill="none" stroke="color-mix(in srgb, var(--brand-skin) 70%, #4d3f35)" strokeWidth="1.4" strokeLinecap="round" opacity="0.5" />
    </svg>
  );
}

/** the guest seen from behind: a silk gown, bare shoulders, sculpted hair in a low bun, head bowed to her phone */
export function GuestBack({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 200 420" className={className} style={style} aria-hidden="true">
      <defs>
        <linearGradient id="sb-silk" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="color-mix(in srgb, var(--brand-silk) 78%, #000)" />
          <stop offset="0.42" stopColor="var(--brand-silk)" />
          <stop offset="0.58" stopColor="color-mix(in srgb, var(--brand-silk) 72%, var(--brand-silk-sheen))" />
          <stop offset="1" stopColor="color-mix(in srgb, var(--brand-silk) 72%, #000)" />
        </linearGradient>
      </defs>
      <path d="M 70 128 C 66 150 72 172 78 188 C 60 250 34 330 14 404 C 60 420 140 420 186 404 C 166 330 140 250 122 188 C 128 172 134 150 130 128 C 112 136 88 136 70 128 Z" fill="url(#sb-silk)" />
      <path d="M 62 300 C 72 340 78 380 80 410 M 102 300 C 101 344 100 380 100 416 M 140 300 C 132 340 126 380 122 410" fill="none" stroke="color-mix(in srgb, var(--brand-silk) 58%, #000)" strokeWidth="1.2" opacity="0.55" />
      <path d="M 72 132 C 60 116 48 104 46 92 C 52 82 70 78 84 76 L 116 76 C 130 78 148 82 154 92 C 152 104 140 116 128 132 C 112 140 88 140 72 132 Z" className="sb-figure-skin" />
      <path d="M 46 92 C 36 112 34 140 40 164 C 44 176 54 176 58 164 C 60 146 60 122 62 104 Z" className="sb-figure-skin" />
      <path d="M 154 92 C 164 112 166 140 160 164 C 156 176 146 176 142 164 C 140 146 140 122 138 104 Z" className="sb-figure-skin" />
      <path d="M 90 78 L 90 62 C 90 56 110 56 110 62 L 110 78 Z" className="sb-figure-skin" />
      <ellipse cx="100" cy="40" rx="22" ry="26" className="sb-hair" />
      <ellipse cx="100" cy="60" rx="13" ry="10" className="sb-hair" />
      <path d="M 86 30 C 94 24 106 24 114 30" fill="none" stroke="color-mix(in srgb, var(--brand-hair) 60%, #ffffff)" strokeWidth="1.1" opacity="0.45" />
    </svg>
  );
}

/** the venue door: a plain round-top arch in ivory stone, gold inlay, roses and greenery, warm light inside */
export function ArchArt({ lightRef, className = 'sb-arch', style }: { lightRef?: Ref<SVGPathElement>; className?: string; style?: CSSProperties }) {
  const roses: [number, number, number][] = [
    [88, 66, 13], [70, 82, 11], [104, 52, 10], [56, 102, 12], [44, 124, 10], [40, 150, 11], [36, 176, 9], [122, 44, 9], [62, 128, 8], [214, 330, 11], [232, 318, 9],
  ];
  const leaves: [number, number, number][] = [
    [76, 58, -40], [96, 44, -60], [60, 74, -20], [48, 94, 10], [36, 116, 20], [30, 140, 30], [28, 168, 40], [30, 196, 50], [118, 36, -70], [138, 40, -90], [52, 140, 60], [64, 112, 40], [222, 336, -30], [242, 326, 20], [204, 320, -60],
  ];
  return (
    <svg viewBox="0 0 260 360" className={className} style={style} aria-hidden="true">
      <defs>
        <linearGradient id="sb-stone" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="color-mix(in srgb, var(--brand-stone) 84%, #5a5048)" />
          <stop offset="0.3" stopColor="var(--brand-stone)" />
          <stop offset="1" stopColor="color-mix(in srgb, var(--brand-stone) 80%, #5a5048)" />
        </linearGradient>
        <linearGradient id="sb-door" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="color-mix(in srgb, var(--brand-door-light) 60%, #ffffff)" />
          <stop offset="1" stopColor="var(--brand-door-light)" />
        </linearGradient>
      </defs>
      <path ref={lightRef} d="M 60 360 L 60 140 A 70 70 0 0 1 200 140 L 200 360 Z" fill="url(#sb-door)" className="sb-doorlight" />
      <path d="M 20 360 L 20 130 A 110 110 0 0 1 240 130 L 240 360 L 200 360 L 200 140 A 70 70 0 0 0 60 140 L 60 360 Z" fill="url(#sb-stone)" />
      <path d="M 50 360 L 50 140 A 80 80 0 0 1 210 140 L 210 360" fill="none" className="sb-gold-line" />
      <rect x="14" y="342" width="52" height="18" rx="3" className="sb-stone" />
      <rect x="194" y="342" width="52" height="18" rx="3" className="sb-stone" />
      {leaves.map(([x, y, a], i) => (
        <ellipse key={`l${i}`} cx={x} cy={y} rx="12" ry="5" transform={`rotate(${a} ${x} ${y})`} className="sb-leaf" />
      ))}
      {roses.map(([x, y, r], i) => (
        <g key={`r${i}`}>
          <circle cx={x} cy={y} r={r} className={i % 4 === 3 ? 'sb-bloom-deep' : 'sb-bloom'} />
          <path
            d={`M ${x} ${y} m -${(r * 0.45).toFixed(1)} 0 a ${(r * 0.45).toFixed(1)} ${(r * 0.45).toFixed(1)} 0 1 1 ${(r * 0.9).toFixed(1)} 0 a ${(r * 0.3).toFixed(1)} ${(r * 0.3).toFixed(1)} 0 1 1 -${(r * 0.6).toFixed(1)} 0`}
            fill="none"
            stroke="color-mix(in srgb, var(--brand-bloom-deep) 75%, #000)"
            strokeWidth="1"
            opacity="0.6"
          />
        </g>
      ))}
    </svg>
  );
}

/** a box of design size w x h, scaled (in paint, crisp) to fit its parent */
export function Fit({ w, h, fill = 0.92, children, className = '' }: { w: number; h: number; fill?: number; children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.3);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setK(Math.min((r.width * fill) / w, (r.height * fill) / h));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w, h, fill]);
  return (
    <div ref={box} className={`fit ${className}`}>
      {/* scale first, then move back by half the box (in scaled units), so the box's centre sits on the anchor at any
          scale (translate-then-scale left it off centre by (1 - k) / 2 of its size, P2-16) */}
      <div className="fit-in" style={{ width: w, height: h, transform: `scale(${k.toFixed(4)}) translate(-50%, -50%)` } as CSSProperties}>
        {children}
      </div>
    </div>
  );
}

/** the CSS phone (frame, then the DOM screen) */
export function CssPhone({
  state = 'live',
  screenRef,
  style,
  className = '',
  guest,
  card,
}: {
  state?: 'live' | 'chat' | 'open';
  screenRef?: Ref<HTMLDivElement>;
  style?: CSSProperties;
  className?: string;
  guest?: string;
  card?: CardCopy;
}) {
  return (
    <div className={`sb-phone ${className}`} style={style}>
      <PhoneScreen ref={screenRef} state={state} guest={guest} card={card} />
    </div>
  );
}

/** the hands holding the phone, in the shared 760 x 640 coordinates */
export function HandsWithPhone({ state = 'open', screenRef }: { state?: 'live' | 'chat' | 'open'; screenRef?: Ref<HTMLDivElement> }) {
  const k = HANDS.phoneW / 388;
  return (
    <div className="sb-hands-set">
      <HandsBack />
      <CssPhone state={state} screenRef={screenRef} style={{ transform: `translate(${HANDS.phoneX}px, ${HANDS.phoneY}px) scale(${k.toFixed(4)})` }} />
      <HandsFront />
    </div>
  );
}

/** the arrival at the door (600 x 800): the path of light, the arch, the guest */
export function Arrival() {
  return (
    <div className="sb-arrival">
      <svg viewBox="0 0 600 800" className="sb-svg" aria-hidden="true">
        <ellipse cx="400" cy="690" rx="300" ry="70" className="sb-floor" />
        <path d="M 150 800 C 250 730 410 700 430 648" className="sb-path" strokeWidth="16" />
      </svg>
      <ArchArt className="sb-arch sb-arch--static" />
      <GuestBack className="sb-guest sb-guest--static" />
    </div>
  );
}

/** static tier: the story as four readable panels, no motion */
export function StoryBoards() {
  const { c } = useLang();
  const b = c.story.boards;
  return (
    <ol className="st-boards">
      <li className="st-board">
        <div className="st-art">
          <Fit w={388} h={826} fill={0.86}>
            <CssPhone state="chat" />
          </Fit>
        </div>
        <p className="st-cap">
          <b>1</b>
          {b[0]}
        </p>
      </li>
      <li className="st-board">
        <div className="st-art">
          <Fit w={388} h={826} fill={0.86}>
            <CssPhone state="open" />
          </Fit>
        </div>
        <p className="st-cap">
          <b>2</b>
          {b[1]}
        </p>
      </li>
      <li className="st-board">
        <div className="st-art">
          <Fit w={HANDS.w} h={HANDS.h} fill={0.96}>
            <HandsWithPhone />
          </Fit>
        </div>
        <p className="st-cap">
          <b>3</b>
          {b[2]}
        </p>
      </li>
      <li className="st-board">
        <div className="st-art">
          <Fit w={600} h={800} fill={0.96}>
            <Arrival />
          </Fit>
        </div>
        <p className="st-cap">
          <b>4</b>
          {b[3]}
        </p>
      </li>
    </ol>
  );
}
