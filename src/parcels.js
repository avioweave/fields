// Independent parcel-polygon (property-line) input path.
//
// This module is deliberately SEPARATE from segment.js: aerial-imagery
// segmentation works with zero parcel data (the general-purpose primary
// signal per the README), and this module is a secondary, optional
// refinement that can validate/snap imagery-derived patches to real
// property lines WHEN real parcel data is available and licensed for use.
//
// Input shape accepted is GeoJSON-like (Feature / FeatureCollection with
// Polygon/MultiPolygon geometry), the same shape county GIS parcel exports
// take — see the `county-gis-layer-sourcing` skill for real-world sourcing
// notes (often licensing-restricted; this repo does NOT fetch real county
// parcel data, see README TODO).
//
// Privacy: per the org's standing rule, owner name / mailing address fields
// that sometimes ride along in real parcel GeoJSON properties are NEVER
// carried through — normalizeParcels() strips all non-geometry properties
// except an explicit allowlist (id).

const DROPPED_PROPERTY_PATTERN = /owner|name|mail|address|phone|email/i;

/** Shoelace polygon area (works for any simple, non-self-intersecting polygon). */
export function polygonArea(points) {
  let a = 0;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    a += points[j].x * points[i].y - points[i].x * points[j].y;
  }
  return Math.abs(a) / 2;
}

export function polygonBounds(points) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  return { minX, maxX, minY, maxY };
}

/** Ray-casting point-in-polygon test (same algorithm family as avioweave/mazes' src/polygon.js). */
export function pointInPolygon(point, polygon) {
  let inside = false;
  const { x, y } = point;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    const intersects = (yi > y) !== (yj > y) &&
      x < ((xj - xi) * (y - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/**
 * Normalize GeoJSON-like input (Feature, FeatureCollection, or a bare
 * Polygon/MultiPolygon geometry) into a flat array of
 * { id, polygon: [{x,y}...], properties } parcels in the SAME coordinate
 * space the caller's imagery polygons use (this module does no projection —
 * reproject lon/lat to local meters/pixels before calling this if needed).
 */
export function normalizeParcels(geojson) {
  const out = [];
  let nextId = 0;

  function addPolygonRing(ring, properties, id) {
    const polygon = ring.map(([x, y]) => ({ x, y }));
    const safeProps = {};
    for (const [k, v] of Object.entries(properties || {})) {
      if (DROPPED_PROPERTY_PATTERN.test(k)) continue;
      safeProps[k] = v;
    }
    out.push({ id, polygon, properties: safeProps });
  }

  function handleFeature(feature) {
    const id = feature.id ?? feature.properties?.id ?? nextId++;
    const geom = feature.geometry || feature;
    if (geom.type === 'Polygon') {
      addPolygonRing(geom.coordinates[0], feature.properties, id);
    } else if (geom.type === 'MultiPolygon') {
      geom.coordinates.forEach((poly, i) => addPolygonRing(poly[0], feature.properties, `${id}:${i}`));
    }
  }

  if (geojson.type === 'FeatureCollection') {
    for (const f of geojson.features) handleFeature(f);
  } else if (geojson.type === 'Feature') {
    handleFeature(geojson);
  } else if (geojson.type === 'Polygon' || geojson.type === 'MultiPolygon') {
    handleFeature({ type: 'Feature', geometry: geojson, properties: {} });
  } else {
    throw new TypeError(`normalizeParcels: unsupported GeoJSON type "${geojson.type}"`);
  }
  return out;
}

/**
 * Rasterized intersection-over-union between two simple polygons. Works for
 * convex or concave polygons (unlike exact clipping formulas restricted to
 * convex shapes) because we approximate both with a common sample grid —
 * `resolution` controls grid cell count along the longer bbox axis.
 */
export function polygonIoU(polyA, polyB, resolution = 64) {
  const boundsA = polygonBounds(polyA);
  const boundsB = polygonBounds(polyB);
  const minX = Math.min(boundsA.minX, boundsB.minX);
  const maxX = Math.max(boundsA.maxX, boundsB.maxX);
  const minY = Math.min(boundsA.minY, boundsB.minY);
  const maxY = Math.max(boundsA.maxY, boundsB.maxY);
  const w = maxX - minX, h = maxY - minY;
  if (w <= 0 || h <= 0) return 0;
  const cell = Math.max(w, h) / resolution;
  if (cell <= 0) return 0;

  let inA = 0, inB = 0, inBoth = 0;
  for (let y = minY + cell / 2; y < maxY; y += cell) {
    for (let x = minX + cell / 2; x < maxX; x += cell) {
      const pt = { x, y };
      const a = pointInPolygon(pt, polyA);
      const b = pointInPolygon(pt, polyB);
      if (a) inA++;
      if (b) inB++;
      if (a && b) inBoth++;
    }
  }
  const union = inA + inB - inBoth;
  return union === 0 ? 0 : inBoth / union;
}

/**
 * Score every (patch, parcel) pair by IoU and return, per patch, the
 * best-matching parcel (or null if nothing overlaps meaningfully).
 * @param {Array<{id, polygon}>} patches imagery-derived field patches
 * @param {Array<{id, polygon}>} parcels normalized parcel polygons
 * @returns {Array<{patchId, parcelId: *|null, iou: number}>}
 */
export function scoreParcelAlignment(patches, parcels, { resolution = 48 } = {}) {
  return patches.map((patch) => {
    let bestParcel = null, bestIoU = 0;
    for (const parcel of parcels) {
      const iou = polygonIoU(patch.polygon, parcel.polygon, resolution);
      if (iou > bestIoU) { bestIoU = iou; bestParcel = parcel; }
    }
    return { patchId: patch.id, parcelId: bestParcel ? bestParcel.id : null, iou: bestIoU };
  });
}

/**
 * Refine imagery-derived patches using parcel polygons: when a patch aligns
 * well enough with a parcel (IoU >= snapThreshold), REPLACE that patch's
 * polygon with the parcel's real boundary (property lines are usually more
 * geometrically exact than a traced/simplified imagery contour). Patches
 * with no good parcel match are left exactly as the imagery produced them —
 * parcels are a refinement, never a hard requirement.
 * @returns {Array} patches with added { matchedParcelId, iou, snapped }
 */
export function refineWithParcels(patches, parcels, { snapThreshold = 0.45, resolution = 48 } = {}) {
  if (!parcels || parcels.length === 0) {
    return patches.map((p) => ({ ...p, matchedParcelId: null, iou: 0, snapped: false }));
  }
  const scores = scoreParcelAlignment(patches, parcels, { resolution });
  return patches.map((patch, i) => {
    const { parcelId, iou } = scores[i];
    if (parcelId !== null && iou >= snapThreshold) {
      const parcel = parcels.find((p) => p.id === parcelId);
      return { ...patch, polygon: parcel.polygon.slice(), matchedParcelId: parcelId, iou, snapped: true };
    }
    return { ...patch, matchedParcelId: parcelId, iou, snapped: false };
  });
}
