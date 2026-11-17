/**
 * Faith-neutral keepsake motifs as SVG (2d tier, static tier, template preview cards): interlocked rings,
 * heart, balloon, gift, key, rose, sparkle and ring box. Colours come from the theme through CSS variables,
 * so the three themes recolour them without new art. Gradients are defined once (<ArtDefs/> in App).
 */
import type { ReactElement } from 'react';

export type Motif = 'rings' | 'heart' | 'balloon' | 'gift' | 'key' | 'rose' | 'sparkle' | 'ringBox';

export function ArtDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="ih-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--brand-gold-hi)' }} />
          <stop offset="0.38" style={{ stopColor: 'var(--brand-gold)' }} />
          <stop offset="0.72" style={{ stopColor: 'var(--brand-gold-deep)' }} />
          <stop offset="1" style={{ stopColor: 'var(--brand-gold)' }} />
        </linearGradient>
        <linearGradient id="ih-gold-v" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--brand-gold-hi)' }} />
          <stop offset="0.5" style={{ stopColor: 'var(--brand-gold)' }} />
          <stop offset="1" style={{ stopColor: 'var(--brand-gold-deep)' }} />
        </linearGradient>
        <linearGradient id="ih-rose" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFE3D8" />
          <stop offset="0.4" style={{ stopColor: 'var(--brand-rose)' }} />
          <stop offset="0.8" stopColor="#A96B5C" />
          <stop offset="1" style={{ stopColor: 'var(--brand-rose)' }} />
        </linearGradient>
        <radialGradient id="ih-pearl" cx="0.35" cy="0.3" r="0.75">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="0.35" style={{ stopColor: 'var(--brand-pearl)' }} />
          <stop offset="0.85" stopColor="#CDBFAF" />
          <stop offset="1" stopColor="#B7A595" />
        </radialGradient>
        <radialGradient id="ih-silver" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="0.4" stopColor="#E3E8F1" />
          <stop offset="0.85" stopColor="#9BA6B9" />
          <stop offset="1" stopColor="#7F8AA0" />
        </radialGradient>
        <linearGradient id="ih-velvet" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7A2448" />
          <stop offset="1" style={{ stopColor: 'var(--brand-wine)' }} />
        </linearGradient>
        <radialGradient id="ih-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style={{ stopColor: 'var(--brand-gold-hi)', stopOpacity: 0.55 }} />
          <stop offset="1" style={{ stopColor: 'var(--brand-gold)', stopOpacity: 0 }} />
        </radialGradient>
      </defs>
    </svg>
  );
}

const Rings = () => (
  <g>
    <ellipse cx="-22" cy="4" rx="46" ry="46" fill="none" stroke="url(#ih-rose)" strokeWidth="11" />
    <ellipse cx="22" cy="-4" rx="46" ry="46" fill="none" stroke="url(#ih-gold)" strokeWidth="12" />
    {/* the rose ring passes over the gold one at the lower crossing: linked, not stacked */}
    <path d="M -6.3 47.2 A 46 46 0 0 0 17 28.4" fill="none" stroke="url(#ih-rose)" strokeWidth="11" />
    <path d="M -6 -47 l 6 -10 l 6 10 l -6 6 Z" fill="url(#ih-pearl)" transform="translate(-16 -6)" />
  </g>
);

const Heart = () => (
  <g>
    <path d="M0 62 C -10 52 -66 22 -66 -14 C -66 -44 -34 -58 0 -30 C 34 -58 66 -44 66 -14 C 66 22 10 52 0 62 Z" fill="url(#ih-rose)" />
    <path d="M -40 -30 C -50 -18 -50 -2 -40 10" fill="none" stroke="#FFF1E8" strokeOpacity="0.7" strokeWidth="5" strokeLinecap="round" />
  </g>
);

const Balloon = () => (
  <g>
    <path d="M0 -78 C 40 -78 56 -44 56 -16 C 56 22 22 46 0 50 C -22 46 -56 22 -56 -16 C -56 -44 -40 -78 0 -78 Z" fill="url(#ih-silver)" />
    <path d="M -6 50 L 6 50 L 0 58 Z" fill="#9BA6B9" />
    <path d="M0 58 C 10 68 -10 78 0 92" fill="none" stroke="url(#ih-gold-v)" strokeWidth="2.5" />
    <ellipse cx="-22" cy="-44" rx="9" ry="16" fill="#FFFFFF" opacity="0.7" transform="rotate(-25 -22 -44)" />
  </g>
);

