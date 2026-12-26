# Design

The intended visual language for Seatly v1. This is the target; read it before touching any UI. Values here are the source of truth for tokens.

## Mood

Aurora means dawn, and the whole design follows from the name. The stadium stands by a harbor at night, and a sun rises in its north stand: a half disc of apricot chairs, with coral, wine and slate blue spreading seat by seat around the bowl until the far end is still night. The mown arcs of the grass are centered on that sun.

The interface is one match ticket. It is blank when you arrive, fills in as you choose a section, a row and a seat, and its stub is always the next step. Everything else is paper from the same roll: tabs with bitten edges, a tag, the stubs of the seats you chose.

The journey is one continuous shot: the whole stadium, a section, a seat, and back.

What to avoid: dark glass panels, yellow buttons, condensed uppercase type, petrol-blue stands, words written in the chairs. That is the look of every stadium render, and of the first version.

## The mark and the opening screen

Seatly is the product; Aurora Park is only the stadium of the demo. Everything that stands for the product (icon, opening screen, picture of a shared link) is about choosing a seat and has to work for any venue: no sun, no harbor, no team.

- The mark is a chair that is also a ticket: the back in `--paper` with a bite on each side and a perforation, the seat and its arms in `--coral`. On a light page it sits on a `--night` tile.
- The opening screen shows a block of these chairs in slate. A light in `--seat-available` goes from chair to chair, as a buyer does, and rests on the one in the middle, which becomes the mark. Below: the name, "See the view before you pick the seat", and which venue is being opened.
- It is part of the HTML of the shop, so it appears before the picker has been downloaded. Only opacity moves, so it keeps going while the stadium is built. There is no percentage, because nobody can know it.
- The ticket stays away until the scene is there, then comes up from below.
- After 20 seconds it suggests to reload the page. With `prefers-reduced-motion` the light stands still on the chosen chair.

## Color tokens

| Token               | Value     | Use                                               |
| ------------------- | --------- | ------------------------------------------------- |
| `--night`           | `#0B1228` | Page and canvas background, plain list            |
| `--ink`             | `#16213F` | Text on paper, tabs, the strip of the ticket      |
| `--ink-soft`        | `#46557D` | Secondary text on paper                           |
| `--paper`           | `#D9F1F5` | Ticket, tag, list; text over the scene            |
| `--paper-2`         | `#BFE0E8` | Blank stub, dividers, empty fields                |
| `--coral`           | `#FF5D45` | The stub when it is a button, the list row in use |
| `--sun`             | `#FFB066` | Venue name, stubs of chosen seats, focus ring     |
| `--seat-available`  | `#7FE3F5` | Free seat of the pointed or open section          |
| `--seat-accessible` | `#A78BFF` | Free accessible seat                              |
| `--seat-selected`   | `#FF4F38` | Selected seat                                     |
| `--seat-outline`    | `#FFFFFF` | Shell around selected seats                       |

The paper is a cold blue white, not cream: it belongs to the same night as the stadium. Coral always means "go on"; nothing else on the ticket uses it except the mark on the plan.

Colors of the venue are data, not tokens: the sunrise, seat colors per tier, team colors, boards (ADR 0008).

Contrast: `--ink` on `--paper` 13.5:1, on `--paper-2` 11.4:1, on `--coral` 5.2:1, on `--sun` 8.8:1; `--ink-soft` on `--paper` 6.3:1; `--paper` on `--night` 15.8:1. Against `--night`: `--seat-available` 12.6:1, `--seat-accessible` 6.9:1, `--seat-selected` 5.7:1.

## Seat states

In the overview, chairs wear the colors of the stadium; availability appears only where the user looks: in the section under the pointer and in the open section. State is never conveyed by color alone.

| State               | Color                              | Second cue                                                           |
| ------------------- | ---------------------------------- | -------------------------------------------------------------------- |
| Free, in focus      | `--seat-available`, bright         | Full height; the stub says "Pick a lit seat"; tag with row and price |
| Accessible, free    | `--seat-accessible`                | The tag and the ticket say "accessible"                              |
| Taken, in focus     | Slate, with the chair's color gone | Folded down to 70% of its height; the tag says so; no action         |
| Selected            | `--seat-selected`                  | 12% larger inside a white shell; a stub with section, row and seat   |
| Hovered             | Keeps its color                    | Floating tag above it, pointer cursor, spoken from keys              |
| Outside the section | The colors of the sunrise          | The rest of the picture stays readable as a building                 |

Taken chairs lose their color so that the selected one is the only warm thing in an open section, also inside the sun. Precedence: taken, then selected, then accessible, then free.

## Typography

Display: Krona One, a wide face with low contrast, for the venue name, section, row and seat numbers, prices and every sign inside the stadium. It has one weight and is never set in capitals. Body: Familjen Grotesk Variable, 400 to 700. Numbers use tabular figures. Both fonts are licensed under the SIL Open Font License 1.1 and are bundled by the demo shop from the `@fontsource` packages; an embedding page can override them with `--seatly-font-display` and `--seatly-font-body`.

