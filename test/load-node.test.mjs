import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeBuffer, fillRect } from '../src/pixelbuffer.js';
import { loadAerialImage, savePngFile, loadPngFile } from '../src/load-node.js';
import { segmentFieldImage } from '../src/segment.js';

test('loadAerialImage accepts a pre-loaded pixel buffer unchanged', () => {
  const buf = makeBuffer(10, 10, [1, 2, 3, 255]);
  const loaded = loadAerialImage(buf);
  assert.equal(loaded, buf);
});

test('loadAerialImage accepts a PNG file path round-tripped through pngjs', () => {
  const buf = makeBuffer(40, 40, [20, 30, 40, 255]);
  fillRect(buf, 0, 0, 20, 40, [200, 210, 220, 255]);
  const tmpFile = path.join(os.tmpdir(), `fields-test-${Date.now()}.png`);
  savePngFile(tmpFile, buf);
  try {
    const loaded = loadAerialImage(tmpFile);
    assert.equal(loaded.width, 40);
    assert.equal(loaded.height, 40);
    const regions = segmentFieldImage(loaded, { k: 2, minAreaFraction: 0.02 });
    assert.equal(regions.length, 2);
  } finally {
    fs.unlinkSync(tmpFile);
  }
});

test('loadPngFile and loadAerialImage(path) produce identical pixel data', () => {
  const buf = makeBuffer(12, 12, [5, 6, 7, 255]);
  const tmpFile = path.join(os.tmpdir(), `fields-test-${Date.now()}-b.png`);
  savePngFile(tmpFile, buf);
  try {
    const a = loadPngFile(tmpFile);
    const b = loadAerialImage(tmpFile);
    assert.deepEqual(Array.from(a.data), Array.from(b.data));
  } finally {
    fs.unlinkSync(tmpFile);
  }
});
