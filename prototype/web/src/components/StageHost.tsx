import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { Stage } from '../stage/Stage';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { addTick } from '../engine/ticker';
import { scrollState } from '../engine/scroll';
import { endCardClip, heroFrameClip, journey } from '../engine/journey';
import { smoothstep } from '../engine/spring';
import { stepDownTier, type Tier } from '../engine/tier';
import { debugInfo, isRevealed, registerBootTask } from '../app/boot';
import { opening, setOpeningReady } from '../app/opening';
import { config, useLang } from '../app/i18n';
import { getThemeId, subscribeTheme } from '../theme/theme';
import { setStageLost } from '../app/stageStatus';
import { warmOverlay } from '../app/phoneScreen';
import { stageRef } from '../app/measure';

/** the screen warm-up may hold the loader at most this long; it then finishes during the beat */
const SCREEN_WARM_MAX_MS = 3000;
/** at the end of the opening the full-screen scene settles into hero one's frame over this time (L-36) */
const HERO_SETTLE = config.journey.heroFrame.settleSec;

/**
 * Mounts the one shared WebGL canvas for the whole site (3D tiers only; the chunk with three.js loads lazily
 * while the opening counter runs). The canvas is fixed behind the content and is never torn down on route
 * changes; it pauses when nothing of it is on screen and when the tab is hidden.
 * The frame behaviour (rounded card at the end of the journey that travels up with the page) is applied here
 * with a compositor transform plus a clip that only changes while the card contracts. Once the card has left, the
 * canvas draws only the thread between the sections (B13): transparent, over the page's colour fields and under
 * its words (`data-mode="ribbon"`); while the journey shows, a black backing keeps it as opaque as before.
 */
