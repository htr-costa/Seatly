# ADR 0007: Quality presets, automatic quality and drawing on demand

## Status

Accepted. Replaces the addendum of ADR 0004.

## Context

The picker is embedded in shops that run on anything from phones to large monitors. The presets of the first version differed only in bloom and pixel ratio, and the scene was drawn 60 times per second even when nothing moved.

## Decision

- The canvas uses `frameloop="demand"`. A frame is drawn only while the camera moves, a highlight fades, the picture is revealed or the ribbon text runs. The ribbon runs for 6 seconds after the last interaction, eases to a stop, and then drawing stops, too.
- `getQualitySettings` (`quality.ts`) turns a preset and the canvas size into settings:

| Preset | Pixel ratio  | Pixel budget | Effects                      | Mid detail up to | Molded chairs |
| ------ | ------------ | ------------ | ---------------------------- | ---------------- | ------------- |
| high   | at most 2    | 6.0 MP       | bloom, motion blur, 4x MSAA  | 95 m             | 420           |
| medium | at most 1.5  | 2.6 MP       | lighter bloom, blur, 2x MSAA | 62 m             | 220           |
| low    | 1 (may drop) | 2.1 MP       | none: one direct pass        | 40 m             | 90            |

- Lamps, halos and the glow of the far roof edge are drawn as geometry, so `low` keeps them without bloom.
- On dense screens (pixel ratio 1.5 and up) no preset takes more than two samples per pixel.
- Motion blur runs only during flights. It takes the depth of the subject from the camera director instead of a depth texture.
- `auto`, the default, starts at `low` or `medium` from the device hints (cores, memory, touch) and follows the measured frame times. It climbs after three fast windows of under a second and drops after two slow ones, or after a single one when the device crawls. A level that proved too slow is never tried again, so it settles after a few steps instead of swinging.
- If the WebGL context is lost and does not come back within four seconds, the picker switches to the list and keeps the selection.

## Consequences

- An idle picker uses no GPU time.
- `auto` can stay one level below what the device could do if something else slowed it down while it was measuring. Reloading the page measures again.
- A frame time says nothing while the browser caps it to the display, so `tools/perf.mjs` measures with GPU timer queries and the cap turned off.
- Rejected alternatives: detecting the GPU by name (needs a table that ages) and changing the pixel ratio continuously (visible shimmer).
