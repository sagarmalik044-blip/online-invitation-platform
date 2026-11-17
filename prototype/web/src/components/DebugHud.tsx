import { useEffect, useState } from 'react';
import { debugInfo } from '../app/boot';
import { useTier } from '../app/useTier';
import { config } from '../app/i18n';

/** ?debug=1 shows tier, reason, triangles, draw calls, DPR and governor steps. */
export function DebugHud() {
  const { tier, reason } = useTier();
  const [, setN] = useState(0);
  const on = config.features.debugHud && new URLSearchParams(window.location.search).has('debug');
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setN((n) => n + 1), 500);
    return () => window.clearInterval(id);
  }, [on]);
  if (!on) return null;
  const lines = [`tier ${tier} (${reason})`, ...Object.entries(debugInfo).map(([k, v]) => `${k} ${v}`)];
  return (
    <div className="debug-hud" aria-hidden="true">
      {lines.join('\n')}
    </div>
  );
}
