import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeParcels, polygonIoU, scoreParcelAlignment, refineWithParcels, polygonArea,
} from '../src/parcels.js';

function rectRing(x0, y0, x1, y1) {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
}

function syntheticParcelCollection() {
  // Three adjacent rectangular parcels along x, with owner PII fields that
  // must be stripped by normalizeParcels().
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        id: 'parcel-A',
        properties: { owner: 'Jane Doe', mailing_address: '123 Farm Rd', acreage: 12 },
        geometry: { type: 'Polygon', coordinates: [rectRing(0, 0, 40, 100)] },
      },
      {
        type: 'Feature',
        id: 'parcel-B',
        properties: { owner_name: 'Bob Roe', phone: '555-1212', acreage: 20 },
        geometry: { type: 'Polygon', coordinates: [rectRing(40, 0, 100, 100)] },
      },
      {
        type: 'Feature',
        id: 'parcel-C',
        properties: { acreage: 8 },
        geometry: { type: 'Polygon', coordinates: [rectRing(100, 0, 120, 100)] },
      },
    ],
  };
}

test('normalizeParcels extracts polygons and strips owner/mailing/phone PII', () => {
  const parcels = normalizeParcels(syntheticParcelCollection());
  assert.equal(parcels.length, 3);
  for (const p of parcels) {
    for (const key of Object.keys(p.properties)) {
      assert.ok(!/owner|mail|address|phone|email/i.test(key), `PII-like key "${key}" leaked through`);
    }
  }
  assert.deepEqual(parcels.find((p) => p.id === 'parcel-A').properties, { acreage: 12 });
  assert.equal(polygonArea(parcels[0].polygon), 40 * 100);
});

test('polygonIoU is ~1 for identical polygons and ~0 for disjoint polygons', () => {
  const a = rectRing(0, 0, 10, 10).map(([x, y]) => ({ x, y }));
  const bIdentical = rectRing(0, 0, 10, 10).map(([x, y]) => ({ x, y }));
  const bDisjoint = rectRing(100, 100, 110, 110).map(([x, y]) => ({ x, y }));
  const bHalfOverlap = rectRing(5, 0, 15, 10).map(([x, y]) => ({ x, y }));

  assert.ok(polygonIoU(a, bIdentical, 64) > 0.95);
  assert.equal(polygonIoU(a, bDisjoint, 64), 0);
  const halfIoU = polygonIoU(a, bHalfOverlap, 64);
  // overlap area 5x10=50, union = 100+100-50=150 -> IoU = 1/3
  assert.ok(Math.abs(halfIoU - 1 / 3) < 0.05, `half-overlap IoU ${halfIoU} not close to 1/3`);
});

test('scoreParcelAlignment picks the best-overlapping parcel per patch', () => {
  const parcels = normalizeParcels(syntheticParcelCollection());
  // One imagery-derived patch that closely matches parcel-B's footprint
  // (slightly off, as a real traced contour would be), one that matches none well.
  const patches = [
    { id: 'patch-1', polygon: rectRing(42, 2, 98, 98).map(([x, y]) => ({ x, y })) },
    { id: 'patch-2', polygon: rectRing(500, 500, 520, 520).map(([x, y]) => ({ x, y })) },
  ];
  const scores = scoreParcelAlignment(patches, parcels, { resolution: 48 });
  const s1 = scores.find((s) => s.patchId === 'patch-1');
  const s2 = scores.find((s) => s.patchId === 'patch-2');
  assert.equal(s1.parcelId, 'parcel-B');
  assert.ok(s1.iou > 0.7, `expected strong IoU for patch-1/parcel-B, got ${s1.iou}`);
  assert.equal(s2.parcelId, null);
  assert.equal(s2.iou, 0);
});

test('refineWithParcels snaps a well-aligned patch to the real parcel boundary', () => {
  const parcels = normalizeParcels(syntheticParcelCollection());
  const patches = [
    // imagery traced this slightly inside the true parcel-A boundary
    { id: 'patch-A', polygon: rectRing(1, 1, 39, 99).map(([x, y]) => ({ x, y })) },
  ];
  const refined = refineWithParcels(patches, parcels, { snapThreshold: 0.5 });
  assert.equal(refined.length, 1);
  assert.equal(refined[0].snapped, true);
  assert.equal(refined[0].matchedParcelId, 'parcel-A');
  // Snapped polygon should now be EXACTLY parcel-A's rectangle (0,0)-(40,100).
  assert.equal(polygonArea(refined[0].polygon), 40 * 100);
});

test('refineWithParcels leaves a patch untouched when no parcel aligns well', () => {
  const parcels = normalizeParcels(syntheticParcelCollection());
  const patches = [
    { id: 'patch-far', polygon: rectRing(1000, 1000, 1020, 1020).map(([x, y]) => ({ x, y })) },
  ];
  const refined = refineWithParcels(patches, parcels, { snapThreshold: 0.5 });
  assert.equal(refined[0].snapped, false);
  assert.equal(polygonArea(refined[0].polygon), 20 * 20); // unchanged original
});

test('refineWithParcels is a no-op (never required) when no parcels are supplied', () => {
  const patches = [{ id: 'p', polygon: rectRing(0, 0, 10, 10).map(([x, y]) => ({ x, y })) }];
  const refined = refineWithParcels(patches, []);
  assert.equal(refined[0].snapped, false);
  assert.equal(refined[0].matchedParcelId, null);
  assert.equal(polygonArea(refined[0].polygon), 100);
});
