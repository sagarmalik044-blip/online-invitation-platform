import { useEffect, useState, type CSSProperties } from 'react';
import { config } from '../app/i18n';
import { useTier } from '../app/useTier';
import { MotifSvg } from '../art/Motifs';
import { PreviewCardBody } from '../sections/Featured';
import data from '../data/templates.json';
import { CssPhone } from '../sections/StoryBoards';

/**
 * GPU warm-up of the paint effects that first appear later (B15 and P0-02, 2026-11-18). The first time the browser
 * paints an effect, the GPU compiles a program for it: the turned card with its blurred shadow and the gradient-filled
 * motifs of the other pages cost one frame of 120 to 200 ms when a page change mounted them, and the featured list's
 * preview card (soft-light paper, motif) cost 185 ms on the first hover, or at the reveal when it was warmed there.
 * Here each such specimen is painted once, at 1 % opacity, for a few frames from the first load, behind the opening
 * (where the 3D stage compiles its own programs), so the later moments find the programs ready. Specimens use the
 * pages' own classes, so they need the same programs. Config: `gpuWarm`.
 * Since E01 (2026-12-02) the printed card is warmed on every device (the collections row shows it on phones too: a
 * 234 ms first frame there), and a small copy of the celebration scene's 3D layers is painted too (100 to 133 ms when
 * the scene first came into view), and the opened invitation on its CSS phone (the capabilities phone's first frame
 * was 133 to 150 ms on the 2d tier, where the 3D stage's screen warm-up does not run).
 */
export function GpuWarm() {
  const W = config.gpuWarm;
  const { tier } = useTier();
  const three = tier !== 'static';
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
      {card && (
        <div className="gpu-warm-preview">
          <PreviewCardBody it={card} />
        </div>
      )}
      <div className="gpu-warm-phone">
        <CssPhone state="open" />
      </div>
      {three && (
        <div className="gpu-warm-ce">
          <div className="ce-stage">
            <div className="ce-scene">
              <div className="ce-layer ce-back" style={{ '--z': '-600px' } as CSSProperties} />
              <div className="ce-layer ce-orbs" style={{ '--z': '-400px' } as CSSProperties}>
                <span className="ce-orb" style={{ left: '40%', top: '40%', width: 40, height: 40 }} />
              </div>
              <div className="ce-layer ce-petals" style={{ '--z': '-200px' } as CSSProperties}>
                <span className="ce-petal">
                  <svg viewBox="0 0 40 52" width="40" height="52">
                    <path d="M20 2C30 10 38 22 34 36C31 46 24 50 20 50C16 50 9 46 6 36C2 22 10 10 20 2Z" fill="var(--brand-rose)" />
                  </svg>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
