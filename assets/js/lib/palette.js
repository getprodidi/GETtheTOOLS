// The colors that dominate a picture, found with a median-cut quantization. Pure, usable in Node.

/**
 * `rgba` is pixel data from canvas getImageData. Returns up to `count` colors as
 * { r, g, b, share }, most common first. Translucent pixels are ignored.
 */
export function extractPalette(rgba, count = 6) {
  const pixels = [];
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] > 127) pixels.push([rgba[i], rgba[i + 1], rgba[i + 2]]);
  }
  if (!pixels.length) return [];

  let buckets = [pixels];
  while (buckets.length < count) {
    // Split the bucket with the widest color range, along that range's channel, at its median.
    let best = -1;
    let bestRange = 0;
    let bestChannel = 0;
    buckets.forEach((bucket, index) => {
      if (bucket.length < 2) return;
      for (let channel = 0; channel < 3; channel += 1) {
        let min = 255;
        let max = 0;
        for (const pixel of bucket) {
          min = Math.min(min, pixel[channel]);
          max = Math.max(max, pixel[channel]);
        }
        if (max - min > bestRange) {
          bestRange = max - min;
          best = index;
          bestChannel = channel;
        }
      }
    });
    if (best < 0 || bestRange < 8) break; // what is left is already uniform
    const bucket = buckets[best].sort((a, b) => a[bestChannel] - b[bestChannel]);
    const middle = bucket.length >> 1;
    buckets.splice(best, 1, bucket.slice(0, middle), bucket.slice(middle));
  }

  const total = pixels.length;
  return buckets
    .map((bucket) => {
      const sum = [0, 0, 0];
      for (const pixel of bucket) for (let channel = 0; channel < 3; channel += 1) sum[channel] += pixel[channel];
      return { r: Math.round(sum[0] / bucket.length), g: Math.round(sum[1] / bucket.length), b: Math.round(sum[2] / bucket.length), share: bucket.length / total };
    })
    .sort((a, b) => b.share - a.share);
}

export const hexOf = ({ r, g, b }) => `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
