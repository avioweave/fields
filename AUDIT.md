# AUDIT.md — cross-audit of avioweave/growth and avioweave/fields (2027-01-01)

## Scope of this pass
Cross-audited `avioweave/growth` and `avioweave/fields` together: verified both live Pages
demos in a real headless browser with console-error capture, and specifically checked whether
`growth` (an extracted shared library, like `sounds`/`signs` once were) is actually consumed by
real code or sitting orphaned.

## Finding 1 (BUG, fixed): live demo threw a SyntaxError on load
`https://avioweave.github.io/growth/` failed to load at all — a real browser console showed:
```
Uncaught SyntaxError: The requested module './src/phenology.js' does not provide an export
named 'climateShift'
```
Root cause: `demo.js` imported `climateShift` and `zoneName` from `./src/phenology.js`, but both
live in `./src/climate.js` (`phenology.js` only *imports* `climateShift` internally for its own
use — it never re-exports it, and never had `zoneName` at all). `npm test` never caught this
because none of the existing tests execute `demo.js` — it's browser-only code with its own
entry point, outside the unit-test surface.

**Fixed**: split the import across the two correct modules. **Added**
`test/demo.test.mjs`, a regression test that loads `demo.js` as a real ES module against a
minimal DOM stub and actually runs all three panels (phenology slider, human lifecycle,
honeybee lifecycle) end to end, asserting each readout renders real computed text. Confirmed
the new test fails on the pre-fix commit (`git stash` check) and passes after. Verified live:
cleared the Pages build, polled `gh api .../pages/builds/latest` until `built`, then reloaded
the real URL in a real browser with cache disabled — zero console errors, both lifecycle panels
and the phenology panel compute and render correctly (screenshot taken, sliders produce live
readouts: "leafy", "young-adult (stage 4 of 7), 33%", "egg (stage 1 of 4), 33%").

This was a genuine, currently-live user-facing bug: anyone visiting the demo page before this
fix saw a blank page with no readouts and no working sliders.

## Finding 2: growth is NOT an orphan — it already has 3 real consumers
Before assuming the worst (per the task's own "another orphan library like sounds/signs"
framing), checked every named intended consumer's actual `package.json` dependencies and
actual source, not just growth's own README claims:

| repo | depends on `@avioweave/growth`? | how it's actually used |
|---|---|---|
| `plants` | yes (`package.json` dependency) | `src/phenology.js`/`src/climate.js` are thin re-export shims pulling the real implementation from `@avioweave/growth` — confirmed by reading both files directly, not just trusting the README. `npm test` (29 tests) passes using the re-exported functions. |
| `trees` | yes (`package.json` dependency) | `src/age.js` imports `stageAt`/`blend` from `@avioweave/growth` and builds `growthState()`/`growthStateAt()` (sapling-to-veteran continuous growth), exported from `src/index.js`, and **actually wired into `docs/demo.js`** (`state.ageMode` branch calls `growthState()`), not just defined-and-unused. `test/age.test.mjs` (7 tests) exercises it. |
| `wildlife` | yes (`package.json` dependency, confirmed via package.json description text: "the bullfrog wired to @avioweave/growth's age lifecycle for a real tadpole-to-adult metamorphosis") | has its own `src/lifecycle.js` built on growth's `stageAt`, used by `src/frog.js`. |
| `garden` | transitively (depends on `@avioweave/plants`, which depends on growth) | `cropStage()` reuses `@avioweave/plants`' `SEASONS`/`resolveDay` (growth's own phenology types), confirmed by a dedicated garden test (`mmddToDoy matches @avioweave/plants own dayOfYear/parseDate`). |
| `people`, `pets`, `menagerie`, `apiaries`, `wineries` | **no** | grepped each repo's `src/` for `lifecycle`/`minAgeYears`/`stageAt(`/`ageYears`/`maturity` — zero matches in all five. None of them have invented a **divergent duplicate** age-stage system either; they simply have no life-stage feature at all yet. This matches growth's own README "Status" section, which already states adoption by these five is "tracked separately... rather than done as one shallow pass across six repos at once." |

**Conclusion: growth is a real, working, tested, multiply-consumed library — not an orphan.**
It is NOT in the same state `sounds`/`signs` were found in. 3 of the 6 repos Lewis named as
candidate new consumers have already adopted it with real, demo-proven integration; the other 5
(`people`, `pets`, `menagerie`, `apiaries`, `wineries`) simply haven't built an age/lifecycle
feature yet (not a migration gap — there's no existing duplicate code to migrate away from).

Per the task's instruction ("if it's an orphan, wire in at least one real consumer") — it
isn't, so no forced adoption was added to avoid manufacturing busywork on an already-solid
library. See `avioweave/pets`'s own repo for one natural next candidate (puppy/kitten-to-adult
age stages map cleanly onto growth's `stageAt`/`blend` shape) — flagged here, not built, since
it's a real feature decision for that repo's own roadmap, not something to bolt on unasked as
part of a `growth`/`fields` audit.

## Finding 3: fields demo — clean, no bugs found
`https://avioweave.github.io/fields/` loaded with **zero console errors** in a real browser
(cache cleared, fresh load). The segmentation table renders 6 real patches with their crop
material / area% / polygon-point-count / parcel-snap status, the three.js ground patchwork
renders with real PBR materials per patch, and all 22 `npm test` tests pass fresh
(`node --test`, clean `npm install`). No fix needed here.

## Needs Lewis's decision
- `people`/`pets`/`menagerie`/`apiaries`/`wineries` adopting `@avioweave/growth`'s age/lifecycle
  module is real, available, proven-working capability (trees and wildlife both already use it
  successfully) that none of those five repos have picked up yet. This is a scope/priority call
  for each of those repos individually (what age bands make sense per species — a bee's
  instar/caste stages are nothing like a vineyard vine's or a human's), not something to bulk-add
  speculatively across five unrelated repos in one pass. Recommend queuing it as a real feature
  task per repo when Lewis wants it, starting with whichever repo he judges would benefit most
  visibly (pets' puppy/kitten growth is the most visually obvious candidate).
- `fields`' own `REVIEW.md`/README already flag the real, honest known gaps (no real aerial
  imagery/parcel data sourced yet, `k` not auto-detected, no hole support in contour tracing,
  `@avioweave/growth` phenology not yet wired into per-patch crop growth stages) — none of these
  are bugs, they're scoped follow-up work Lewis should prioritize explicitly rather than have an
  audit silently invent fixes for.
