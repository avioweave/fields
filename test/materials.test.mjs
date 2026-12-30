import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MATERIAL_CATALOG, SEASONAL_VARIANTS, pickMaterialForPatch,
} from '../src/materials.js';

const REPO_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

test('MATERIAL_CATALOG has a real small representative set, not the full drop', () => {
  // Representative sample per the org size budget: a handful, not all 60+
  // crop/surface combinations in the raw Taildrop drop.
  assert.ok(MATERIAL_CATALOG.length >= 3 && MATERIAL_CATALOG.length <= 8);
  const ids = MATERIAL_CATALOG.map((m) => m.id);
  assert.strictEqual(new Set(ids).size, ids.length, 'catalog ids must be unique');
});

test('every catalog entry has baseColor, normalGL and orm map paths', () => {
  for (const m of MATERIAL_CATALOG) {
    assert.strictEqual(typeof m.id, 'string');
    assert.strictEqual(typeof m.label, 'string');
    for (const key of ['baseColor', 'normalGL', 'orm']) {
      assert.strictEqual(typeof m[key], 'string', `${m.id}.${key} should be a path string`);
      assert.ok(m[key].startsWith('assets/'), `${m.id}.${key} should live under assets/`);
    }
  }
});

test('every referenced material file actually exists in the repo (assets/ AND docs/assets/)', () => {
  for (const m of MATERIAL_CATALOG) {
    for (const key of ['baseColor', 'normalGL', 'orm']) {
      const rel = m[key];
      assert.ok(
        fs.existsSync(path.join(REPO_ROOT, rel)),
        `${rel} missing from repo root (assets/)`,
      );
      assert.ok(
        fs.existsSync(path.join(REPO_ROOT, 'docs', rel)),
        `${rel} missing from docs/ mirror (so the live demo would 404)`,
      );
    }
  }
});

test('every committed material/seasonal file stays under the ~500KB-per-file budget', () => {
  const MAX_BYTES = 500 * 1024;
  const checked = [];
  for (const m of MATERIAL_CATALOG) {
    for (const key of ['baseColor', 'normalGL', 'orm']) checked.push(m[key]);
  }
  for (const variants of Object.values(SEASONAL_VARIANTS)) {
    for (const v of variants) checked.push(v.baseColor);
  }
  for (const rel of checked) {
    const size = fs.statSync(path.join(REPO_ROOT, rel)).size;
    assert.ok(size < MAX_BYTES, `${rel} is ${size} bytes, over the ${MAX_BYTES}-byte budget`);
  }
});

test('total committed material+seasonal footprint stays well under the 50MB org budget', () => {
  const checked = [];
  for (const m of MATERIAL_CATALOG) {
    for (const key of ['baseColor', 'normalGL', 'orm']) checked.push(m[key]);
  }
  for (const variants of Object.values(SEASONAL_VARIANTS)) {
    for (const v of variants) checked.push(v.baseColor);
  }
  let total = 0;
  for (const rel of checked) total += fs.statSync(path.join(REPO_ROOT, rel)).size;
  assert.ok(total < 20 * 1024 * 1024, `assets/ footprint is ${total} bytes, expected well under 20MB`);
});

test('SEASONAL_VARIANTS only covers crops that also exist in MATERIAL_CATALOG', () => {
  const catalogIds = new Set(MATERIAL_CATALOG.map((m) => m.id));
  for (const cropId of Object.keys(SEASONAL_VARIANTS)) {
    assert.ok(catalogIds.has(cropId), `${cropId} has seasonal variants but no base catalog entry`);
  }
});

test('pickMaterialForPatch is deterministic and returns a real catalog entry', () => {
  for (let id = 0; id < 20; id += 1) {
    const a = pickMaterialForPatch(id);
    const b = pickMaterialForPatch(id);
    assert.strictEqual(a, b, 'same patch id must always map to the same material');
    assert.ok(MATERIAL_CATALOG.includes(a));
  }
});

test('pickMaterialForPatch varies across sequential patch ids (breaks up one solid field)', () => {
  const seen = new Set();
  for (let id = 0; id < MATERIAL_CATALOG.length; id += 1) {
    seen.add(pickMaterialForPatch(id).id);
  }
  // Across one full cycle of ids, every catalog material should appear at
  // least once -- the core "real variety, not one solid field" intent.
  assert.strictEqual(seen.size, MATERIAL_CATALOG.length);
  // And immediate neighbors (sequential patch ids) must not repeat the
  // same material back-to-back.
  for (let id = 0; id < MATERIAL_CATALOG.length - 1; id += 1) {
    assert.notStrictEqual(pickMaterialForPatch(id).id, pickMaterialForPatch(id + 1).id);
  }
});
