/**
 * What the pointer is over inside the 3D scene, written by the stage each frame and read by the custom cursor.
 * Kept in its own tiny module so the cursor never pulls three.js into the main bundle.
 */
export interface StageHover {
  label: '' | 'open' | 'explore';
}

export const stageHover: StageHover = { label: '' };
