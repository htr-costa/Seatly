# ADR 0006: Own camera director and picking on the CPU

## Status

Accepted

## Context

The journey is overview, section, seat and back, in continuous movements that never cross a stand, a wall or the roof. The seat under the pointer must always be the right one, including on touch screens. Orbit controls know nothing about seats or stands, and reading ids back from an offscreen render (the first version) draws the seats twice, stalls the GPU and cannot be tested without WebGL.

## Decision

- `CameraDirector` (`camera/director.ts`) is plain math without three.js. Each view has a pose computed from the venue (`camera/views.ts`) plus the user's adjustments: orbit and zoom in the overview, pan and zoom in a section, head turn in a seat.
- Between overview and section the camera turns around its subject while the distance changes, so the subject stays in the picture and the path clears the parapet and the roof. Flights into and out of a seat start and end along the line of sight, and always pass through the pose of its section, also when a flight is interrupted or a view is skipped. The host asks for frames only while the director moves.
- With `prefers-reduced-motion` a view change is a cut with a short fade.
- `VenuePicker` (`picking/raycast.ts`) intersects the pointer ray with the rows of the venue data and returns the nearest seat. It needs no scene; a test keeps it under two milliseconds. The gap between two seats belongs to the section, and touch widens the reach of each seat.
- `resolveTap` (`interaction/tap.ts`) is the only place that decides what a click or a tap does.

## Consequences

- Camera paths, framing on several screen sizes and picking are unit tested without a GPU. One test samples every flight and fails if the camera enters a stand.
- The picker assumes seats in rows along the outline, as ADR 0003 defines them. A venue with free-standing seats would need another picker.
- Rejected alternatives: orbit controls from drei (no flights, extra dependency), GPU id picking (readback stall, second draw), a raycast against the instanced meshes (41,960 instances per pointer move).
