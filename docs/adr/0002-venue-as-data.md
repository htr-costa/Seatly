# ADR 0002: Venue described by data

## Status

Accepted

## Context

Seatly must support several venues (a football stadium and a basketball arena in v1) and should later allow more without code changes. Mixing venue logic into rendering code makes the scene hard to test and each new venue a rewrite. Listing coordinates per seat is verbose and error-prone.

## Decision

A venue is plain data validated by `venue-core` (planned package); the 3D scene only renders it. Rendering code contains no venue-specific logic.

The data uses a parametric bowl model rather than per-seat coordinates:

- rings (tiers) of the bowl;
- sections defined by angular and radial ranges within a ring;
- rows with curvature and spacing;
- aisles;
- price zones mapped to sections.

Seat positions are computed from these parameters by `venue-core`. Availability is a separate, deterministic per-event snapshot layered on top, never part of the venue definition.

## Consequences

- A second venue is a new data file, not new rendering code.
- Geometry generation and validation are unit testable without WebGL.
- The model must be expressive enough for non-circular venues; an escape hatch may be needed later.
- Hand-made scene pieces (roof, facade) can be added later without changing the data model.
- Rejected alternatives: explicit per-seat coordinates (verbose, hard to maintain) and hand-modeled glTF venues with manual seat mapping (every venue becomes manual work).
