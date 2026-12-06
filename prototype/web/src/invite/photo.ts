/**
 * Makes a photo smaller on the device before it is kept (FR-CUST-06, FR-MED-03 in the prototype): the longest side at
 * most `maxPx`, re-encoded as JPEG, so no camera original (and none of its location data) is kept. Null when the
 * file is not a picture. In the product the server re-encodes and scans every photo at upload (FR-MED-09, FR-MED-11).
 */
export async function shrinkPhoto(file: File, maxPx: number, quality: number): Promise<string | null> {
  if (!file.type.startsWith('image/')) return null;
  try {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, maxPx / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s);
    c.height = Math.round(bmp.height * s);
    const x = c.getContext('2d');
    if (!x) return null;
    x.imageSmoothingQuality = 'high';
    x.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return c.toDataURL('image/jpeg', quality);
  } catch {
    return null;
  }
}
