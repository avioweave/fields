// Node-only aerial-image loader (uses `fs` + `pngjs`). Kept OUT of
// segment.js on purpose so the segmentation algorithm itself stays
// environment-agnostic (importable unmodified in a browser demo).
import fs from 'node:fs';
import { PNG } from 'pngjs';

/**
 * Load a PNG file path into the {width,height,data} RGBA pixel-buffer shape
 * segment.js expects (same shape as canvas `getImageData()`).
 * @param {string} filePath
 * @returns {{width:number,height:number,data:Uint8ClampedArray}}
 */
export function loadPngFile(filePath) {
  const buf = fs.readFileSync(filePath);
  const png = PNG.sync.read(buf);
  return { width: png.width, height: png.height, data: Uint8ClampedArray.from(png.data) };
}

/** Write a {width,height,data} RGBA pixel buffer out as a PNG file (test fixtures, demo asset). */
export function savePngFile(filePath, { width, height, data }) {
  const png = new PNG({ width, height });
  png.data = Buffer.from(data);
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

/**
 * Accept either a file path (string) or an already-loaded pixel buffer and
 * return the pixel buffer. This is the "file path OR loaded buffer" input
 * contract required of the segmentation entry point.
 */
export function loadAerialImage(input) {
  if (typeof input === 'string') return loadPngFile(input);
  if (input && typeof input === 'object' && 'width' in input && 'data' in input) return input;
  throw new TypeError('loadAerialImage expects a PNG file path or a {width,height,data} pixel buffer');
}
