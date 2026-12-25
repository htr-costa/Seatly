# ADR 0007: Quality presets, automatic quality and drawing on demand

## Status

Accepted. Replaces the addendum of ADR 0004.

## Context

The picker is embedded in shops that run on anything from phones to large monitors. The presets of the first version differed only in bloom and pixel ratio, and the scene was drawn 60 times per second even when nothing moved.

## Decision

- The canvas uses `frameloop="demand"`. A frame is drawn only while the camera moves, a highlight fades, the picture is revealed, the ribbon text runs or the city outside lives. After the last interaction the ribbon runs for 6 seconds and the city for 20. Both ease to a stop, and then drawing stops, too. From above the ribbon rests, and inside the bowl the city is not drawn.
- While only the city moves, displays above 100 Hz get a new picture every second or third frame. The cars are small and slow, so nobody sees the difference, and a phone with 120 Hz draws half as much.
- All shaders of the scene compile side by side before the first frame, and the picture fades in when they are ready. A frame drawn earlier would wait for them one after the other, with the page blocked. The direct pass of `low` needs shaders of its own, so when `auto` changes to it, the last picture stays until they are ready.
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
- With nothing cached, the stadium appears after 1.7 seconds instead of 2.0 on a desktop with an RTX 5070, although the city brought more shaders, and the longest time the page is blocked fell from 0.95 to 0.37 seconds. A browser without `KHR_parallel_shader_compile` still blocks at the first frame.
- `auto` can stay one level below what the device could do if something else slowed it down while it was measuring. Reloading the page measures again.
- A frame time says nothing while the browser caps it to the display, so `tools/perf.mjs` measures with GPU timer queries and the cap turned off.
- Rejected alternatives: detecting the GPU by name (needs a table that ages) and changing the pixel ratio continuously (visible shimmer).
