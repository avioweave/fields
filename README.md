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
   imagery (Virginia's VBMP orthoimagery is CC0 per the
   `county-gis-layer-sourcing` skill, already fetched for Warren County).
   This works anywhere imagery exists and needs no parcel data at all.
2. **Property-line/parcel polygons** (secondary, where usable): real
   parcel boundaries often explain *why* a field edge sits where it does
   (one owner's land ends, another's begins) and can refine or validate
   the imagery-derived split. Per the standing privacy rule, parcel
   boundaries may be used internally but owner names/mailing addresses
   are never shown or published — only the shapes.

Each resulting patch gets its own crop/variety assignment (not a repeated
tile), so a flight over farmland looks like the real patchwork Lewis
described, not a uniform green/gold carpet.

## PBR materials

Lewis reported the current seed/fruit/package PBR materials elsewhere in
the org (in `avioweave/garden` and `avioweave/plants`) are wrong, and is
building real replacements himself. This repo's asset pipeline is built to
receive his real PBR drops (Taildrop), review what's usable, and resize
to sane file-size/dimension budgets before anything lands in `src/` or
`docs/` — not to invent placeholder materials of its own.

## Status

Scaffold only. Awaiting Lewis's field/crop asset drop.
