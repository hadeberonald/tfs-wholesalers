// lib/image-transparency.ts  (client-side only)
//
// Checks that an uploaded image really has a transparent background, so a flat JPG - or a PNG with a
// white box around the product - can't be used on the coloured Top Picks cards.

/**
 * true  = the image has real transparency (at least `minShare` of pixels are see-through)
 * false = fully opaque
 * null  = the browser couldn't read the image
 */
export async function hasTransparency(file: File, minShare = 0.01): Promise<boolean | null> {
  // JPEG (and most GIF/BMP) can't carry an alpha channel at all.
  if (!['image/png', 'image/webp', 'image/avif'].includes(file.type)) return false;

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('decode'));
      i.src = url;
    });

    // Downscale: plenty to judge transparency and keeps big photos fast.
    const scale = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);

    const { data } = ctx.getImageData(0, 0, w, h);
    let see = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 250) see++;
    return see / (w * h) >= minShare;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}