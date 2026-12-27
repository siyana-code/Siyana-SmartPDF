/**
 * Turns a scan into one bit per pixel, as zlib data with PNG row filters.
 * Each pixel is compared with the average around it, so shadows and tinted paper become white.
 */
export async function toBlackAndWhite({ data, width, height }: ImageData, dpi: number): Promise<Uint8Array> {
  const grey = new Uint8Array(width * height);
  for (let i = 0; i < grey.length; i++) {
    grey[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
  }
  const stride = width + 1;
  const sums = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += grey[y * width + x];
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + row;
    }
  }

  const radius = Math.round(dpi / 8);
  const rowBytes = Math.ceil(width / 8);
  const bits = new Uint8Array(rowBytes * height);
  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - radius);
    const bottom = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const left = Math.max(0, x - radius);
      const right = Math.min(width, x + radius + 1);
      const sum = sums[bottom * stride + right] - sums[top * stride + right]
        - sums[bottom * stride + left] + sums[top * stride + left];
      const average = sum / ((right - left) * (bottom - top));
      if (grey[y * width + x] > average * 0.82) bits[y * rowBytes + (x >> 3)] |= 128 >> (x & 7);
    }
  }

  // PNG filter 2 stores each row as its difference from the row above.
  const plain = new Uint8Array((rowBytes + 1) * height);
  const up = new Uint8Array(plain.length);
  for (let y = 0; y < height; y++) {
    const out = y * (rowBytes + 1);
    up[out] = 2;
    for (let i = 0; i < rowBytes; i++) {
      const value = bits[y * rowBytes + i];
      plain[out + 1 + i] = value;
      up[out + 1 + i] = value - (y > 0 ? bits[(y - 1) * rowBytes + i] : 0);
    }
  }
  const [a, b] = await Promise.all([deflate(plain), deflate(up)]);
  return a.length <= b.length ? a : b;
}

async function deflate(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
