import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBuffer, fillRect, addNoise } from '../src/pixelbuffer.js';
import { segmentFieldImage, polygonArea } from '../src/segment.js';

// --- Synthetic test fixture 1: 2x2 grid, four flat-color quadrants -------
function fourQuadrantImage(size = 120, noiseAmp = 8) {
  const buf = makeBuffer(size, size, [0, 0, 0, 255]);
  const half = size / 2;
  fillRect(buf, 0, 0, half, half, [60, 140, 60, 255]);      // corn (greenish)
  fillRect(buf, half, 0, size, half, [210, 190, 70, 255]);  // wheat (gold)
  fillRect(buf, 0, half, half, size, [120, 80, 40, 255]);   // bare soil (brown)
  fillRect(buf, half, half, size, size, [40, 90, 150, 255]); // (blue, arbitrary 4th crop)
  addNoise(buf, noiseAmp, 7);
  return buf;
}

test('segmentFieldImage recovers 4 regions from a hand-drawn quadrant image', () => {
  const buf = fourQuadrantImage();
  const regions = segmentFieldImage(buf, { k: 4, blurRadius: 2, minAreaFraction: 0.02, simplifyEpsilon: 1.5 });
  assert.equal(regions.length, 4, `expected 4 regions, got ${regions.length}`);
  const total = buf.width * buf.height;
  const fractions = regions.map((r) => r.areaFraction).sort((a, b) => a - b);
  // Each quadrant is exactly 25% of the image; allow generous tolerance for
  // blur/boundary-pixel effects at the quadrant seams.
  for (const f of fractions) {
    assert.ok(f > 0.18 && f < 0.32, `region area fraction ${f} not close to 0.25`);
  }
  // Each region's traced+simplified polygon area should roughly match its pixel count.
  for (const r of regions) {
    const pArea = polygonArea(r.polygon);
    const ratio = pArea / r.pixelArea;
    assert.ok(ratio > 0.6 && ratio < 1.5, `polygon area ${pArea} vs pixel area ${r.pixelArea} (ratio ${ratio})`);
  }
  void total;
});

// --- Synthetic test fixture 2: 3 horizontal stripes (different widths) ---
function threeStripeImage(width = 150, height = 90, noiseAmp = 6) {
  const buf = makeBuffer(width, height, [0, 0, 0, 255]);
  fillRect(buf, 0, 0, width, 30, [90, 160, 70, 255]);
  fillRect(buf, 0, 30, width, 55, [200, 170, 40, 255]);
  fillRect(buf, 0, 55, width, height, [60, 60, 180, 255]);
  addNoise(buf, noiseAmp, 11);
  return buf;
}

test('segmentFieldImage recovers 3 regions from a hand-drawn stripe image', () => {
  const buf = threeStripeImage();
  const regions = segmentFieldImage(buf, { k: 3, blurRadius: 2, minAreaFraction: 0.03, simplifyEpsilon: 1.5 });
  assert.equal(regions.length, 3, `expected 3 regions, got ${regions.length}`);
  const expectedFractions = [30 / 90, 25 / 90, 35 / 90].sort((a, b) => a - b);
  const actualFractions = regions.map((r) => r.areaFraction).sort((a, b) => a - b);
  for (let i = 0; i < 3; i++) {
    assert.ok(
      Math.abs(actualFractions[i] - expectedFractions[i]) < 0.08,
      `stripe ${i} fraction ${actualFractions[i]} vs expected ${expectedFractions[i]}`,
    );
  }
});

// --- Synthetic test fixture 3: 6 irregular patches (patchwork, not grid) -
function sixPatchImage(size = 160, noiseAmp = 10) {
  const buf = makeBuffer(size, size, [0, 0, 0, 255]);
  const colors = [
    [70, 150, 60, 255], [210, 195, 60, 255], [130, 90, 50, 255],
    [50, 110, 160, 255], [180, 120, 190, 255], [90, 190, 190, 255],
  ];
  // Irregular diagonal-ish partition via predicate bands so edges aren't axis-aligned rectangles.
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const wobble = Math.sin(u * 9) * 0.03;
      let idx;
      if (v + wobble < 0.33) idx = u < 0.5 ? 0 : 1;
      else if (v + wobble < 0.66) idx = u < 0.33 ? 2 : (u < 0.66 ? 3 : 4);
      else idx = 5;
      const i = (y * size + x) * 4;
      buf.data[i] = colors[idx][0]; buf.data[i + 1] = colors[idx][1];
      buf.data[i + 2] = colors[idx][2]; buf.data[i + 3] = 255;
    }
  }
  addNoise(buf, noiseAmp, 23);
  return buf;
}

test('segmentFieldImage recovers 6 irregular patches from a patchwork image', () => {
  const buf = sixPatchImage();
  const regions = segmentFieldImage(buf, { k: 6, blurRadius: 2, minAreaFraction: 0.015, simplifyEpsilon: 2 });
  assert.equal(regions.length, 6, `expected 6 regions, got ${regions.length}`);
  // Every region should be a real polygon (>=3 points) with positive area.
  for (const r of regions) {
    assert.ok(r.polygon.length >= 3, 'region polygon has at least 3 points');
    assert.ok(polygonArea(r.polygon) > 0, 'region polygon has positive area');
  }
});

test('mergeSmallComponents prevents noise from fragmenting one flat region into many', () => {
  const buf = makeBuffer(80, 80, [100, 150, 80, 255]);
  addNoise(buf, 8, 99); // mild per-pixel noise (texture), no real sub-regions
  const regions = segmentFieldImage(buf, { k: 4, blurRadius: 4, minAreaFraction: 0.03 });
  // A genuinely single-field image quantized into 4 clusters, after denoise
  // blur + small-region merge, should collapse to one clearly dominant
  // region (noise speckle absorbed), not dozens of fragments.
  assert.ok(regions.length <= 3, `expected noise collapse to <=3 regions, got ${regions.length}`);
  assert.ok(regions[0].areaFraction > 0.85, `expected one dominant region, largest was ${regions[0].areaFraction}`);
});

test('segmentFieldImage on a uniform flat field yields exactly 1 region', () => {
  const buf = makeBuffer(60, 60, [80, 160, 90, 255]);
  const regions = segmentFieldImage(buf, { k: 4, blurRadius: 1, minAreaFraction: 0.02 });
  assert.equal(regions.length, 1, `uniform field should segment to exactly 1 region, got ${regions.length}`);
  assert.ok(Math.abs(regions[0].areaFraction - 1) < 0.01);
});
