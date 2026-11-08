import { createBrandOgImage, OG_SIZE } from '@/lib/og';

export const runtime = 'edge';
export const alt = 'Katha — Every celebration has a story.';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default function Image() {
  return createBrandOgImage();
}
