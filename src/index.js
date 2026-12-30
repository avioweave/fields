// @avioweave/fields public entry point.
export const VERSION = '0.1.0';

export {
  kmeansLabels,
  connectedComponents,
  mergeSmallComponents,
  traceContour,
  simplifyPolygon,
  polygonArea as segmentPolygonArea,
  segmentFieldImage,
} from './segment.js';

export {
  makeBuffer,
  getPixel,
  setPixel,
  fillRect,
  fillWhere,
  addNoise,
  boxBlur,
} from './pixelbuffer.js';

export {
  polygonArea,
  polygonBounds,
  pointInPolygon,
  normalizeParcels,
  polygonIoU,
  scoreParcelAlignment,
  refineWithParcels,
} from './parcels.js';

export {
  MATERIAL_CATALOG,
  SEASONAL_VARIANTS,
  pickMaterialForPatch,
} from './materials.js';

// Node-only (uses `fs`/`pngjs`) — a separate named export path so browser
// bundlers/import maps never have to resolve `node:fs`.
export * as nodeIO from './load-node.js';
