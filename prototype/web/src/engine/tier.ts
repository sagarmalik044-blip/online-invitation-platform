/**
 * Render tier model (INTERACTION_AND_3D_SPEC §4): 3d-high, 3d-low, 2d, static.
 * - `?tier=3d-high|3d-low|2d|static` overrides detection (for testing).
 * - prefers-reduced-motion gives `static` (live: changing the OS setting re-lays out without reload).
 * - Save-Data, in-app browsers and missing WebGL2 give `2d`.
 * - The runtime governor (governor.ts) may step the tier down; it never steps the tier up.
 * Framework-agnostic: React reads it through useSyncExternalStore.
 */
export type Tier = '3d-high' | '3d-low' | '2d' | 'static';
const TIERS: Tier[] = ['3d-high', '3d-low', '2d', 'static'];

export interface TierState {
  tier: Tier;
  reason: string;
  override: boolean;
  touch: boolean;
  reducedMotion: boolean;
}

const listeners = new Set<() => void>();
let state: TierState;
const CACHE_KEY = 'ih.tier.v1';

function readOverride(): Tier | null {
  try {
    const q = new URLSearchParams(window.location.search).get('tier');
    if (q === 'auto') {
      try {
        sessionStorage.removeItem(CACHE_KEY);
      } catch {
        /* ignore */
      }
      return null;
    }
    return q && (TIERS as string[]).includes(q) ? (q as Tier) : null;
  } catch {
    return null;
  }
}

function isInAppBrowser(ua: string): boolean {
  return /(WhatsApp|Instagram|FBAN|FBAV|FB_IAB|Messenger|Telegram|Line\/|; wv\))/i.test(ua);
}

function probeWebGL(): { ok: boolean; maxTex: number } {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!gl) return { ok: false, maxTex: 0 };
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { ok: true, maxTex };
  } catch {
    return { ok: false, maxTex: 0 };
  }
}

function detect(): TierState {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches;
  const override = readOverride();
  if (override) return { tier: override, reason: 'url override', override: true, touch, reducedMotion };
  if (reducedMotion) return { tier: 'static', reason: 'prefers-reduced-motion', override: false, touch, reducedMotion };
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  if (nav.connection?.saveData) return { tier: '2d', reason: 'save-data', override: false, touch, reducedMotion };
  if (isInAppBrowser(navigator.userAgent)) return { tier: '2d', reason: 'in-app browser', override: false, touch, reducedMotion };

  try {
    const cached = sessionStorage.getItem(CACHE_KEY);
    if (cached && (TIERS as string[]).includes(cached)) {
      return { tier: cached as Tier, reason: 'session cache', override: false, touch, reducedMotion };
    }
  } catch {
    /* storage blocked: detect again */
  }

  const gl = probeWebGL();
  if (!gl.ok) return { tier: '2d', reason: 'no webgl2', override: false, touch, reducedMotion };
  const mem = nav.deviceMemory ?? 4;
  const cores = navigator.hardwareConcurrency ?? 4;
  const tier: Tier = mem >= 6 && cores >= 6 && gl.maxTex >= 4096 ? '3d-high' : mem >= 3 && cores >= 4 ? '3d-low' : '2d';
  try {
    sessionStorage.setItem(CACHE_KEY, tier);
  } catch {
    /* ignore */
  }
  return { tier, reason: `mem ${mem} GB, ${cores} cores, maxTex ${gl.maxTex}`, override: false, touch, reducedMotion };
}

function emit() {
  listeners.forEach((l) => l());
}

export function initTier(): TierState {
  if (state) return state;
  state = detect();
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', () => {
    if (state.override) return;
    state = detect();
    emit();
  });
  return state;
}

export function getTierState(): TierState {
  return state ?? initTier();
}

export function subscribeTier(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Step down only (governor, context loss, scene failure). */
export function stepDownTier(to: Tier, reason: string) {
  const cur = getTierState();
  if (TIERS.indexOf(to) <= TIERS.indexOf(cur.tier)) return;
  // Runtime step-downs (governor, context loss) last for this page view only; only detection is cached,
  // except a failed scene, which is remembered for the session (spec §4: re-checked when a scene fails).
  state = { ...cur, tier: to, reason };
  if (reason === 'scene failed') {
    try {
      if (!cur.override) sessionStorage.setItem(CACHE_KEY, to);
    } catch {
      /* ignore */
    }
  }
  console.info(`[tier] stepped down to ${to} (${reason})`);
  emit();
}

export const is3D = (t: Tier) => t === '3d-high' || t === '3d-low';
