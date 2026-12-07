import { reducedMotion } from '../model';

/**
 * Whether this browser should get the 3D layer (B9): WebGL2, no reduced motion (nor the demo's `?still=1`), no data
 * saver. Checked before anything of three.js is fetched, so a phone that cannot use it downloads nothing for it.
 */
export function canLayer3D(): boolean {
  if (reducedMotion()) return false;
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return false;
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}
