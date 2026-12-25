# ADR 0005: The scene is plain three.js with analytic light

## Status

Accepted. Replaces the parts of ADR 0001 and ADR 0004 about drei, `@react-three/postprocessing` and spot lights.

## Context

The stadium has 41,960 seats in three rings, a roof, a facade, a lit plaza and a city. It must look like a night broadcast, run on integrated GPUs and phones, and stop costing anything while nothing moves. The first version described the scene as React components with standard materials and four spot lights. That made every seat pay for physically based lighting on every pixel, tied animation to React renders and spread the frame loop over many `useFrame` hooks.

## Decision

- `Stadium` (`packages/seat-picker/src/scene/stadium.ts`) builds the whole scene as plain three.js objects from a venue config. `StadiumHost` is the only React component that touches them: it owns the frame loop, the pointer and the camera. React Three Fiber still provides the canvas.
- There are no three.js lights, shadows or environment maps. `stadiumLight` in `scene/glsl.ts` gives the light arriving at a point from its position and normal: floodlights on the roof edge, warm lamps under the roof, sky and light bounced off the grass. Occlusion between chairs, treads and walls is part of each material's formula. The light is the same in every quality preset.
- Every dimension comes from `getBowlShape(config)` (ADR 0002). Seat colors, the name written in the chairs, ribbon texts, boards, hospitality boxes and entrances are optional fields of the venue config (`presentation`, `sections[].opening`); team names, colors and the date come from `EventInfo`.
- The building is swept along the same outline that places the seats, so another venue config gets a matching building.
- The roof has an underside and no top. From above its faces are culled, so the stands stay visible; the camera crosses the roof plane edge-on, where it is a line. Trusses, lamps and boards fade in as the camera drops below it.
- Seats are instanced per section with three levels of detail: a few triangles far away, a chair with a back and a pan at section distance, and a molded shell only for the seats around a seated viewer.
- All geometry and textures are procedural. Text on signs is drawn to a canvas at start.
- `drei` and `@react-three/postprocessing` were removed. `postprocessing` is used directly.

## Consequences

- A frame costs roughly a third of the GPU time it did with standard materials, with twice the seats (1920x1080, `apps/demo-shop/tools/perf.mjs`). It takes more draw calls, because each section is its own instanced mesh and can be culled.
- Changing the light means editing one GLSL function. There is no inspector for it, so `tools/capture.mjs` renders fixed poses to compare.
- The seat count is above the 10,000 to 20,000 assumed in ADR 0001: the upper ring needs its 26 rows for the name to be readable.
- Values computed per instance and hashed in a fragment shader must be rounded first: interpolation noise breaks them into fragments.
- Known limits: a basketball venue gets its stands, but still a floor of grass without markings, and the roof lamps, facade bands and scoreboards have the proportions of a stadium. An arena needs its own floor and its own numbers in `getBowlShape`.
- Rejected alternatives: baked light maps (large downloads, one per venue), dynamic shadows (cost, and little to see at night), modeled assets (against ADR 0002).