| Use                      | Size and line height          |
| ------------------------ | ----------------------------- |
| Section, row, seat       | 27/36px                       |
| Price on the stub        | 25/30px                       |
| Number on the tag        | 24/30px                       |
| Title of the list        | 20/26px                       |
| Title of the ticket      | 18/23px, 17/21px when narrow  |
| Stub                     | 17/21px                       |
| Body, buttons            | 15/20px                       |
| Field names, date, stubs | 13/18px, never less than 12px |

Text is written in sentence case. Parts of a line are joined with commas ("Meridian Stand, Upper Tier"), not with dots or dashes.

## Spacing and shape

Spacing uses a 4px base with a few optical exceptions inside the ticket. Radii: 6px for the ticket, 4px for tabs and buttons.

Paper is shaped with CSS masks: bites of 5px in the edges of tabs and tags, bites of 9px where the stub meets the ticket, a perforation of small holes between them, and a row of holes along the edge of the list. The shapes are drawn on `::before`, so a mask never cuts the focus ring. Dashed lines are perforations and appear only where something can be torn apart.

## HUD

DOM over the canvas. Sizes follow the picker's own width and height through container queries, because an embedded picker can be small on a large screen.

- The ticket: bottom center. A strip in ink with the venue, the match and the date; a small plan of the stadium with the section and, in a seat, the line to the center spot; the stand, free seats and price; three fields for section, row and seat.
- The stub: to the right of the perforation, below it on narrow screens. Blank paper with the next step while there is nothing to do ("Start with a section"), a coral button when there is ("Select this seat", "Buy 2 seats"). It leans as if it were being torn when hovered or pressed.
- Chosen seats: small stubs above the ticket. Pressing one gives the seat back.
- Top left: a tab with the way back ("All sections", "Section 311"). Top right: a tab with the section list.
- The tag floats over the hovered section (number, free seats, price, stand) or seat (price, row, seat).
- The section list is a roll of tickets on the right, or a bottom sheet when narrow. It is the way to open a section without aiming.
- `Notice`: top center live region for "You can select up to 8 seats.".
- On canvases lower than 480px the ticket loses its strip.
- Only controls and the ticket capture the pointer; everything else lets it through to the canvas.
- Buttons that disappear hand the focus back to the picker.

## Scene

- Light is a function of position (ADR 0005): white floodlights, cool air, and a thin coral horizon behind the last row and along the rim. The rows closest to the eye fall into shade, so they frame the view.
- From above: rows close up into bands, so the sun reads as a disc. Corners and the rim are darker than the straight sides.
- The sun has an edge; the colors around it do not. They mix chair by chair, and the ring below shows its reflection in broken streaks.
- Outside: fins stand along the wall, and a wave of coral light rises between them. Slate paving runs around the building in courses. Striped food stalls stand beside the twelve ways onto the square, and fans walk past them to the gates.
- The main entrance is the sun of the house: a half disc of glass that rises from the ground under a vault. It lies on the paving in front of the doors in broken streaks, as on water, with rays between two rows of flags. The flags take the colors of the sunrise.
- The name of the venue stands above the entrance, and across from it on the other side: Krona One in box letters, pale in front, coral at the sides, with a coral glow on the wall. The light of the facade stays below the letters.
- Every other way ends at a gate, a pale frame with a letter on a ticket stub. A covered walk on columns joins them.
- A stair tower stands in each corner like a lighthouse: a ramp winds up through the colors of the dawn to a lamp shaped like a small sun. Nothing on the building rises more than a few meters over the rim, so the stands stay in view.
- The city is a real one (ADR 0009): streets, blocks with gardens, parks, courts, a church on its square, and a harbor on the sun's side with a bridge, marinas, a ferry and a wheel that repeats the sun in lights. A street never touches a house. Cars stop at traffic lights and wait behind the zebra crossing.
- The light of the city is warm and low: apricot lamps in the streets, small windows, a trace of the facade on whatever faces it. No building close to the stadium is taller than 28 m: nothing hides it, and nothing outshines it.
- Every reflection in the water belongs to a lamp on one of the banks and points at the viewer. Nothing outside may be tied to the screen, or it slides when the camera turns. Details thinner than a pixel fade into their average instead of flickering.
- The city lives for 20 seconds after an interaction and then comes to rest. With `prefers-reduced-motion` it stands still.
- Inside: haze thickens with distance and height, under a deep blue sky.
- The roof is visible only from below; it never hides the stands in the overview.
- Boxes between the rings are lounges with guests in them, warm against the blue.
- Rows a section does not use are covered with fabric in the seat color.
- The LED ribbon is a row of colored blocks with half suns between the texts. It runs for a few seconds after an interaction and then rests.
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

- Everything interactive is reachable by keyboard with a visible focus ring (3px, `--sun` over the scene and `--ink` on paper).
- Keyboard: Tab moves between the picker and its controls; inside the picker, see the table above.
- Without WebGL, or when the context is lost for good, a list of sections and seats offers the same choices and keeps the selection.
- Seat and section changes are announced to screen readers through live regions.
- Minimum touch target 44x44px for controls.