const Gift = () => (
  <g>
    <rect x="-52" y="-20" width="104" height="78" rx="6" fill="url(#ih-pearl)" />
    <rect x="-58" y="-38" width="116" height="24" rx="5" fill="url(#ih-pearl)" />
    <rect x="-9" y="-38" width="18" height="96" fill="url(#ih-gold)" />
    <path d="M0 -38 C -14 -70 -50 -64 -40 -48 C -34 -40 -14 -40 0 -38 Z" fill="url(#ih-gold)" />
    <path d="M0 -38 C 14 -70 50 -64 40 -48 C 34 -40 14 -40 0 -38 Z" fill="url(#ih-gold)" />
    <circle cx="0" cy="-40" r="8" fill="url(#ih-gold-v)" />
  </g>
);

const Key = () => (
  <g fill="none" stroke="url(#ih-gold)" strokeLinecap="round">
    <circle cx="0" cy="-48" r="26" strokeWidth="11" />
    <circle cx="0" cy="-48" r="11" strokeWidth="4" />
    <path d="M0 -22 V 70" strokeWidth="10" />
    <path d="M0 50 H 22 M0 66 H 16" strokeWidth="9" />
    <path d="M -8 -10 H 8" strokeWidth="6" />
  </g>
);

const Rose = () => (
  <g>
    <path d="M -2 6 C -40 0 -40 -50 -4 -54 C 30 -58 46 -20 22 -4 C 6 6 -14 -6 -6 -20 C 0 -30 18 -24 12 -14" fill="url(#ih-rose)" stroke="#8E5546" strokeOpacity="0.45" strokeWidth="2" />
    <path d="M -34 -16 C -40 10 -18 24 0 22 C 24 22 40 6 36 -18" fill="none" stroke="url(#ih-rose)" strokeWidth="9" strokeLinecap="round" />
    <path d="M0 22 V 84" stroke="url(#ih-gold-v)" strokeWidth="5" />
    <path d="M0 54 C 16 40 34 44 40 50 C 28 60 14 62 0 54 Z" fill="url(#ih-gold)" />
  </g>
);

const Sparkle = () => (
  <g>
    <circle r="62" fill="url(#ih-glow)" />
    <path d="M0 -70 C 6 -20 20 -6 70 0 C 20 6 6 20 0 70 C -6 20 -20 6 -70 0 C -20 -6 -6 -20 0 -70 Z" fill="url(#ih-gold)" />
    <path d="M44 -52 C 46 -42 50 -40 58 -38 C 50 -36 46 -34 44 -24 C 42 -34 38 -36 30 -38 C 38 -40 42 -42 44 -52 Z" fill="url(#ih-gold-v)" />
  </g>
);

const RingBox = () => (
  <g>
    <path d="M -56 -6 L 56 -6 L 52 58 L -52 58 Z" fill="url(#ih-velvet)" />
    <path d="M -56 -6 L -50 -64 L 50 -64 L 56 -6 Z" fill="url(#ih-velvet)" opacity="0.85" />
    <rect x="-44" y="-6" width="88" height="14" rx="6" fill="#2A0718" />
    <ellipse cx="0" cy="-10" rx="18" ry="22" fill="none" stroke="url(#ih-gold)" strokeWidth="6" />
    <path d="M0 -44 l 9 9 l -9 9 l -9 -9 Z" fill="url(#ih-pearl)" />
  </g>
);

export const ART: Record<Motif, () => ReactElement> = {
  rings: Rings,
  heart: Heart,
  balloon: Balloon,
  gift: Gift,
  key: Key,
  rose: Rose,
  sparkle: Sparkle,
  ringBox: RingBox,
};

export function MotifSvg({ motif, className, size = 200 }: { motif: Motif; className?: string; size?: number }) {
  const A = ART[motif] ?? Sparkle;
  return (
    <svg className={className} viewBox="-100 -100 200 200" width={size} height={size} aria-hidden="true" focusable="false">
      <A />
    </svg>
  );
}
