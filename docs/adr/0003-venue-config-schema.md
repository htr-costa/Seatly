# ADR 0003: Venue config schema

## Status

Accepted

## Context

ADR 0002 says a venue is plain data validated by `venue-core`. We need a concrete schema that can describe a rounded-rectangle football stadium now and other bowls later, and a validation approach that gives readable errors for hand-written data.

## Decision

- The schema is parametric along the venue perimeter. A position on the perimeter is a parameter `u` in `[0, 1)`. `u = 0` is the midpoint of the east end (+x) and grows counter-clockwise seen from above.
- Sections are defined by a `span` (`from`, `to`) expressed as a fraction of the perimeter, with `0 <= from < to <= 1`. Fractions keep configs independent of absolute size.
- Validation uses zod. `parseVenueConfig` converts zod errors and cross-field rules (unique tier, zone and section ids, existing tier and zone references, `rowRange` within the tier, no overlapping spans in the same tier, entrances inside the rows in use and wide enough for a door, head room under a tier that hangs over another, `cornerRadius` at most half the smaller pitch side) into a single `VenueConfigError` with readable `issues`.
- Generation is deterministic. Row `r` (0-based) sits at offset `tier.startOffset + r * rowDepth` from the outline and at height `y = tier.baseHeight + r * rowRise` (`rowOffset` and `rowHeight` in `venue-core`, shared with the renderer).
- Seats per row = `floor((arcLength - sectionGap) / seatWidth)`, where `arcLength` is the row's length along the section span. Seats are centered in the span, leaving `sectionGap / 2` at each end.
- Seat ids are `<sectionId>-R<row>-S<number>`, both numbers 1-based. Row numbers are absolute, so a section with a `rowRange` starting at 2 begins at `R3`.
- Any row that fits zero seats makes `generateVenue` throw `VenueGenerationError` naming the section. Use `rowRange` to leave such rows out.
- The seat buffers index zones with a `Uint8Array` and sections with a `Uint16Array`, so `parseVenueConfig` rejects more than 256 zones or 65535 sections.
- Optional fields describe how the venue looks: `sections[].label` and `stand` (texts), `sections[].opening` (an entrance: a gap in the seats of some rows; `getOpeningCenter` gives its middle to both the seats and the walls) and `presentation` (seat colors per tier, a sunrise or a name drawn with the chairs, the side with the harbor, the tier with hospitality boxes under it; see ADR 0008).
- Known limitation: a section cannot cross the origin (`u = 0`). Such a span (`from > to` or `to > 1`) is rejected with a clear error. A section there must be split in two.

## Consequences

- Configs are small, reviewable and scale-independent; geometry is derived by `venue-core`.
- Invalid data fails early with a path-prefixed message instead of producing broken geometry.
- zod becomes a runtime dependency of `venue-core`.
- Splitting sections at the origin is a small authoring cost; revisit if a venue needs it.
- Rejected alternatives: hand-written validation (more code, worse messages) and wrapping spans around the origin (extra geometry cases for little gain).
