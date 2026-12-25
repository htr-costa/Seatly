# ADR 0010: The outside of the building follows one plan

## Status

Accepted. Extends ADR 0002, ADR 0005 and ADR 0009.

## Context

From the square the stadium was a smooth wall with light painted on it. It had no door, no name and no relief, and the fans of the city walked straight into it.

Gates, towers, a main entrance and a name all want a place on the same wall. The paving, the lamps, the flags and the paths of the fans must agree with them.

## Decision

- `planBuilding` (`scene/building/plan.ts`) is a pure function from the shape of the bowl to the places of the gates, the main entrance, the name, the towers and the covered walk. The geometry, the paving, the lamps and the fans read it. Nothing else decides where a door is.
- The venue data only says where the main entrance is (`presentation.entrance`). The name comes from the venue config. Without `entrance` the building has gates and no portal or name, and a small stadium leaves out what does not fit.
- The gates are where the ways across the ring road arrive. The ways moved so that one lies on each axis of the stadium, which puts the main entrance in line with the pitch and the sun.
- Tests check the plan: every way ends at a door, nothing overlaps, the name fits on the flat part of the wall, and no fan walks through a tower or a flag pole.
- Solid parts share one mesh and glass parts another, with the finish in a texture coordinate. Panes, doors and ramps are formulas in the shader.
- The letters of the name are one picture of the text, stacked in nine layers 1.3 m deep. They look like boxes from every angle the camera allows, in any script the font has, without glyph outlines.
- Under the roof line none of it is drawn, like the city.

## Consequences

- The building takes 7 draw calls and about 6,400 triangles.
- Compared draw by draw with the version before, a frame of the overview takes 0.21 ms of GPU time instead of 0.20 on `low` and 0.41 instead of 0.39 on `high` (RTX 5070, 1920x1080). The opening time did not change measurably. The pictures of the name and the gate letters take about 6 MB.
- Another venue gets its entrances and its name from its own data.
- Reading the letters from exactly beside them would show the layers. The overview never gets there.
- Rejected alternatives: a font file as geometry (a download and thousands of triangles for each name) and modeled doors and panes (small triangles that flicker from far away).
