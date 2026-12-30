// Minimal environment-agnostic RGBA pixel-buffer helpers.
// No Node builtins here (no `fs`) so this file is safe to import unmodified
// in a browser (the docs/ demo mirrors it verbatim) as well as in Node tests.
//
// A "PixelBuffer" is the plain shape: { width, height, data } where `data`
// is a Uint8ClampedArray/Uint8Array of length width*height*4 (RGBA), the
// same shape returned by `CanvasRenderingContext2D#getImageData`.

/** Build an empty RGBA pixel buffer of given size, optionally filled. */
export function makeBuffer(width, height, fill = [0, 0, 0, 255]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = fill[0];
    data[i * 4 + 1] = fill[1];
    data[i * 4 + 2] = fill[2];
    data[i * 4 + 3] = fill[3] ?? 255;
  }
  return { width, height, data };
}

export function getPixel(buf, x, y) {
  const i = (y * buf.width + x) * 4;
  return [buf.data[i], buf.data[i + 1], buf.data[i + 2], buf.data[i + 3]];
}

export function setPixel(buf, x, y, [r, g, b, a = 255]) {
  const i = (y * buf.width + x) * 4;
  buf.data[i] = r;
  buf.data[i + 1] = g;
  buf.data[i + 2] = b;
  buf.data[i + 3] = a;
}

/** Fill an axis-aligned rect [x0,y0)-[x1,y1) with a flat color. Used by test fixtures. */
export function fillRect(buf, x0, y0, x1, y1, color) {
  for (let y = Math.max(0, y0); y < Math.min(buf.height, y1); y++) {
    for (let x = Math.max(0, x0); x < Math.min(buf.width, x1); x++) setPixel(buf, x, y, color);
  }
}

/** Fill every pixel for which `predicate(x,y)` is true. Used to hand-draw irregular test regions. */
export function fillWhere(buf, predicate, color) {
  for (let y = 0; y < buf.height; y++) {
    for (let x = 0; x < buf.width; x++) {
      if (predicate(x, y)) setPixel(buf, x, y, color);
    }
  }
}

/**
 * Add deterministic per-pixel noise to simulate crop-row/canopy texture
 * (real aerial imagery is never a flat swatch). Seeded so tests are
 * reproducible.
 */
export function addNoise(buf, amplitude = 10, seed = 1) {
  let s = seed >>> 0 || 1;
  const rand = () => {
    // xorshift32 — fast, deterministic, no external RNG dependency.
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
  for (let i = 0; i < buf.width * buf.height; i++) {
    const n = Math.round((rand() - 0.5) * 2 * amplitude);
    for (let c = 0; c < 3; c++) {
      const idx = i * 4 + c;
      buf.data[idx] = Math.max(0, Math.min(255, buf.data[idx] + n));
    }
  }
}

/** Separable box blur (denoise pass) applied to RGB channels, alpha untouched. */
export function boxBlur(buf, radius = 2) {
  if (radius <= 0) return buf;
  const { width: w, height: h, data } = buf;
  const tmp = new Float32Array(w * h * 3);
  const out = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    tmp[i * 3] = data[i * 4];
    tmp[i * 3 + 1] = data[i * 4 + 1];
    tmp[i * 3 + 2] = data[i * 4 + 2];
  }
  const horiz = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let dx = -radius; dx <= radius; dx++) {
        const sx = x + dx;
        if (sx < 0 || sx >= w) continue;
        const si = (y * w + sx) * 3;
        r += tmp[si]; g += tmp[si + 1]; b += tmp[si + 2]; n++;
      }
      const di = (y * w + x) * 3;
      horiz[di] = r / n; horiz[di + 1] = g / n; horiz[di + 2] = b / n;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const sy = y + dy;
        if (sy < 0 || sy >= h) continue;
        const si = (sy * w + x) * 3;
        r += horiz[si]; g += horiz[si + 1]; b += horiz[si + 2]; n++;
      }
      const di = (y * w + x) * 3;
      out[di] = r / n; out[di + 1] = g / n; out[di + 2] = b / n;
    }
  }
  const result = new Uint8ClampedArray(data.length);
  for (let i = 0; i < w * h; i++) {
    result[i * 4] = out[i * 3];
    result[i * 4 + 1] = out[i * 3 + 1];
    result[i * 4 + 2] = out[i * 3 + 2];
    result[i * 4 + 3] = data[i * 4 + 3];
  }
  return { width: w, height: h, data: result };
}
