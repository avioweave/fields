# REVIEW.md — Lewis's 4-zip Taildrop PBR/field-crop drop

Four raw Taildrop files were reviewed for `avioweave/fields`. Per Lewis's own
framing ("these are raw files to consider as a starting point", "we can't
have a repo that big"), **none of the raw zips or their extracted originals
were ever copied into this repo** — they were extracted to a scratch dir
outside any git repo (`/tmp/field-assets-review/`), reviewed, a small
representative sample was resized into `assets/`, and the scratch extraction
was deleted when this review was done (confirmed at the bottom of this doc).

## 1. `AvioWeave-Field-Surfaces.zip` (406MB, 327 files)

Real tileable PBR ground-texture sets under `maps/<id>/` — one folder per
material, each with `baseColor.jpg` (1024px sRGB color), `normalGL.png`
(1024px, +Y/OpenGL normal), `orm.png` (1024px, R=AO/G=roughness/B=metalness)
and `height16.png` (1024px, 16-bit grayscale relief). 62 materials total,
split roughly into two groups:

- **Standing-crop canopy ("`skin_<crop>`", 16 crops)** — field_corn, soybean,
  winter_wheat, winter_barley, cereal_rye, spring_oats, triticale,
  forage_sorghum, alfalfa, red_clover, orchardgrass, tall_fescue, timothy,
  white_clover, crimson_clover, annual_ryegrass. **This is the group actually
  usable as farm-field ground material** — it's what a crop field looks like
  standing, which is what the segmentation demo's ground patches represent.
- **Harvested/cut/piled ("`cut_<crop>`", "`pile_<crop>`", 13+13 = 26
  materials)** and **packaging/baling/handling materials** (bale_film,
  bale_net, bale_band, burlap, kraft_paper, pallet_endgrain, pallet_pine,
  sack_lockstitch, sisal_twine, woven_polypropylene, bin_hdpe, bin_lid,
  handle_grip, lifting_webbing, strap_bartack, sewing_thread, poly_twine,
  folded_paper_seam, bound_edge, chopped_silage, bag_liner) — these are prop
  surfacing (bales, sacks, pallets, bins), not ground material; they belong
  conceptually with `Field-Props.blend`'s GLBs, not the ground patchwork.
- `source/` (20KB: `surfaces.cpp`, `blender.py`, `encode.cjs`) — the actual
  procedural generator pipeline (C++ periodic-noise texture synth + a
  Blender 4.3+ material-library builder script). Real, working source, not
  decorative; left entirely out of the repo (it's a generator, not an
  asset), noted here for completeness.

**Selected:** 6 of the 16 standing-crop canopy materials — `field_corn`,
`soybean`, `winter_wheat`, `alfalfa`, `tall_fescue`, `crimson_clover`. Picked
for crop-type variety (a cash grain crop, a legume grain, two different hay/
pasture grasses, and a cover-crop legume) so the demo's "break up large
material coverage... with different varieties" intent (Lewis's verbatim
brief in README.md) is visibly satisfied rather than just technically true.

**Excluded:** the other 10 skin_* crops (same texture style, diminishing
value for a representative sample at this budget) and all 26 cut_*/pile_*
+ packaging/handling materials (out of scope — ground patches, not props/
bales; those belong with Field-Props if/when bale rendering is built).

## 2. `AvioWeave-Field-Props.zip` (72MB, 29 files)

`Field-Props.blend` (23MB, genuinely a real, non-corrupt Blender file —
confirmed via `file`: valid Zstandard-compressed .blend container, not a
placeholder/stub) plus 24 baked `.glb` exports (8 hay/straw bales, 16 seed-
package sacks/totes/boxes) and `models.json` (per-model path, triangle
count, bounds, and part->material-id mapping). README.md (read in full)
confirms this is a real, deliberately-designed asset set: named mesh parts
for ink-mark hiding, twine-loop separation instructions, embedded 512px
repeating material maps, meters/+Y-up/+Z-front convention, UV repeat-aware
integration notes for `GLTFLoader`.

