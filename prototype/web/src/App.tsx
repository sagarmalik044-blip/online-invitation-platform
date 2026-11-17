import { useEffect, useRef } from 'react';
import { Route, Routes } from 'react-router';
import { TransitionProvider } from './components/RouteTransition';
import { Header } from './components/Header';
import { Cursor } from './components/Cursor';
import { Opening } from './components/Opening';
import { DebugHud } from './components/DebugHud';
import { Backdrop } from './components/Backdrop';
import { StageHost } from './components/StageHost';
import { ArtDefs } from './art/Motifs';
import { Home } from './pages/Home';
import { Stub } from './pages/Stub';
import { AVAILABLE, config, useLang } from './app/i18n';
import { useTier } from './app/useTier';
import { setSmoothScroll } from './engine/scroll';
import { markRevealed } from './app/boot';
import { opening } from './app/opening';
import { releaseJourney } from './engine/journey';
import { getTierState, is3D } from './engine/tier';

const prefixes = AVAILABLE.map((l) => (l === config.defaultLanguage ? '' : `/${l}`));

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
    const ctx = c.getContext('2d')!;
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

export function App() {
  const { c } = useLang();
  const { tier, touch, reducedMotion } = useTier();
  const initialTier = useRef(getTierState().tier);

  // Lenis only on 3d-high, fine pointer, no reduced motion (spec §1.2); re-evaluated on tier change
  useEffect(() => {
    setSmoothScroll(config.features.smoothScroll && tier === '3d-high' && !touch && !reducedMotion);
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
        <Routes>
          {prefixes.flatMap((p) => [
            <Route key={`${p}/`} path={`${p}/`} element={<Home />} />,
            <Route key={`${p}/templates`} path={`${p}${config.routes.templates}`} element={<Stub page="templates" />} />,
            <Route key={`${p}/about`} path={`${p}${config.routes.about}`} element={<Stub page="about" />} />,
          ])}
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      <Grain />
      <Cursor />
      {useOpening && <Opening />}
      <DebugHud />
    </TransitionProvider>
  );
}
