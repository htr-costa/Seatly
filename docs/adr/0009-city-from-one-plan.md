# ADR 0009: The city is drawn from one plan

## Status

Accepted. Extends ADR 0005.

## Context

The first city was 3,763 boxes on a grid. Its streets were painted by a ground shader with a grid of its own, half a block off. At a glance it passed for a city, but whoever stopped to look saw streets running over houses, and nothing moved.

The city is scenery. It should reward a second look, but it must not cost more than the boxes did, and it must never compete with the stadium.

## Decision

- `planCity` (`scene/city/plan.ts`) is a pure function from the outline of the bowl to streets, blocks, buildings, trees and lanes. The ground, the houses, the water and the traffic are all drawn from its result. Nothing else decides where a street runs.
- It is scenery, not venue data. The venue config only says on which side the harbor is (`presentation.harbor`, ADR 0008). Without it there is no water, bridge, wheel or ferry, and the streets go on.
- Tests check the plan: no building on a street, on the ring road or in the water, no two in the same place, no tree on a road, cars on asphalt only, no building taller than 28 m close to the stadium.
- Each kind of thing is one instanced draw call: a quad per block for the ground and its streets, one house shape of 14 triangles for every building, two triangles for each tree, car, fan and boat. Windows, shops, roofs, lane marks, parks and courts are formulas in the fragment shaders, in meters.
- Details thinner than a pixel melt into their average (`band` in `scene/city/glsl.ts`). They do not flicker while the camera moves, and there are no levels of detail to manage.
- Whatever moves gets its place in the vertex shader, from one clock. Traffic lights need no simulation: they share one cycle, and every cycle sends a platoon of cars from each light to the next, at a speed the plan chose so that they arrive in time (`scene/city/signals.ts`). A test runs the streets for two cycles and fails if two cars ever touch.
- The clock stops 20 seconds after the last interaction (ADR 0007). Under the roof line the city is not drawn at all; what still rises above it fades into the sky on the way in.

## Consequences

- The city has about 1,050 buildings, 1,500 trees, 750 moving cars and 620 fans, in 10 draw calls and 25,600 triangles. The boxes took 45,000.
- The overview needs less GPU time than before: 0.20 ms instead of 0.24 on `low`, 0.41 instead of 0.45 on `high` (RTX 5070, 1920x1080). The new shaders do more per pixel. Two savings pay for them: the sky is drawn after everything solid, and the land beyond the last blocks is a ring instead of a full disc below the city.
- Two of the shaders are long, and compiling one takes close to half a second on Windows. This is why all shaders now compile before the first frame (ADR 0007).
- Building the plan takes about 15 ms at the start on a desktop.
- The overview used to rest as soon as the camera did. Now it keeps drawing for some 22 seconds after the last touch, which costs battery while someone is looking. ADR 0007 limits the frames in that time.
- The formulas for the way of a car and the places of the harbor lamps exist twice, in TypeScript and in GLSL. A change to one needs the same change in the other.
- Trees, cars and people are flat pictures. They hold up because the overview always looks down at them; a view from the street would need real shapes.
- Rejected alternatives: models and textures (downloads, and against ADR 0005), moving the cars on the CPU (work and an upload in every frame), and a denser grid of plain boxes.
