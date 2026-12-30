// Real color/texture-discontinuity field segmentation.
//
// Pipeline (documented honestly in the README too):
//   1. light box-blur denoise (crop-row/canopy texture noise is real; we
//      want color DISCONTINUITY between patches, not every leaf edge)
//   2. k-means color quantization down to a small palette (k clusters)
//   3. connected-component labeling on the quantized label grid
//   4. small-region merge (absorb speckle components into their largest
//      touching neighbor so sensor/texture noise doesn't fragment a field)
//   5. Moore-neighbor contour tracing per surviving region -> polygon
//   6. Douglas-Peucker simplification of the traced polygon
//
// No Node builtins are imported here — this file is mirrored verbatim into
// docs/src/ for the browser demo.

import { boxBlur } from './pixelbuffer.js';

function colorDist2(a, b) {
  const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

/** Deterministic xorshift32 PRNG so k-means init/sampling is reproducible. */
function makeRng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

/**
 * k-means color clustering over RGB pixels.
 * @param {{width,height,data}} buf
 * @param {number} k number of clusters (palette size)
 * @param {object} opts { iterations, sampleStride, seed }
 * @returns {{labels: Int32Array, centers: number[][]}} one label per pixel
 */
export function kmeansLabels(buf, k = 6, opts = {}) {
  const { iterations = 8, sampleStride = 2, seed = 42 } = opts;
  const { width: w, height: h, data } = buf;
  const n = w * h;
  const rand = makeRng(seed);

  // Sample a subset of pixels for fast, seeded initialization + fitting.
  const samples = [];
  for (let y = 0; y < h; y += sampleStride) {
    for (let x = 0; x < w; x += sampleStride) {
      const i = (y * w + x) * 4;
      samples.push([data[i], data[i + 1], data[i + 2]]);
    }
  }

  // k-means++-ish seeded init: first center random, rest chosen to spread out.
  const centers = [];
  centers.push(samples[Math.floor(rand() * samples.length)].slice());
  while (centers.length < k) {
    let best = null, bestD = -1;
    // deterministic scan (not a full weighted-random k-means++, but a real
    // farthest-point heuristic — good enough for a handful of flat-color
    // patches and keeps this reproducible without extra RNG draws)
    const stride = Math.max(1, Math.floor(samples.length / 200));
    for (let i = 0; i < samples.length; i += stride) {
      let dmin = Infinity;
      for (const c of centers) dmin = Math.min(dmin, colorDist2(samples[i], c));
      if (dmin > bestD) { bestD = dmin; best = samples[i]; }
    }
    centers.push((best || samples[Math.floor(rand() * samples.length)]).slice());
  }

  for (let iter = 0; iter < iterations; iter++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (const s of samples) {
      let bi = 0, bd = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const d = colorDist2(s, centers[c]);
        if (d < bd) { bd = d; bi = c; }
      }
      sums[bi][0] += s[0]; sums[bi][1] += s[1]; sums[bi][2] += s[2]; sums[bi][3]++;
    }
    for (let c = 0; c < centers.length; c++) {
      if (sums[c][3] > 0) {
        centers[c] = [sums[c][0] / sums[c][3], sums[c][1] / sums[c][3], sums[c][2] / sums[c][3]];
      }
    }
  }

  // Assign every pixel (full resolution) to its nearest final center.
  const labels = new Int32Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const px = [data[i], data[i + 1], data[i + 2]];
      let bi = 0, bd = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const d = colorDist2(px, centers[c]);
        if (d < bd) { bd = d; bi = c; }
      }
      labels[y * w + x] = bi;
    }
  }
  return { labels, centers };
}

