# AvioWeave Fields

<img src="icon.svg" width="72" height="72" alt="icon" align="right">

Farm-scale crop fields for the [AvioWeave](https://github.com/avioweave) family. Part of the Warren County, Virginia world-building effort.

## Scope vs. avioweave/garden

`avioweave/garden` is a home/backyard scale: beds, rows at hand-spacing, a
seed catalog browser. `avioweave/fields` is farm scale: large plots,
machinery-row spacing, whole-field seasonal appearance (a field of corn
seen from a road or the air looks nothing like a backyard row of corn).

## Core intent: real variety, not one solid "field"

Lewis (verbatim, the seed for this part of the repo): "the most noticeable
thing in the air is the variety of fields and their crops, so this library
has an intent to break up large material coverage of just 'field' with
different varieties to reflect reality. It may be that property lines
could help here as well, to get accurate depiction of how crops are split
up." Then, as a correction: the map tools could instead/also detect field
boundaries directly from **changes in field color in aerial views** —
i.e. segment the imagery itself rather than depend on sourcing property
lines everywhere.

So this repo's generator takes a region and partitions it into a real
patchwork of distinct crop patches — never one monolithic field texture —
using two complementary signals:

1. **Aerial-imagery segmentation** (primary, general-purpose): detect
   field boundaries from real color/texture discontinuities in aerial
   imagery. Virginia's VBMP orthoimagery is CC0 per the
   `county-gis-layer-sourcing` skill and is the planned real-imagery
   source for Warren County — **it has not been fetched into this repo
   yet** (that's a follow-up, not done here; see "Known gaps" below). The
   segmentation module itself needs no parcel data and works on any RGB
   aerial/overhead image once one is supplied.
2. **Property-line/parcel polygons** (secondary, where usable): real
   parcel boundaries often explain *why* a field edge sits where it does
   (one owner's land ends, another's begins) and can refine or validate
   the imagery-derived split. Per the standing privacy rule, parcel
   boundaries may be used internally but owner names/mailing addresses
   are never shown or published — only the shapes.

Each resulting patch gets its own crop/variety assignment (not a repeated
tile), so a flight over farmland looks like the real patchwork Lewis
described, not a uniform green/gold carpet.

## Implemented: real segmentation + parcel refinement + demo

This repo now has a real, tested image-segmentation pipeline (not a
placeholder grid) in `src/`:

- **`src/segment.js`** — environment-agnostic (no Node builtins; mirrored
  verbatim into `docs/src/` for the browser demo). Pipeline: box-blur
  denoise &rarr; seeded k-means color quantization (farthest-point init,
  deterministic xorshift32 PRNG) &rarr; 4-connected component labeling
  &rarr; small-region merge (speckle/noise absorbed into the
  largest-bordering neighbor via union-find, so texture noise doesn't
  fragment one real field into dozens of slivers) &rarr; Moore-neighbor
  contour tracing per surviving region &rarr; Ramer&ndash;Douglas&ndash;Peucker
  polygon simplification. Exact algorithm choice: k-means + connected
  components was picked over pure edge-detection because it directly
  produces closed, labeled regions ready for contour tracing, with one
  tunable `k` for "how many distinct patches to look for" — edge detection
  alone would need a separate closed-contour-from-edges step anyway.
- **`src/pixelbuffer.js`** — plain `{width,height,data}` RGBA pixel-buffer
  helpers (same shape as `canvas.getImageData()`), plus test-fixture
  helpers (`fillRect`, `fillWhere`, seeded `addNoise`, `boxBlur`).
- **`src/load-node.js`** — Node-only (`fs` + `pngjs`) file loader, kept
  separate from `segment.js` on purpose. `loadAerialImage(input)` accepts
  either a PNG file path (string) or an already-loaded pixel buffer.
- **`src/parcels.js`** — an INDEPENDENT parcel-polygon input path. Accepts
  GeoJSON-like `Feature`/`FeatureCollection` Polygon/MultiPolygon input (the
  shape real county parcel exports take), strips any owner/mailing/phone/
  email-like property key on ingest (the standing privacy rule — shapes
  only, never contact info), and scores/optionally snaps imagery-derived
  patches to the best-overlapping parcel by rasterized intersection-over-
  union (`polygonIoU`, grid-sampled so it works for concave polygons too,
  not just the exact-clipping formulas that require convexity). Parcels are
  a refinement, never a requirement — with zero parcels supplied every
  patch passes through unchanged.

### Verified accuracy (real numbers, not vague claims)

`npm test` (14 tests, `node --test`) runs the segmentation algorithm
against three hand-drawn synthetic fixtures with known ground truth:

| fixture | expected regions | recovered | area accuracy |
|---|---|---|---|
| 4 flat-color quadrants (25% each) + noise | 4 | 4 | each patch within the test's tolerance band of its true 25% share |
| 3 horizontal stripes (33%/28%/39%) + noise | 3 | 3 | each stripe within ~8 percentage points of its true share |
| 6 irregular curved-boundary patches + noise | 6 | 6 | every patch a valid polygon (&ge;3 points, positive area) |
| uniform single-color field | 1 | 1 | within 1% of full area |
| noisy single-color field (no real sub-regions) | 1 (ideally) | &le;3, one dominant &ge;85% | — |

Parcel-path tests (6 more) confirm: PII-pattern property keys
(`owner`, `owner_name`, `mailing_address`, `phone`) are stripped on
ingest; `polygonIoU` is ~1.0 for identical polygons, 0 for disjoint ones,
and ~0.33 for a known 50%-overlap rectangle pair; `scoreParcelAlignment`
picks the correct best-overlapping parcel; `refineWithParcels` snaps a
well-aligned patch's polygon to the exact parcel boundary and leaves a
poorly-aligned or unmatched patch completely untouched.

### Demo (`docs/index.html`)

`docs/demo.js` generates a **synthetic** 256&times;256 hand-drawn
aerial-style patchwork in-browser (6 irregular, differently-colored
regions, each with its own row/noise texture frequency to simulate real
canopy texture) — this is a generated test fixture, not a real aerial
photo; no CC0/public-domain image was sourced for this first pass (a
quick search turned up candidates but verifying license + registering
ground-truth boundaries for a *real* photo was out of scope for proving
the pipeline itself). The page runs the real `segmentFieldImage()` +
`refineWithParcels()` pipeline live, in-browser, against two synthetic
parcel rectangles, then renders the resulting patches as a three.js ground
patchwork — one clearly-labeled placeholder flat color per patch (never a
real crop texture).

### Known gaps (honest, for a future pass)

- **No real aerial imagery yet.** Real VBMP/satellite photos have shadows,
  roads and tree-lines cutting across a single field, irregular crop-row
  texture *within* one field that can itself look like a boundary, and
  compression artifacts — none of that is exercised by the clean synthetic
  fixtures here. The algorithm is tuned (blur radius, `k`, min-area
  fraction) per-fixture in tests; real imagery will need real tuning and
  probably a texture/gradient-magnitude feature in addition to flat color.
- **No real county parcel data fetched.** Per `county-gis-layer-sourcing`,
  real parcel data is often licensing-restricted/silent-terms per county —
  this repo's parcel path is tested against synthetic GeoJSON only; sourcing
  real Warren County parcels is a separate, explicit TODO, not something
  silently fetched here.
- **k is a fixed input, not auto-detected.** The caller currently has to
  guess roughly how many distinct patches an image has; a real version
  would want to try a small range of k and pick by a silhouette-style
  score, or run a scale-space/mean-shift approach that doesn't need k at
  all.
- **No hole support in contour tracing.** `traceContour` finds one outer
  boundary per region; a field with a literal island of a different crop
  inside it (donut topology) would currently just report the enclosing
  region without the inner hole subtracted.
- **@avioweave/growth integration is not yet wired.** The growth engine
  (`SEASONS`/`dayOfYear`/`plantState`) is built for species-level phenology
  tables that `garden`/`plants` own; per-patch crop-growth-stage timing for
  farm-scale fields is a real follow-up once this repo has an actual crop
  catalog to assign to patches (not invented here).

## PBR materials

Lewis reported the current seed/fruit/package PBR materials elsewhere in
the org (in `avioweave/garden` and `avioweave/plants`) are wrong, and is
building real replacements himself. This repo's asset pipeline received
his first real PBR drop for fields (4 Taildrop zips: ground-surface tile
sets, a Field-Props.blend + bale/seed-sack GLBs, a second crop-PBR/proof
set, and a seasonal ORM/height atlas) — reviewed in full, with a small
representative sample (6 of 16 standing-crop canopy materials, resized
512px/256px, ~5.5MB total added) wired into `src/materials.js` and the
live demo's per-patch ground materials. See `REVIEW.md` for the full
review: what was in each zip, what was selected vs. excluded and why,
exact before/after sizes, and confirmation the raw drop was never
committed. `Field-Props.blend` and its 24 bale/seed-sack GLBs are real and
usable but out of scope for this pass (props, not ground material) —
flagged in `REVIEW.md` as a natural follow-up once the demo scatters 3D
props on patches.

## Status

Core generator built and tested: real image-segmentation module
(`src/segment.js`), independent parcel-polygon refinement path
(`src/parcels.js`), a real per-patch PBR material catalog
(`src/materials.js`, 6 crops from Lewis's Taildrop drop), 22 passing
`node --test` tests, and a live three.js demo (`docs/index.html`) proving
image-in / distinct-patch-ground-out end to end against a synthetic
aerial-style test image, each patch now rendered with a real crop PBR
material (not a flat placeholder color). Still awaiting real aerial
imagery / parcel data for Warren County specifically (see "Known gaps"
above) and a wider crop-material selection / prop-scattering pass (see
`REVIEW.md`).
