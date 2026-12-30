// Real per-patch PBR material catalog for AvioWeave Fields.
//
// Sourced from Lewis's Taildrop PBR drop (AvioWeave-Field-Surfaces.zip,
// `maps/skin_<crop>/`): real baseColor/normalGL/ORM texture sets for
// standing-crop ground canopy, resized from 1024px to 512px and
// recompressed to fit the org's web-demo size budget. See REVIEW.md for
// the full review of what was included/excluded and why.
//
// Paths are relative to the repo root AND work unmodified from `docs/`
// (the browser demo's published root) because the same resized files are
// mirrored into `docs/assets/` alongside the repo-root `assets/` copy —
// one relative string, two identical trees.
//
// Map conventions (matches the source drop, kept verbatim):
// - baseColor: sRGB color map (JPEG, color data).
// - normalGL: OpenGL-convention (+Y) tangent-space normal map (PNG).
// - orm: combined Occlusion(R) / Roughness(G) / Metalness(B) map (PNG).
//   All field-crop canopy is treated as fully non-metallic (B channel is
//   flat near 0 in the source maps); three.js samples R/G/B independently
//   so one texture can feed aoMap, roughnessMap and metalnessMap at once.

export const MATERIAL_CATALOG = [
  {
    id: 'field_corn',
    label: 'Field corn',
    crop: 'field_corn',
    baseColor: 'assets/materials/field_corn/baseColor.jpg',
    normalGL: 'assets/materials/field_corn/normalGL.png',
    orm: 'assets/materials/field_corn/orm.png',
  },
  {
    id: 'soybean',
    label: 'Soybean',
    crop: 'soybean',
    baseColor: 'assets/materials/soybean/baseColor.jpg',
    normalGL: 'assets/materials/soybean/normalGL.png',
    orm: 'assets/materials/soybean/orm.png',
  },
  {
    id: 'winter_wheat',
    label: 'Winter wheat',
    crop: 'winter_wheat',
    baseColor: 'assets/materials/winter_wheat/baseColor.jpg',
    normalGL: 'assets/materials/winter_wheat/normalGL.png',
    orm: 'assets/materials/winter_wheat/orm.png',
  },
  {
    id: 'alfalfa',
    label: 'Alfalfa (hay)',
    crop: 'alfalfa',
    baseColor: 'assets/materials/alfalfa/baseColor.jpg',
    normalGL: 'assets/materials/alfalfa/normalGL.png',
    orm: 'assets/materials/alfalfa/orm.png',
  },
  {
    id: 'tall_fescue',
    label: 'Tall fescue (pasture)',
    crop: 'tall_fescue',
    baseColor: 'assets/materials/tall_fescue/baseColor.jpg',
    normalGL: 'assets/materials/tall_fescue/normalGL.png',
    orm: 'assets/materials/tall_fescue/orm.png',
  },
  {
    id: 'crimson_clover',
    label: 'Crimson clover (cover crop)',
    crop: 'crimson_clover',
    baseColor: 'assets/materials/crimson_clover/baseColor.jpg',
    normalGL: 'assets/materials/crimson_clover/normalGL.png',
    orm: 'assets/materials/crimson_clover/orm.png',
  },
];

// Winter wheat seasonal baseColor-only variants (Field-Seasons drop),
// illustrating the same crop/patch looking meaningfully different across
// the year (green canopy in February vs. golden/cut in August). Color-only
// (no normal/ORM) — a lightweight seasonal overlay, not a second full PBR
// material set.
export const SEASONAL_VARIANTS = {
  winter_wheat: [
    { month: 'february', number: 2, baseColor: 'assets/seasons/winter_wheat/february.jpg' },
    { month: 'august', number: 8, baseColor: 'assets/seasons/winter_wheat/august.jpg' },
  ],
};

/**
 * Deterministically assign a catalog material to a patch so that adjacent
 * patches tend to differ (break up "one solid field" the way Lewis asked
 * for), using the patch id as the base index with a prime-stride offset
 * instead of plain modulo, so sequential ids don't just cycle in order.
 * @param {number} patchId
 * @returns {object} one MATERIAL_CATALOG entry
 */
export function pickMaterialForPatch(patchId) {
  const n = MATERIAL_CATALOG.length;
  const idx = ((patchId * 5) + 1) % n;
  return MATERIAL_CATALOG[idx];
}
