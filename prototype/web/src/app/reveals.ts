import { useLayoutEffect, type RefObject } from 'react';
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { config } from './i18n';
import { cubicBezier } from '../engine/ease';
import { endAnimations } from './pageLeave';

gsap.registerPlugin(SplitText);

const MC = config.motion.chars;
const ML = config.motion.lines;
const RV = config.motion.reveal;
const charEase = cubicBezier(MC.ease);
const lineEase = cubicBezier(ML.ease);

/**
 * The site's standard section reveals, in the reference's language (config `motion.chars`, `motion.lines`,
 * `motion.reveal`), so every Home section moves the same way. Inside `root`:
 *  - `[data-rv="fade"]`: rises and fades in, in document order, when the section's top reaches `reveal.start`;
 *  - `[data-rv="lines"]`: rises line by line (reference T3);
 *  - `[data-rv="chars"]`: letters rise from their line (reference T2; words in Hindi, whose letters join);
 *  - `[data-rv="rule"]`: a hairline draws from the left;
 *  - `[data-rv="items"]`: the element's children rise one after another when it reaches `reveal.itemStart`.
 * Each reveal plays once. Static tier: nothing moves. A leaving page stops them instead of restoring them.
 * `more` adds a section's own animations to the same context (cleaned up with it).
 */
export function useReveals(root: RefObject<HTMLElement | null>, tier: string, lang: string, more?: (el: HTMLElement) => void) {
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || tier === 'static') return;
    const splits: SplitText[] = [];
    const ctx = gsap.context(() => {
      const fades = el.querySelectorAll('[data-rv="fade"]');
      if (fades.length)
        gsap.from(fades, {
          opacity: 0,
          y: RV.fadeY,
          duration: RV.fadeSec,
          ease: RV.ease,
          stagger: RV.fadeStagger,
          scrollTrigger: { trigger: el, start: RV.start, once: true },
        });
      el.querySelectorAll<HTMLElement>('[data-rv="lines"]').forEach((t) =>
        splits.push(
          SplitText.create(t, {
            type: 'lines',
            linesClass: 'rv-l',
            autoSplit: true,
            // lines keep whole words, so the text reads as written; 'auto' would name the element with an aria-label,
            // which ARIA does not allow on a paragraph or a plain element (axe aria-prohibited-attr, F02)
            aria: 'none',
            onSplit: (self) =>
              gsap.from(self.lines, {
                y: ML.travelPx,
                opacity: 0,
                duration: ML.duration,
                ease: lineEase,
                stagger: ML.stagger,
                scrollTrigger: { trigger: t, start: RV.itemStart, once: true },
              }),
          }),
        ),
      );
      el.querySelectorAll<HTMLElement>('[data-rv="chars"]').forEach((t) => {
        const byChars = lang === 'en';
        splits.push(
          SplitText.create(t, {
            type: byChars ? 'chars,lines' : 'words,lines',
            mask: 'lines',
            charsClass: 'ch',
            wordsClass: 'wd',
            autoSplit: true,
            // letters split apart read as single letters, so the element keeps its words as an aria-label; that is
            // allowed on the headings this is used on (data-rv="chars" goes on headings only)
            aria: 'auto',
            onSplit: (self) =>
              gsap.from(byChars ? self.chars : self.words, {
                yPercent: MC.travelPct,
                rotate: MC.rotateDeg,
                duration: MC.duration,
                ease: charEase,
                stagger: byChars ? MC.stagger : MC.wordStagger,
                scrollTrigger: { trigger: t, start: RV.itemStart, once: true },
              }),
          }),
        );
      });
      el.querySelectorAll<HTMLElement>('[data-rv="rule"]').forEach((t) =>
        gsap.from(t, {
          scaleX: 0,
          transformOrigin: '0% 50%',
          duration: RV.ruleSec,
          ease: RV.ease,
          scrollTrigger: { trigger: t, start: RV.itemStart, once: true },
        }),
      );
      el.querySelectorAll<HTMLElement>('[data-rv="items"]').forEach((t) =>
        gsap.from(t.children, {
          opacity: 0,
          y: RV.itemY,
          duration: RV.itemSec,
          ease: RV.ease,
          stagger: RV.itemStagger,
          scrollTrigger: { trigger: t, start: RV.itemStart, once: true },
        }),
      );
      more?.(el);
    }, el);
    return () => endAnimations(ctx, splits);
    // the section's own animations are rebuilt with the tier and the language
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tier, lang]);
}