**Not used in this pass.** These are 3D hay-bale/seed-sack PROPS (things
placed *on* a field), not ground-patch PBR materials — out of scope for
this task, which is about per-patch *materials* replacing the flat
placeholder colors in the existing segmentation demo. No .blend tooling
(Blender) is installed in this environment, so the file wasn't opened
visually, only inspected via `file`/size/README/models.json — nothing here
looked placeholder or corrupt, it's a real, usable asset for a future prop-
scattering pass once the demo renders actual 3D props on patches (it
currently only renders flat ground shapes). **Not touched, not committed.**
Flagging for a future task, not for `avioweave/garden`/`avioweave/plants`
(explicitly out of scope per this task's instructions) — this is squarely
`avioweave/fields` material once that repo scatters props.

## 3. `AvioWeave-Field-Crops-v2.zip` (149MB, 600 files)

- `pbr/proofs/` (100 webp, 512px, 7.2MB total) — rendered PREVIEW images
  (e.g. `tiles_wheat_left.webp`, `seed_field_corn_left.webp`,
  `harvest_winter_barley_left.webp`), one per crop x stage x camera angle.
  These are renders *of* the PBR materials for visual QA, not themselves
  tileable textures — useful as human-readable swatches, not as a three.js
  `map`/`normalMap` source.
- `pbr/tiles/<material>/`, `pbr/seed/<crop>/`, `pbr/harvest/<crop>/` — a
  SECOND, independently-generated 512px PBR set (baseColor/normalGL/orm/
  roughness/ao/height, separate roughness+ao channels in addition to the
  packed orm) for crop tiles, seed piles and harvest piles. Likely the
  output of the same `surfaces.cpp`-style procedural generator as the
  Surfaces zip, at a smaller native resolution.
- `512/` and `768/` folders (`field/`, `harvest/`, `plant/`, `seed/`) —
  pre-resized flat JPEG previews per crop (already small, ~200KB each at
  512px) — essentially catalog thumbnails, not full PBR sets.

**Not selected for the ground-patch material catalog** — the
`Field-Surfaces` zip's `skin_*` sets were chosen instead as the primary
source because they're described as the canonical "ground-texture tile
sets" with the fuller four-map PBR set (baseColor/normalGL/orm/height) at
native 1024px, giving more headroom to resize down cleanly. Using two
separate crop-material PBR sources side by side for the same 6 crops would
be redundant and blow past "representative sample," not "every file."

**Selected:** none of the full PBR sets from this zip for the material
catalog (would duplicate Field-Surfaces' skin_* selection). The `512/field/`
JPEGs are genuinely useful in their own right (already resized, already
small) but weren't wired in since the task's material catalog needed real
tileable PBR map triplets (base/normal/orm), not single flat-shaded preview
JPEGs.

## 4. `AvioWeave-Field-Seasons.zip` (95MB, 153 files)

`fields.json` + `README.md` describe this precisely: an **ORM/baseColor/
normalGL/height atlas**, 6 calendar months (February, May, June, August,
October, December — explicitly uneven spacing, "stages follow the regional
catalog windows," not a fixed monthly cadence) across 14 crops, at two
granularities:

- `maps/<month>-{baseColor,normalGL,height,orm}.png` — a 1024px atlas of 16
  tiled 256px crop samples (4x4 grid, one crop-plot sample per cell) per
  month, 6 months x 4 maps = 24 files, ~2-3MB each (uncompressed PNG).
- `tiles/<crop>/<month>.webp` — the SAME samples pre-cropped to individual
  256px webp tiles per crop per month (14 crops x 6 months = 84 files,
  ~40-44KB each — already small).
- `views/<month>-oblique.jpg` + `Field-Seasons.jpg` — oblique-angle preview
  renders, human-reference only.
- `shaders/field.{vert,frag}` — a real GLSL ES 3.00 example shader for
  interpolating two seasonal states + wind UV offset (reference code, not
  wired into this repo's three.js demo, which uses MeshStandardMaterial
  rather than a custom shader).

This genuinely IS a meaningfully different seasonal variant set (per-month
crop-canopy color changes — green in February, gold/cut by August for a
winter wheat crop) rather than a cosmetic recolor.

**Selected:** 2 of 84 per-crop-per-month webp tiles — `winter_wheat`
February (green, growing) and August (golden, near-harvest) — converted to
JPEG, kept at their native 256px (already power-of-two). Wired as
`SEASONAL_VARIANTS.winter_wheat` in `src/materials.js` as baseColor-only
reference data for a future season-aware demo mode; not wired into the
live patch rendering in this pass (the current demo has no notion of
calendar month/time-of-year — adding that UI is future scope, not silently
invented here).

**Excluded:** the other 82 seasonal tiles (12 other crops x 6 months,
representative sample is enough to prove the seasonal-variance point), all
6 month atlases (1024px PNG, would need per-cell cropping work and
duplicate the skin_* canopy selection already made), the oblique preview
JPEGs/composite, and the GLSL shader reference (not integrated — the demo
doesn't do real-time season interpolation yet).

## What got wired in (`avioweave/fields`)

- `assets/materials/<crop>/{baseColor.jpg,normalGL.png,orm.png}` x 6 crops
  (field_corn, soybean, winter_wheat, alfalfa, tall_fescue, crimson_clover),
  mirrored verbatim into `docs/assets/materials/` (GitHub Pages serves only
  `docs/`, same reason `docs/src/*.js` mirrors `src/*.js`).
- `assets/seasons/winter_wheat/{february,august}.jpg`, mirrored the same way.
- `src/materials.js` (mirrored to `docs/src/materials.js`) — `MATERIAL_CATALOG`,
  `SEASONAL_VARIANTS`, `pickMaterialForPatch(patchId)`, exported from
  `src/index.js`.
- `test/materials.test.mjs` (8 new tests, `node --test`) — catalog shape,
  every referenced file exists in BOTH `assets/` and `docs/assets/`, every
  file stays under the 500KB-per-file budget, the whole footprint stays
  well under the 50MB org budget, seasonal-variant crop IDs are a subset of
  the catalog, and `pickMaterialForPatch` is deterministic and actually
  varies across sequential patch ids (no two neighbors repeat).
- `docs/demo.js` — the three.js ground patches now get a real
  `MeshStandardMaterial` (map/normalMap/aoMap/roughnessMap/metalnessMap,
  the orm.png driving AO+roughness+metalness from one texture) assigned
  per patch via `pickMaterialForPatch(patch.id)`, with real-world-scale
  texture tiling (`repeat` computed from patch area so textures don't just
  stretch one tile across a whole field) — replacing the old
  `new THREE.Color(r/255,g/255,b/255)` flat placeholder fill entirely.
- `docs/index.html` — badge and lede copy updated from "placeholder
  materials" to describe the real PBR crop materials now in use.

## Size budget — actual numbers

| | original (raw, in the 4 zips) | selected | resized (per file) |
|---|---|---|---|
| 6 crops x baseColor | ~370KB JPEG, 1024px avg | 6 files | ~24-33KB JPEG, 512px |
| 6 crops x normalGL | ~2.1MB PNG, 1024px avg | 6 files | ~100-140KB PNG, 256px (dropped to 256px specifically to clear the 500KB/file budget after an initial 512px pass came in at ~515KB for one crop) |
| 6 crops x orm | ~1.5MB PNG, 1024px avg | 6 files | ~280-340KB PNG, 512px |
| 2 seasonal tiles | ~40KB webp, 256px | 2 files | ~24KB JPEG, 256px (already small, format-converted only) |

- Every committed file is under the 500KB-per-file budget (`npm test`
  enforces this; largest file is `soybean/orm.png` at ~332KB).
- Total new payload: **`assets/` = 2,892,821 bytes (~2.76MB)**, mirrored
  identically into `docs/assets/` for Pages = another 2,892,821 bytes, for
  a combined repo-footprint addition of **~5.52MB** (`assets/` +
  `docs/assets/` + the ~4KB each of `src/materials.js` /
  `docs/src/materials.js` / `test/materials.test.mjs`) — well under the
  50MB org budget (~11% of it), leaving headroom for a future pass (more
  crops, the seasonal atlas, or Field-Props bale/seed-sack models) without
  threatening the limit.
- Raw drop total was 406+72+149+95 = **722MB**; the committed derivative
  is **~0.76% of that**, confirming this is a genuinely small representative
  sample, not "keep everything at full resolution."

## Confirmation: no raw assets committed

- All 4 zips were extracted to `/tmp/field-assets-review/` — entirely
  outside `~/dev/avioweave-fields` (never copied into the repo, not even
  into the repo's gitignored `assets-incoming/` staging folder, per the
  explicit instruction to keep raw originals fully outside any git-tracked
  path to avoid any confusion about what's tracked).
- `git status`/`git diff --stat` for this change only shows the new
  `assets/`, `docs/assets/`, `src/materials.js`, `docs/src/materials.js`
  and `test/materials.test.mjs` files — no `.blend`, no `.glb`, no raw
  1024px/webp source files, no `source/` pipeline code.
- `/tmp/field-assets-review/` (all 4 extracted zips, ~700MB) was deleted
  once this review and resize pass was complete — confirmed via
  `du -sh /tmp/field-assets-review` returning "No such file or directory"
  after cleanup (see the task's final verification step).
- The 4 original zips remain untouched in
  `/home/ai/files/taildrop-inbox/` (Lewis's own Taildrop inbox, outside
  the repo and outside the scratch dir) — not deleted, not touched, not
  something this task owns.

## Flagged for other repos (not touched here)

- `Field-Props.blend` + its 24 GLBs are real, usable hay-bale/seed-sack
  PROPS for `avioweave/fields` once the demo scatters 3D props on patches
  — a natural future task for *this* repo, not `garden`/`plants`.
- Nothing in these 4 zips overlaps with `avioweave/garden` or
  `avioweave/plants`'s scope (those are backyard/seed-catalog scale per
  `avioweave/fields`' own README "Scope vs. avioweave/garden" section) —
  no action needed there, and neither repo was touched by this task.
