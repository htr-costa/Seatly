# ADR 0003: Venue config schema

## Status

Accepted

## Context

ADR 0002 says a venue is plain data validated by `venue-core`. We need a concrete schema that can describe a rounded-rectangle football stadium now and other bowls later, and a validation approach that gives readable errors for hand-written data.

## Decision

- The schema is parametric along the venue perimeter. A position on the perimeter is a parameter `u` in `[0, 1)`. `u = 0` is the midpoint of the east end (+x) and grows counter-clockwise seen from above.
- Sections are defined by a `span` (`from`, `to`) expressed as a fraction of the perimeter, with `0 <= from < to <= 1`. Fractions keep configs independent of absolute size.
- Validation uses zod. `parseVenueConfig` converts zod errors and cross-field rules (unique section ids, existing tier and zone references, `rowRange` within the tier, no overlapping spans in the same tier, `cornerRadius` at most half the smaller pitch side) into a single `VenueConfigError` with readable `issues`.
- Known limitation: a section cannot cross the origin (`u = 0`). Such a span (`from > to` or `to > 1`) is rejected with a clear error. A section there must be split in two.

## Consequences

- Configs are small, reviewable and scale-independent; geometry is derived by `venue-core`.
- Invalid data fails early with a path-prefixed message instead of producing broken geometry.
- zod becomes a runtime dependency of `venue-core`.
- Splitting sections at the origin is a small authoring cost; revisit if a venue needs it.
- Rejected alternatives: hand-written validation (more code, worse messages) and wrapping spans around the origin (extra geometry cases for little gain).
