import { useSyncExternalStore } from 'react';
import { getThemeId, heroPairVars, subscribeTheme, surfaceFor } from './theme';

/** The surface a section sits on, following the theme (themes.json `sections`, L-34a). */
export function useSurface(role: string) {
  return useSyncExternalStore(subscribeTheme, () => surfaceFor(role), () => surfaceFor(role));
}

/** Re-renders when the theme changes (for values derived from the theme, such as a hero's pair). */
export function useThemeId() {
  return useSyncExternalStore(subscribeTheme, getThemeId, getThemeId);
}

export { heroPairVars };
