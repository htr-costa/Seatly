# Design

The intended visual language for Seatly v1. This is the target; read it before touching any UI. Values here are the source of truth for tokens.

## Mood

A stadium on match night, filmed for television. The city around it is dark; the grass is the brightest thing in the picture, the stands are deep petrol blue, and warm floodlights hang in the air. The interface is a few lines of text over the scene, never a set of panels. Premium and cinematic, never a generic template.

The journey is one continuous shot: the whole stadium, a section, a seat, and back.

## Color tokens

| Token                 | Value     | Use                                         |
| --------------------- | --------- | ------------------------------------------- |
| `--bg-night`          | `#07090F` | Page and canvas background                  |
| `--surface-1`         | `#121826` | Panels, dialogs                             |
| `--surface-2`         | `#1B2335` | Hovered rows, inputs                        |
| `--border`            | `#2A3550` | Dividers and outlines                       |
| `--text-primary`      | `#F2EEE6` | Text (warm white)                           |
| `--text-secondary`    | `#C3C8D4` | Secondary text over the scene               |
| `--text-muted`        | `#A9B1C3` | Secondary text on panels                    |
| `--accent-floodlight` | `#FFC857` | Call to action, focus, hovered links        |
| `--on-accent`         | `#14100A` | Text on the accent                          |
| `--seat-available`    | `#34D399` | Free seat of the pointed or open section    |
| `--seat-accessible`   | `#9D6BFF` | Free accessible seat (`#B08CFF` in legends) |
| `--seat-selected`     | `#3B82F6` | Selected seat (blue)                        |
| `--seat-outline`      | `#E6F0FF` | Shell around selected seats                 |

Colors of the venue are data, not tokens: seat colors per tier, the ivory of the name in the chairs, team colors, boards.

Contrast against `--bg-night`: `--text-primary` 17.2:1, `--text-secondary` 11.9:1, `--text-muted` 9.3:1, `--seat-available` 10.4:1, `--seat-accessible` 5.7:1, `--seat-selected` 5.4:1. `--on-accent` on `--accent-floodlight` is 12.3:1. Text over the scene sits on a dark gradient at the edges of the canvas and has a soft shadow.

## Seat states

In the overview, chairs wear the colors of the stadium; availability appears only where the user looks: in the section under the pointer and in the open section. State is never conveyed by color alone.

| State               | Color                                 | Second cue                                                              |
| ------------------- | ------------------------------------- | ----------------------------------------------------------------------- |
| Free, in focus      | `--seat-available`, bright            | Full height; legend "Choose a free seat"; tag with row, seat and price  |
| Accessible, free    | `--seat-accessible`                   | The section name and the tag say "Accessible"                           |
| Taken, in focus     | The chair's own color, darkened       | Folded down to 70% of its height; the tag says so; no action            |
| Selected            | `--seat-selected`                     | 12% larger inside a near-white shell; a chip with section, row and seat |
| Hovered             | Keeps its color                       | Floating tag above it, pointer cursor, spoken from keys                 |
| Outside the section | Stadium color, ivory in the name rows | The rest of the picture stays readable as a building                    |

Precedence: taken, then selected, then accessible, then free.

## Typography

Display: Barlow Condensed (600 and 700, uppercase, slightly tracked) for the venue name, section numbers, tags, the buy button and every sign inside the stadium. Body: Inter Variable. Numbers use tabular figures. Both fonts are licensed under the SIL Open Font License 1.1 and are bundled by the demo shop from the `@fontsource` packages; an embedding page can override them with `--seatly-font-display` and `--seatly-font-body`, and the picker falls back to condensed system fonts.

| Use            | Size and line height          |
| -------------- | ----------------------------- |
| Section number | 62/54px, 50/44px when narrow  |
| Tag number     | 34/34px, 25/26px for a seat   |
| Venue name     | 25/28px, 21/24px when narrow  |
| Titles, button | 18/22px                       |
| Body           | 14/20px                       |
| Secondary      | 13/18px, never less than 12px |

## Spacing and shape

Spacing uses a 4px base: `4, 8, 12, 16, 24, 32, 48, 64` (`--space-1` to `--space-8`). Radii: 3px for the buy button, 6px for other controls, 12px for panels, 999px for pills. Panels are translucent dark glass over the scene, with a 1px `--border`.

## HUD

DOM over the canvas, with no boxes behind it. Sizes follow the picker's own width through container queries, because an embedded picker can be small on a large screen.

- Top left: venue name. Top right: teams with a bar of their color, date and competition.
- Bottom left: the way back ("All sections", "Section 311"), the section number, the stand and tier, free seats and lowest price. In a seat: row and seat.
- Bottom right: a one-line hint, the section list and the yellow buy button with the price. Selected seats are chips above it; a chip removes its seat.
- The tag floats over the hovered section (number, stand, free seats, price) or seat (price, row, seat).
- The section list is a panel on the right, or a bottom sheet when narrow. It is the way to open a section without aiming.
- `Notice`: top center live region for "You can select up to 8 seats.".
- Only controls capture the pointer; everything else lets it through to the canvas.
- Buttons that disappear hand the focus back to the picker.

## Scene

- Light is a function of position (ADR 0005): cool from above, warm inside the bowl. The rows closest to the eye fall into shade, so they frame the view.
- From above: rows close up into bands, so the name reads as letters. Corners and the rim are darker than the straight sides.
- Inside: warm haze thickens with distance and height. The sky goes from pale violet at the roof line to deep blue.
- The roof is visible only from below; it never hides the stands in the overview.
- Rows a section does not use are covered with fabric in the seat color.
- The LED ribbon runs for a few seconds after an interaction and then rests.
- Bloom belongs to lamps, signs and lit edges. Seats and grass stay below its threshold (1.05).
- All presets share the ACES curve and the colors. They differ in resolution, effects and chair detail (ADR 0007).

## Camera motion

- Flights take 1.15 to 1.6 seconds, eased at both ends, with light motion blur. The subject stays in the picture.
- The camera never crosses a stand, a wall or the roof.
- Overview: drag turns around the stadium, the wheel or a pinch zooms. Section: drag pans, zoom goes down to single rows. Seat: drag looks around, zoom narrows the view.
- The seat camera sits 1.2 m above the row and looks toward the center spot.
- Hover feedback is immediate; the camera moves only on an explicit action.
- `prefers-reduced-motion`: cuts with a short fade, no flights.

## Input

| Action              | Mouse               | Touch                        | Keyboard          |
| ------------------- | ------------------- | ---------------------------- | ----------------- |
| Point at a section  | Hover               | (the tap opens it)           | Arrow keys        |
| Open a section      | Click               | Tap                          | Enter or Space    |
| Select and sit      | Click a free seat   | Tap the seat, "See the view" | Enter or V        |
| Select without view | Shift and click     | Tap                          | Space             |
| Look around, move   | Drag                | Drag                         | Arrow keys (seat) |
| Zoom                | Wheel               | Pinch                        | + and -           |
| Go back             | Link, or empty area | Link                         | Escape            |

## Accessibility

- Everything interactive is reachable by keyboard with a visible focus ring (2px `--accent-floodlight`, 2px offset).
- Keyboard: Tab moves between the picker and its controls; inside the picker, see the table above.
- Without WebGL, or when the context is lost for good, a list of sections and seats offers the same choices and keeps the selection.
- Seat and section changes are announced to screen readers through live regions.
- Minimum touch target 44x44px for controls.