/** 4-connected flood fill over a label grid -> array of components. */
export function connectedComponents(labels, width, height) {
  const n = width * height;
  const compId = new Int32Array(n).fill(-1);
  const components = [];
  const stackX = new Int32Array(n);
  const stackY = new Int32Array(n);

  for (let sy = 0; sy < height; sy++) {
    for (let sx = 0; sx < width; sx++) {
      const start = sy * width + sx;
      if (compId[start] !== -1) continue;
      const label = labels[start];
      let sp = 0;
      stackX[sp] = sx; stackY[sp] = sy; sp++;
      compId[start] = components.length;
      let minX = sx, maxX = sx, minY = sy, maxY = sy, count = 0;
      const pixels = [];
      while (sp > 0) {
        sp--;
        const x = stackX[sp], y = stackY[sp];
        const idx = y * width + x;
        count++;
        pixels.push(idx);
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        const neighbors = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
        for (const [nx, ny] of neighbors) {
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const nidx = ny * width + nx;
          if (compId[nidx] !== -1) continue;
          if (labels[nidx] !== label) continue;
          compId[nidx] = components.length;
          stackX[sp] = nx; stackY[sp] = ny; sp++;
        }
      }
      components.push({ label, minX, maxX, minY, maxY, count, pixels });
    }
  }
  return { compId, components };
}

/**
 * Merge components smaller than `minAreaFraction` of the image into whichever
 * neighboring (differently-labeled or same-labeled-but-separate) component
 * shares the most boundary with them. Prevents sensor/texture noise from
 * fragmenting one real field into dozens of speckle regions.
 */
export function mergeSmallComponents(compId, components, width, height, minAreaFraction = 0.01) {
  const totalArea = width * height;
  const minArea = Math.max(4, totalArea * minAreaFraction);
  // Build adjacency + shared-border-length counts between components.
  const parent = components.map((_, i) => i);
  function find(i) { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; }
  function union(a, b) { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; }

  const order = components
    .map((c, i) => ({ i, area: c.count }))
    .sort((a, b) => a.area - b.area);

  for (const { i, area } of order) {
    if (area >= minArea) continue;
    const borderCounts = new Map();
    for (const idx of components[i].pixels) {
      const x = idx % width, y = Math.floor(idx / width);
      const neighbors = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
      for (const [nx, ny] of neighbors) {
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nComp = compId[ny * width + nx];
        if (nComp === i) continue;
        borderCounts.set(nComp, (borderCounts.get(nComp) || 0) + 1);
      }
    }
    let bestComp = -1, bestCount = -1;
    for (const [c, cnt] of borderCounts) {
      if (cnt > bestCount) { bestCount = cnt; bestComp = c; }
    }
    if (bestComp !== -1) union(i, bestComp);
  }

  // Build merged groups keyed by union-find root.
  const groups = new Map();
  for (let i = 0; i < components.length; i++) {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(i);
  }
  const merged = [];
  const indexMap = new Int32Array(components.length);
  for (const [, memberIdxs] of groups) {
    const gi = merged.length;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, count = 0;
    let sumLabel = 0;
    const pixels = [];
    for (const mi of memberIdxs) {
      const c = components[mi];
      minX = Math.min(minX, c.minX); maxX = Math.max(maxX, c.maxX);
      minY = Math.min(minY, c.minY); maxY = Math.max(maxY, c.maxY);
      count += c.count;
      sumLabel += c.label * c.count;
      pixels.push(...c.pixels);
      indexMap[mi] = gi;
    }
    merged.push({ label: Math.round(sumLabel / count), minX, maxX, minY, maxY, count, pixels });
  }
  // remap compId (original component index) to merged group ids, via the
  // union-find root each original component collapsed into.
  const newCompId = new Int32Array(compId.length);
  const rootToGroup = new Map();
  let gi = 0;
  for (const [root] of groups) { rootToGroup.set(root, gi); gi++; }
  for (let i = 0; i < compId.length; i++) {
    newCompId[i] = rootToGroup.get(find(compId[i]));
  }
  return { compId: newCompId, components: merged };
}

/**
 * Moore-neighbor boundary tracing for one connected region (given as a
 * Set/array of pixel indices or a fast lookup fn). Returns an ordered list
 * of {x,y} boundary points (pixel-corner coords) tracing the outer contour.
 */
