import { lazy, Suspense, useEffect, useRef } from 'react';
import { pageLeave } from './app/pageLeave';
import { Route, Routes } from 'react-router';
import { TransitionProvider, useTransition } from './components/RouteTransition';
import { Header } from './components/Header';
import { Opening } from './components/Opening';
import { Backdrop } from './components/Backdrop';
import { StageHost } from './components/StageHost';
import { ScrollIndicator } from './components/ScrollIndicator';
import { GpuWarm } from './components/GpuWarm';
import { ArtDefs } from './art/Motifs';
import { Home } from './pages/Home';
import { loadMarket } from './pages/market/load';
import { loadSite } from './pages/site/load';
import { AVAILABLE, config, useLang } from './app/i18n';
import { useTier } from './app/useTier';
import { scrollModeFor, setSmoothScroll } from './engine/scroll';
import { markRevealed } from './app/boot';
import { opening } from './app/opening';
import { releaseJourney } from './engine/journey';
import { getTierState, is3D } from './engine/tier';
import { applyMotionVars } from './engine/motionVars';

const prefixes = AVAILABLE.map((l) => (l === config.defaultLanguage ? '' : `/${l}`));

// a feature that is switched off (the custom cursor, config `features.customCursor`) or only for review (the ?debug
// HUD) is loaded only when it is used, which keeps the homepage's first-load JavaScript inside its budget
// (FRONTEND_ARCHITECTURE §8, 2026-12-02)
const Cursor = lazy(() => import('./components/Cursor').then((m) => ({ default: m.Cursor })));
// the templates marketplace and template pages are their own chunk (E02; `pages/market/load.ts`)
const Templates = lazy(() => loadMarket().then((m) => ({ default: m.Templates })));
const TemplateDetail = lazy(() => loadMarket().then((m) => ({ default: m.TemplateDetailRoute })));
// the site's further pages (E03 to E07) are one more chunk (`pages/site/load.ts`)
const About = lazy(() => loadSite().then((m) => ({ default: m.About })));
const HowItWorks = lazy(() => loadSite().then((m) => ({ default: m.HowItWorksPage })));
const Playground = lazy(() => loadSite().then((m) => ({ default: m.Playground })));
const Pricing = lazy(() => loadSite().then((m) => ({ default: m.Pricing })));
const FaqPage = lazy(() => loadSite().then((m) => ({ default: m.FaqPage })));
const Contact = lazy(() => loadSite().then((m) => ({ default: m.Contact })));
const Start = lazy(() => loadSite().then((m) => ({ default: m.Start })));
const Partners = lazy(() => loadSite().then((m) => ({ default: m.Partners })));
const Occasions = lazy(() => loadSite().then((m) => ({ default: m.OccasionsIndex })));
const Occasion = lazy(() => loadSite().then((m) => ({ default: m.OccasionRoute })));
const Referral = lazy(() => loadSite().then((m) => ({ default: m.Referral })));
const R = config.routes;
const DebugHud = lazy(() => import('./components/DebugHud').then((m) => ({ default: m.DebugHud })));
const debugOn = config.features.debugHud && new URLSearchParams(window.location.search).has('debug');

// CSS-driven timings from the config (list hover)
applyMotionVars();

// decided once per page load: the opening plays on the first load only
const useOpening = config.features.opening;
if (!useOpening) {
  opening.phase = 'done';
  releaseJourney();
  markRevealed();
}

/** Static film grain tile, drawn once (a premium paper feel on every surface; no animation). */
function Grain() {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!config.features.grain) return;
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    // a CPU canvas: toDataURL on a GPU-backed canvas reads the surface back and stalled the cold load for 424 to
    // 636 ms under the opening's counter (QA-42); the tile is the same either way
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    const img = ctx.createImageData(160, 160);
    let s = 99;
    for (let i = 0; i < img.data.length; i += 4) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const v = s >>> 24;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    el.current?.style.setProperty('background-image', `url(${c.toDataURL('image/png')})`);
  }, []);
  if (!config.features.grain) return null;
  return <div ref={el} className="grain" aria-hidden="true" />;
}

