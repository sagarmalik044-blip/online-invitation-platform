import { useEffect, useState } from 'react';
import { config } from '../app/i18n';
import { useTier } from '../app/useTier';
import { MotifSvg } from '../art/Motifs';
import { PreviewCardBody, previewShown } from '../sections/Featured';
import data from '../data/templates.json';

/**
 * GPU warm-up of the paint effects that first appear later (B15 and P0-02, 2026-11-18). The first time the browser
 * paints an effect, the GPU compiles a program for it: the turned card with its blurred shadow and the gradient-filled
 * motifs of the other pages cost one frame of 120 to 200 ms when a page change mounted them, and the featured list's
 * preview card (soft-light paper, motif) cost 185 ms on the first hover, or at the reveal when it was warmed there.
 * Here each such specimen is painted once, at 1 % opacity, for a few frames from the first load, behind the opening
 * (where the 3D stage compiles its own programs), so the later moments find the programs ready. Specimens use the
 * pages' own classes, so they need the same programs. Config: `gpuWarm`.
 */
export function GpuWarm() {
  const W = config.gpuWarm;
  const { tier } = useTier();
  const [on, setOn] = useState(W.enabled);
  useEffect(() => {
    if (!on) return;
    let n = 0;
    let id = 0;
    const step = () => {
      n += 1;
      if (n >= W.frames) setOn(false);
      else id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [on, W.frames]);
  if (!on) return null;
  const card = data.featured[0];
  return (
    <div className="gpu-warm" aria-hidden="true">
      <span className="stub-card">
        <MotifSvg motif="gift" size={190} />
      </span>
      <span className="stub-card">
        <MotifSvg motif="rings" size={190} />
      </span>
      {card && previewShown(tier) && (
        <div className="gpu-warm-preview">
          <PreviewCardBody it={card} />
        </div>
      )}
    </div>
  );
}
