# Design

The intended visual language for Seatly v1. This is the target; read it before touching any UI. Values here are the source of truth for tokens.

## Mood

A stadium at night. The bowl is dark and quiet; warm floodlights pick out the pitch and the stands; seats that can be bought glow green. Premium and cinematic, never a generic template.

## Color tokens

| Token                      | Value     | Use                                   |
| -------------------------- | --------- | ------------------------------------- |
| `--bg-night`               | `#0B0F1A` | Page and canvas background            |
| `--surface-1`              | `#121826` | Panels, cards                         |
| `--surface-2`              | `#1B2335` | Raised surfaces, inputs               |
| `--border`                 | `#2A3550` | Dividers and outlines                 |
| `--text-primary`           | `#F2EEE6` | Body text (warm white)                |
| `--text-secondary`         | `#A9B1C3` | Secondary text                        |
| `--accent-floodlight`      | `#FFC857` | Primary accent, focus, call to action |
| `--accent-floodlight-glow` | `#FFB347` | Light glow, highlights                |
| `--seat-available`         | `#34D399` | Available seat                        |
| `--seat-hover`             | `#A7F3D0` | Hovered available seat                |
| `--seat-selected`          | `#3B82F6` | Selected seat (blue)                  |
| `--seat-accessible`        | `#A855F7` | Available accessible seat (purple)    |
| `--seat-outline`           | `#E6F0FF` | Outline of selected seats             |
| `--seat-unavailable`       | `#6B7280` | Sold or unavailable seat              |
| `--danger`                 | `#F87171` | Errors, checkout conflict             |

Text on `--bg-night` and `--surface-1` must reach at least 4.5:1 contrast (`--text-primary` and `--text-secondary` do). Every seat color reaches at least 3:1 against `--bg-night` and `--surface-1` Measured against `--bg-night` and `--surface-1`: `--seat-available` 9.95:1 and 9.22:1, `--seat-selected` 5.20:1 and 4.82:1, `--seat-accessible` 4.84:1 and 4.48:1, `--seat-outline` 16.65:1 and 15.43:1, `--seat-unavailable` 3.96:1 and 3.67:1.

## Seat states

State is never conveyed by color alone, so the picker works for color-blind users:

- Unavailable: dim gray (`--seat-unavailable`), squatter than the others (height scaled to 0.6), no outline ring, and not interactive. It also applies to unavailable accessible seats.
- Selected: blue fill (`--seat-selected`), scaled up 1.15x and wrapped in a near-white outline (`--seat-outline`, about 1.3x); the seat details panel names it.
- Accessible (available): purple fill (`--seat-accessible`); the section label and the details panel also say it is accessible.
- Available: green fill (`--seat-available`), full brightness.
- Hovered: lighter green (`--seat-hover`) plus a visible outline ring.

Precedence when states overlap: unavailable, then selected, then accessible, then available. Color is always paired with a second cue (scale, height, outline or text), never alone.

## Typography

Display: a geometric sans for headings (for example Sora); body: a neutral sans (for example Inter); numbers (prices, seat labels) use tabular figures.

| Token        | Size | Line height | Weight |
| ------------ | ---- | ----------- | ------ |
| `--text-xs`  | 12px | 16px        | 400    |
| `--text-sm`  | 14px | 20px        | 400    |
| `--text-md`  | 16px | 24px        | 400    |
| `--text-lg`  | 20px | 28px        | 600    |
| `--text-xl`  | 28px | 36px        | 600    |
| `--text-2xl` | 40px | 48px        | 700    |

## Spacing and shape

Spacing uses a 4px base: `4, 8, 12, 16, 24, 32, 48, 64` (`--space-1` to `--space-8`). Radii: 6px for controls, 12px for panels, 999px for pills. Panels are translucent dark glass over the scene, with a 1px `--border`.

## HUD

DOM overlays on top of the canvas, built as translucent dark glass panels (`rgba(18, 24, 38, 0.78)`, blur 8px, 1px `--border`, 12px radius). They only capture pointer events inside their own boxes, so the rest of the canvas stays interactive, and a click on them never counts as a canvas background click.

- `SummaryBar`: fixed at the bottom, 16px from the edges. Shows "N seats · $total" with tabular figures, or "No seats selected", and a "Continue" button (`--accent-floodlight` fill, dark text, disabled without seats).
- `BackButton`: "All sections", top left, `--surface-2` fill; only shown while zoomed into a section. Returns to the overview and keeps the selection.
- `Notice`: top center live region (`role="status"`) with "You can select up to 8 seats."; hides after about 4 seconds or through its dismiss button.
- Buttons are real `<button>` elements, at least 44x44px, with the 2px `--accent-floodlight` focus ring.

## Scene lighting

Tokens used by `NightLighting` in `packages/seat-picker`.

| Token                | Value                                           | Use                                                                                                          |
| -------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Floodlight color     | `#FFF1DC`                                       | Four near-neutral warm spot lights at the pylons (lamp panels keep the warm glow), aimed at the pitch center |
| Floodlight intensity | 30000 cd, decay 2, angle 0.75 rad, penumbra 0.9 | Lights pitch and stands without washing out seats                                                            |
| Ambient              | `#7C89B0` at 0.3                                | Low cool fill so the bowl stays dark                                                                         |
| Bloom threshold      | 1.5 (luminance), smoothing 0.2                  | Only the emissive lamp panels (emissive intensity 4) glow; spot-lit seats peak above 1 and must not bloom    |
| Tone mapping         | ACES filmic in every preset                     | `low` uses the renderer default; `high` and `medium` add a last ToneMapping effect, so grading is identical  |

Quality presets (`?quality=`): `high` bloom 1.1, DPR up to 2; `medium` bloom 0.7, DPR up to 2; `low` no postprocessing, DPR 1. Presets differ only in DPR and bloom, never in color grading. Shadows are off in every preset. DPR never exceeds 2.

The initial camera looks at the pitch center from 45 degrees above the horizon so both tiers show on every side. It never goes below the horizon (max polar angle just under 90 degrees).

## Camera motion

- Motion is smooth and eased; never snap. Zoom between overview, section and seat view takes 600-900ms with ease-in-out.
- The camera always keeps the pitch or court in view in overview and section views.
- Hover feedback is immediate (under 100ms); camera moves only on explicit action (click or tap).
- The view-from-seat camera sits at seat eye height, looking at the center of play.
- Camera cannot go through geometry or below the stands.
- Respect `prefers-reduced-motion`: replace camera flights with short cross-fades.
- Touch: tap to highlight, tap again to zoom.

## Accessibility

- Everything interactive is reachable by keyboard with a visible focus ring (2px `--accent-floodlight`, 2px offset).
- Keyboard: Tab moves between controls; arrow keys move between sections and seats; Enter selects or zooms in; Escape zooms out or closes.
- Without WebGL, show a 2D list of sections with availability and prices.
- Seat and section changes are announced to screen readers through live regions.
- Minimum touch target 44x44px for controls.
