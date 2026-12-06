import type { CSSProperties } from 'react';
import type { ArtKey, Pack } from './model';

/** the art kit's numbers (art-briefs/<template>-prompt.md), shown on a stand-in until the art is in */
const NUMBER: Record<ArtKey, string> = {
  coverWall: '01',
  doors: '02',
  seal: '03',
  heroPalace: '04',
  toran: '05',
  petal: '06',
  parchment: '07',
  jharokha: '08',
  goldFoil: '09',
  portraitFrame: '10',
  scrollRod: '11',
  velvet: '12',
  haldi: '13',
  mehndi: '14',
  sangeet: '15',
  wedding: '16',
  reception: '17',
  courtyard: '18',
  nightPalace: '19',
  peacock: '20',
  divider: '21',
  corner: '22',
  pattern: '23',
};

/** the URL of a piece of the template's art, or null while the art kit is not in */
export const artUrl = (pack: Pack, k: ArtKey): string | null => (pack.art[k] as string | null) ?? null;

/**
 * A framed opening (the jharokha window, the portrait frame) as custom properties: the frame's shape (`--fr-ratio`) and
 * where its hole sits (`--hole-t/r/b/l`, reaching `bleed` percent under the frame's edge), from the template pack.
 */
export function frameVars(f: { ratio: number; hole: { x: number; y: number; w: number; h: number }; bleed: number }): CSSProperties {
  const { x, y, w, h } = f.hole;
  return {
    '--fr-ratio': String(f.ratio),
    '--hole-t': `${y - f.bleed}%`,
    '--hole-r': `${100 - x - w - f.bleed}%`,
    '--hole-b': `${100 - y - h - f.bleed}%`,
    '--hole-l': `${x - f.bleed}%`,
  } as CSSProperties;
}

/**
 * One piece of the template's art. Until the owner's art kit is processed, a drawn stand-in in the template's colours
 * takes its place, with the art kit's number on it (so the page can be built and checked before the art is in).
 * Decorative: the words of the invitation never live in the art. Pictures load when they come near the screen,
 * except `eager` ones (the opening and the hero); a `tile` picture repeats as a background (velvet, pattern).
 */
export function Art({
  pack,
  k,
  className = '',
  style,
  label = true,
  eager = false,
  tile = false,
}: {
  pack: Pack;
  k: ArtKey;
  className?: string;
  style?: CSSProperties;
  label?: boolean;
  eager?: boolean;
  tile?: boolean;
}) {
  const src = artUrl(pack, k);
  if (src && tile) return <div className={`ia ia--${k} ia-tile ${className}`} aria-hidden="true" style={{ backgroundImage: `url("${src}")`, ...style }} />;
  if (src)
    return (
      <img
        className={`ia ia--${k} ${className}`}
        src={src}
        alt=""
        aria-hidden="true"
        decoding="async"
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : 'auto'}
        draggable={false}
        style={style}
      />
    );
  return (
    <div className={`ia ia-ph ia-ph--${k} ${className}`} aria-hidden="true" style={style}>
      {label && <span className="ia-ph-n">{NUMBER[k]}</span>}
    </div>
  );
}