export function traceContour(maskFn, width, height, startIdx) {
  const sx = startIdx % width, sy = Math.floor(startIdx / width);
  // Find a true boundary starting pixel: leftmost pixel of the topmost row for this region.
  let bx = sx, by = sy;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (maskFn(x, y)) { bx = x; by = y; y = height; break; }
    }
  }
  const dirs = [
    [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1],
  ]; // 8-connected, clockwise starting East
  const points = [];
  let cx = bx, cy = by;
  let startDir = 0;
  const maxSteps = width * height * 4 + 8;
  let steps = 0;
  const first = [cx, cy];
  do {
    points.push({ x: cx + 0.5, y: cy + 0.5 });
    let found = false;
    for (let k = 0; k < 8; k++) {
      const d = (startDir + 5 + k) % 8; // backtrack-based Moore tracing
      const nx = cx + dirs[d][0], ny = cy + dirs[d][1];
      if (nx >= 0 && nx < width && ny >= 0 && ny < height && maskFn(nx, ny)) {
        cx = nx; cy = ny; startDir = d; found = true; break;
      }
    }
    steps++;
    if (!found || steps > maxSteps) break;
  } while (!(cx === first[0] && cy === first[1]) && steps < maxSteps);
  return points;
}

function perpendicularDistance(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len;
}

/** Ramer-Douglas-Peucker polygon simplification. */
export function simplifyPolygon(points, epsilon = 1.5) {
  if (points.length < 3) return points.slice();
  let maxDist = -1, index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpendicularDistance(points[i], points[0], points[points.length - 1]);
    if (d > maxDist) { maxDist = d; index = i; }
  }
  if (maxDist > epsilon) {
    const left = simplifyPolygon(points.slice(0, index + 1), epsilon);
    const right = simplifyPolygon(points.slice(index), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [points[0], points[points.length - 1]];
}

export function polygonArea(points) {
  let a = 0;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    a += points[j].x * points[i].y - points[i].x * points[j].y;
  }
  return Math.abs(a) / 2;
}

/**
 * Full pipeline: segment an aerial RGBA pixel buffer into field patches.
 * @param {{width,height,data}} buf RGBA pixel buffer (file-loaded or canvas ImageData-shaped)
 * @param {object} opts { k, blurRadius, minAreaFraction, simplifyEpsilon, sampleStride, seed }
 * @returns {Array<{id, label, color, pixelArea, areaFraction, bbox, polygon}>}
 */
export function segmentFieldImage(buf, opts = {}) {
  const {
    k = 6,
    blurRadius = 2,
    minAreaFraction = 0.01,
    simplifyEpsilon = 1.5,
    sampleStride = 2,
    seed = 42,
    iterations = 8,
  } = opts;

  const blurred = boxBlur(buf, blurRadius);
  const { labels, centers } = kmeansLabels(blurred, k, { sampleStride, seed, iterations });
  const { compId, components } = connectedComponents(labels, buf.width, buf.height);
  const { compId: mergedCompId, components: merged } = mergeSmallComponents(
    compId, components, buf.width, buf.height, minAreaFraction,
  );

  const totalArea = buf.width * buf.height;
  const regions = [];
  for (let gi = 0; gi < merged.length; gi++) {
    const comp = merged[gi];
    if (comp.count < 4) continue; // drop degenerate slivers after merge
    const maskFn = (x, y) => mergedCompId[y * buf.width + x] === gi;
    const startIdx = comp.pixels[0];
    const raw = traceContour(maskFn, buf.width, buf.height, startIdx);
    const simplified = simplifyPolygon(raw, simplifyEpsilon);
    const center = centers[comp.label] || [128, 128, 128];
    regions.push({
      id: gi,
      label: comp.label,
      color: [Math.round(center[0]), Math.round(center[1]), Math.round(center[2])],
      pixelArea: comp.count,
      areaFraction: comp.count / totalArea,
      bbox: { minX: comp.minX, maxX: comp.maxX, minY: comp.minY, maxY: comp.maxY },
      polygon: simplified,
    });
  }
  return regions.sort((a, b) => b.pixelArea - a.pixelArea);
}
