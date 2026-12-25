# ADR 0008: Seat colors are computed per chair from venue data

## Status

Accepted. Extends ADR 0002 and ADR 0005.

## Context

The first look of Aurora Park had one seat color per ring and the name of the stadium written in the chairs. It looked like many other stadiums. The venue needed a picture of its own: a sunrise over the harbor, with a half sun in one stand and its colors spreading seat by seat around the bowl.

The renderer knew two colors per chair (plain and letter) and chose between them with a state byte. A picture made of many colors does not fit there, and drawing it in a shader would put venue logic in the rendering code, which ADR 0002 forbids.

## Decision

- `buildSeatColors(venue)` in `venue-core` returns three bytes per chair. The renderer uploads them as a static instanced attribute and knows nothing about suns or letters.
- `presentation.sunrise` describes the picture: the ring and the point of the perimeter where the sun rises, its radius, its color, and up to five colors with the distance at which each one is reached. Between two colors every chair takes one or the other, with a chance that follows the distance, as in a real installation where chairs come in a few colors.
- The noise is a hash of the seat index, so a venue always gets the same picture.
- `presentation.harbor` says on which side the water is. The quay, the water and the reflections follow from it.
- Surfaces between the chairs (treads, covers, the haze seen from above) take a smooth version of the same colors from `scene/tone.ts`, or the gaps would break the picture from far away.
- The mosaic text of ADR 0003 stays available and is painted over the other colors. Aurora Park no longer uses it.

## Consequences

- Another venue gets another picture with a few lines of data. Without `sunrise`, seats keep the plain color of their ring.
- The colors cost four bytes per seat (about 160 KB for Aurora Park) and one attribute read. The seat state no longer carries the letters.
- `scene/tone.ts` repeats the falloff of `buildSeatColors` in GLSL. A change to one needs the same change in the other.
- Rejected alternatives: a texture projected on the stands (blurs at the edges of chairs and needs a file per venue) and explicit colors per seat in the config (41,960 values nobody can review).