/** The pages, rendered for the location on screen: it follows the address only under the page-change cover. */
function PageRoutes() {
  const { location, blank } = useTransition();
  // after the commit that removed the old page (the blank one, or the swap itself when React merged the two updates)
  // its cleanups have all run, layout ones while it was removed and passive ones just before this effect
  useEffect(() => {
    pageLeave.active = false;
  }, [blank, location]);
  // one frame without a page, under the page-change cover (the old page leaves before the new one mounts)
  if (blank) return null;
  // a page that loads on demand renders nothing until its chunk is in (a page change waits for it under its cover)
  return (
    <Suspense fallback={null}>
      <Routes location={location ?? undefined}>
        {prefixes.flatMap((p) => [
          <Route key={`${p}/`} path={`${p}/`} element={<Home />} />,
          <Route key={`${p}/templates`} path={`${p}${R.templates}`} element={<Templates />} />,
          <Route key={`${p}/templates/:slug`} path={`${p}${R.templates}/:slug`} element={<TemplateDetail />} />,
          <Route key={`${p}/about`} path={`${p}${R.about}`} element={<About />} />,
          <Route key={`${p}/how`} path={`${p}${R.how}`} element={<HowItWorks />} />,
          <Route key={`${p}/playground`} path={`${p}${R.playground}`} element={<Playground />} />,
          <Route key={`${p}/pricing`} path={`${p}${R.pricing}`} element={<Pricing />} />,
          <Route key={`${p}/faq`} path={`${p}${R.faq}`} element={<FaqPage />} />,
          <Route key={`${p}/contact`} path={`${p}${R.contact}`} element={<Contact />} />,
          <Route key={`${p}/start`} path={`${p}${R.start}`} element={<Start />} />,
          <Route key={`${p}/partners`} path={`${p}${R.partners}`} element={<Partners />} />,
          <Route key={`${p}/occasions`} path={`${p}${R.occasions}`} element={<Occasions />} />,
          <Route key={`${p}/occasions/:occasion`} path={`${p}${R.occasions}/:occasion`} element={<Occasion />} />,
          // a partner's link: records the click, then opens its page (FR-INF-05)
          <Route key={`${p}/r/:code`} path={`${p}${config.referralPath}/:code`} element={<Referral />} />,
        ])}
        <Route path="*" element={<Home />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  const { c } = useLang();
  const { tier, touch, reducedMotion } = useTier();
  const initialTier = useRef(getTierState().tier);

  // smoothing per the measured reference: wheel on the configured desktop tiers (spec §1.2), touch on 3D-tier
  // phones (owner decision L-33), native everywhere else; re-evaluated on tier change
  useEffect(() => {
    setSmoothScroll(scrollModeFor(tier, touch, reducedMotion));
  }, [tier, touch, reducedMotion]);

  useEffect(() => {
    const h = document.documentElement;
    h.classList.toggle('static-tier', tier === 'static');
    h.dataset.tier = tier;
    h.classList.toggle('tier-3d', is3D(tier));
  }, [tier]);

  void initialTier;
  return (
    <TransitionProvider>
      <ArtDefs />
      <a className="skip-link" href="#main">
        {c.a11y.skip}
      </a>
      <Backdrop />
      {is3D(tier) && config.features.journey && <StageHost key={tier} tier={tier as '3d-high' | '3d-low'} />}
      <Header />
      <main id="main" tabIndex={-1}>
        <PageRoutes />
      </main>
      <Grain />
      <GpuWarm />
      <ScrollIndicator />
      {config.features.customCursor && (
        <Suspense fallback={null}>
          <Cursor />
        </Suspense>
      )}
      {useOpening && <Opening />}
      {debugOn && (
        <Suspense fallback={null}>
          <DebugHud />
        </Suspense>
      )}
    </TransitionProvider>
  );
}