export function StageHost({ tier }: { tier: Extract<Tier, '3d-high' | '3d-low'> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const { c, lang } = useLang();
  const theme = useSyncExternalStore(subscribeTheme, getThemeId, getThemeId);
  const cardRef = useRef(c);
  cardRef.current = c;

  useEffect(() => {
    const cv = canvas.current!;
    let cancelled = false;
    let unTick = () => {};
    let lastClip = '';
    let lastY = NaN;
    let lastVis = '';
    let lastMode = '';
    let statT = 0;
    let cleanupExtra = () => {};
    let cancelWarm = () => {};
    const cc = cardRef.current;
    const fontsReady = Promise.all([
      document.fonts.load('640 64px "Bricolage Grotesque Variable"'),
      document.fonts.load('italic 400 64px "Instrument Serif"'),
      lang === 'hi' ? document.fonts.load('600 32px "Noto Sans Devanagari Variable"', 'अ') : Promise.resolve([]),
    ]).catch(() => []);
    const task = Promise.all([import('../stage/Stage'), fontsReady]).then(async ([mod]) => {
      if (cancelled) return;
      const s = new mod.Stage({
        canvas: cv,
        tier,
        word: cc.brand.name,
        splitAt: cc.brand.wordA.length,
        onGovernorStep: (st) => {
          debugInfo.governor = `${st} @${Math.round(performance.now() / 1000)}s`;
          console.info(`[governor] ${st}`);
          if (st === 'tier-low') stepDownTier('3d-low', 'governor');
          if (st === 'tier-2d') stepDownTier('2d', 'governor');
        },
        onLost: (lost) => {
          setStageLost(lost);
          if (lost && s.lossCount > 1) stepDownTier('2d', 'context lost twice');
        },
      });
      stage.current = s;
      stageRef.current = s;
      await s.init();
      if (cancelled) {
        s.dispose();
        return;
      }
      // the story phone's screen is painted once in each of its states while the loader still covers the page and
      // before the opening's visible beat starts (run during the beat, its GPU compiles stalled the gather with frames
      // of 100 to 267 ms, P2-13, 2026-11-18); the stage has measured the size the screen holds at
      if (!isRevealed()) {
        await document.fonts.ready;
        await new Promise<void>((resolve) => {
          const t = window.setTimeout(resolve, SCREEN_WARM_MAX_MS);
          cancelWarm = warmOverlay(() => {
            window.clearTimeout(t);
            resolve();
          });
        });
        if (cancelled) return;
      }
      setOpeningReady();
      // the thread between the page's sections (B13) is measured against the page now and after every layout change
      // (fonts, images, language, the journey's pin, another page); a page without its anchors has no thread
      let measureRaf = 0;
      const measure = () => {
        measureRaf = 0;
        s.measureRibbon(window.innerWidth, window.innerHeight);
      };
      const queueMeasure = () => {
        if (!measureRaf) measureRaf = requestAnimationFrame(measure);
      };
      measure();
      const ro = new ResizeObserver(queueMeasure);
      ro.observe(document.body);
      ScrollTrigger.addEventListener('refresh', queueMeasure);
      const onResize = () => {
        s.setSize(window.innerWidth, window.innerHeight);
        queueMeasure();
      };
      window.addEventListener('resize', onResize);
      const journeyVisible = () => {
        if (opening.phase !== 'done') return true;
        return journey.mounted && journey.coverage > 0.001;
      };
      const onVis = () => s.setActive(!document.hidden && (journeyVisible() || s.ribbonInView(scrollState.y)));
      document.addEventListener('visibilitychange', onVis);
      unTick = addTick((dt, _time, frameMs) => {
        const jv = journeyVisible();
        // once the journey's card has left, the canvas draws only the thread: transparent, unmoved and unclipped
        const rv = !jv && s.ribbonInView(scrollState.y);
        const vis = jv || rv;
        s.setActive(vis && !document.hidden);
        s.setRibbonOnly(rv, scrollState.y);
        const mode = rv ? 'ribbon' : 'journey';
        if (mode !== lastMode) {
          cv.dataset.mode = mode;
          lastMode = mode;
        }
        // frame: travels with the page once the journey unpins; clip only changes while it contracts
        const y = !rv && journey.mounted && opening.phase === 'done' ? journey.offsetY : 0;
        if (y !== lastY) {
          cv.style.transform = y ? `translate3d(0, ${y.toFixed(1)}px, 0)` : '';
          lastY = y;
        }
        // hero one in its frame (L-36): the scene shows through the frame (it settles in at the end of the opening)
        // and the full width rises below hero one; otherwise the card of the journey's end (both bend with the speed)
        let clip = '';
        if (!rv) {
          const settle = opening.phase === 'done' ? 1 : smoothstep(opening.endAt - HERO_SETTLE, opening.endAt, opening.t);
          const heroClip = heroFrameClip(window.innerWidth, window.innerHeight, settle);
          clip = heroClip || (journey.mounted ? endCardClip(window.innerWidth, window.innerHeight) : '');
        }
        if (clip !== lastClip) {
          cv.style.clipPath = clip;
          lastClip = clip;
        }
        const v = vis ? 'visible' : 'hidden';
        if (v !== lastVis) {
          cv.style.visibility = v;
          lastVis = v;
        }
        // the opening on another page: the scene fades away instead of continuing into hero one
        if (opening.phase !== 'done' && !journey.mounted) cv.style.opacity = String(1 - Math.max(0, (opening.t - opening.pushAt) / (opening.endAt - opening.pushAt)));
        else if (cv.style.opacity !== '') cv.style.opacity = '';
        s.update(dt, frameMs);
        statT += dt;
        if (statT > 0.5) {
          statT = 0;
          const st = s.getStats();
          debugInfo.tris = st.triangles;
          debugInfo.maxTris = st.maxTriangles;
          debugInfo.calls = st.calls;
          debugInfo.dpr = st.dpr;
          debugInfo.bloom = st.bloom ? 'on' : 'off';
          debugInfo.frames = st.gov;
        }
      }, 10);
      cleanupExtra = () => {
        window.removeEventListener('resize', onResize);
        document.removeEventListener('visibilitychange', onVis);
        ro.disconnect();
        ScrollTrigger.removeEventListener('refresh', queueMeasure);
        cancelAnimationFrame(measureRaf);
      };
    });
    registerBootTask(task, 4);
    task.catch((e: unknown) => {
      console.warn('[stage] 3D scene failed, falling back to 2d', e);
      setOpeningReady();
      stepDownTier('2d', 'scene failed');
    });
    return () => {
      cancelled = true;
      cancelWarm();
      unTick();
      cleanupExtra();
      stage.current?.dispose();
      stage.current = null;
      stageRef.current = null;
      setStageLost(false);
    };
    // theme and tier rebuild the scene (rare); language only redraws the card
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tier, theme]);

  // language change: the story phone's screen is DOM (it follows the language by itself); only its WebGL copy for
  // the far beats is drawn again
  useEffect(() => {
    const s = stage.current;
    if (!s) return;
    const draw = () => s.refreshScreen();
    if (lang === 'hi') document.fonts.load('600 32px "Noto Sans Devanagari Variable"', 'अ').then(draw, draw);
    else draw();
  }, [lang, c]);

  if (!config.features.journey) return null;
  return <canvas ref={canvas} className="stage-canvas" aria-hidden="true" />;
}
