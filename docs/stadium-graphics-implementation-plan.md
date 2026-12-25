# Seatly | Cinematic stadium graphics implementation plan

> Kept for its baseline measurements. The scene that was built is described in ADR 0005, 0006 and 0007 and in `DESIGN.md`; where they differ, they win.

**Status** — Proposed for implementation. No graphics changes have been shipped as part of this plan.  
**Scope** — Aurora Park, the embeddable seat picker, and the stadium demo.  
**Primary goal** — Make the stadium feel like a real venue on match night while keeping ticket selection responsive on everyday phones and laptops.

## Start here

Build the first milestone around **one complete viewing sequence**. Open a diagonal aerial view, focus on the lower central section `L-N2`, select an available seat, preview the pitch from that seat, then return with the selection intact. Use the same sequence to compare image quality and performance after each change.

1. Read [CLAUDE.md](../CLAUDE.md), [DESIGN.md](../DESIGN.md), the [agent workflow](agent-workflow.md), [ADR 0002](adr/0002-venue-as-data.md) and [ADR 0004](adr/0004-rendering-stack.md). Recheck the current branch, local changes, exports, demo route and tests. The picker is under active development and may have moved ahead of this snapshot.
2. Follow the repository's test-first workflow. Split phases into reviewable tasks. Use an isolated worktree for concurrent development. A different Next.js port alone can still share build output. Preserve unrelated work and integrate any newer seat-view implementation.
3. Start with phase 1. Capture the existing experience before changing its appearance. Keep the old rendering path available for comparison during the prototype.
4. Prototype a thin slice of phases 2–7 for the sequence above. Measure it on a phone and an integrated GPU before repeating decorative geometry around the entire stadium. Reuse the prototype in the full implementation.
5. Expand the approved treatment through the remaining phases. Track the device results in phase 8. If hardware is unavailable, record the gap explicitly and keep automatic quality conservative.

Keep Three.js, React Three Fiber, drei and the existing postprocessing stack. Preserve data-driven geometry, seat IDs, availability, pricing and public callbacks. Put venue-specific artwork and parameters in optional presentation data. Keep simulation and venue generation independent of WebGL.

## 1. Visual direction

These descriptions capture the three reference images so work can proceed without the original chat attachments. Use Seatly branding and original artwork. Compare silhouettes, lighting, legibility and depth at matching camera angles. The references are photographs of a laptop screen, so avoid reproducing screen glare, blur or clipped whites.

| View            | Composition and lighting                                                                                                                                             | What must remain clear                                                                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Aerial overview | Three-quarter view from above. Bright striped green pitch, cool teal seating, dark roof, warm concourse and exterior pools of light. A dim city surrounds the venue. | Both tiers, section boundaries, entrances, active sections and the entire stadium silhouette within the available space. |
| Focused section | Repeated seat backs, aisles, pale concrete, railings and a warm hospitality band between tiers. A venue mosaic spans the distant stand.                              | Availability, accessible positions, selected outlines, occupied seats and prices even when bloom is off.                 |
| View from seat  | Natural seated eye height, pitch near the center, visible near rows, a luminous roof rim, deep blue-violet sky and warm floodlights.                                 | Real sightlines, near obstructions, goals, pitch markings and an obvious way back.                                       |

Use the existing night palette and ACES treatment as the starting point. Keep the pitch brighter than the stands and the city dimmer than the facade. Confine strong glow to lamps and signage. Avoid a full-screen haze that weakens the interactive colors.

**Proposed design change.** In overview, use restrained architectural seat colors and an optional “AURORA” mosaic, with section availability and accessible areas clearly indicated. In a focused section, show the functional palette from `DESIGN.md` immediately. Keep selected seats recognizable in every selection view. Preserve a secondary non-color cue for each state. Compare this treatment with the current always-visible availability colors before changing the default. Document the chosen behavior in `DESIGN.md`.

## 2. Baseline and evidence

The following observations come from source inspection and an in-memory run of the venue and geometry generators. The rendered build could not be visually inspected during this review. No physical-device frame rates, thermal readings or GPU timings have been measured.

| Item           | Observed baseline                                                                                               | Engineering implication                                                                                                               |
| -------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Aurora Park    | 20,364 seats, 32 sections, two tiers. `L-N2` has 676 seats.                                                     | Use the actual fixture and a deterministic availability snapshot for comparisons.                                                     |
| Seat rendering | One instanced mesh of 12-triangle boxes, with frustum culling disabled.                                         | 244,368 seat triangles, about 86% of the base geometry. Keep instancing and compare spatial batching against the current single draw. |
| Base scene     | Approximately 283,516 triangles including seats, shell, roof, pitch, markings and four pylons.                  | This geometry count excludes selection overlays, picking, postprocessing and extra passes. Measure real per-frame work separately.    |
| Lighting       | Four warm spotlights, cool ambient fill, emissive panels and ACES. Dynamic shadows are off.                     | Add depth with static shading first. Retain the current visual balance as a comparison.                                               |
| Quality        | Default high. Medium and high both allow DPR 2 and run bloom. Low uses DPR 1 without the composer.              | Reducing bloom intensity alone provides little relief. Change actual pixel count and effects.                                         |
| Interaction    | A 1 × 1 GPU ID target, depth occluders, synchronous readback and a possible second pass on a focused-seat miss. | Profile pointer motion separately from orbiting. Preserve correct hit testing through all quality changes.                            |
| Seat preview   | The inspected demo records the seat ID through `onViewSeat`.                                                    | Check for newer camera work before adding a preview state or changing the callback contract.                                          |

### Camera regression to address first

A projection of the generated seat centers through the initial perspective camera produced the following counts. These geometric checks omit occlusion and HUD coverage. Repeat them with the current code before tuning the camera.

| Canvas size in CSS pixels | Centers inside the frame | Share |
| ------------------------- | -----------------------: | ----: |
| 1366 × 768                |                   20,364 |  100% |
| 1024 × 768                |                   20,364 |  100% |
| 768 × 1024                |                   10,488 | 51.5% |
| 390 × 844                 |                    6,018 | 29.6% |
| 360 × 800                 |                    5,844 | 28.7% |

At 390 × 844, even the current maximum distance leaves 7,247 centers outside the frame at the initial orientation. Recalculate the zoom limit and clipping planes together with the overview pose.

## 3. Proposed budgets and quality policy

Treat these as starting targets for production builds. Revise them using recorded device results. The release floor is a usable selection flow with sustained motion around 30 FPS on the entry hardware below. Aim for 60 FPS where practical.

| Representative test device     | Starting quality to evaluate | Target during movement    |
| ------------------------------ | ---------------------------- | ------------------------- |
| Entry Android phone            | Low                          | 30 FPS                    |
| Midrange Android phone         | Medium                       | 30–45 FPS                 |
| iPhone 12 or comparable device | Medium / high                | 45–60 FPS                 |
| Laptop with Intel UHD 620      | Low / medium                 | 30 FPS                    |
| Laptop with Intel Iris Xe      | Medium / high                | 45–60 FPS                 |
| Desktop with a discrete GPU    | High / optional ultra        | 60 FPS on a 60 Hz display |

- **Frame pacing.** Target a 95th-percentile active frame interval of 33.3 ms or less on entry devices. Record median, p95, p99 and long stalls. For the 60 FPS goal, inspect performance against a 16.7 ms frame budget. Measure startup separately.
- **Interaction.** Target p95 under 100 ms from a hover or tap to visible feedback. Never sacrifice seat identity or click accuracy to improve a frame-time number.
- **Transfer.** Target at most 3 MB of additional compressed visual assets before the first usable overview. Measure JavaScript, total transfer, decoded texture memory and time to first usable interaction separately. Defer close-up assets.
- **Idle and heat.** Once camera damping, loading and transitions settle, the scene should stop rendering continuously. Repeat the selection journey for ten minutes and compare the first and last minute.
- **Resilience.** Keep a usable 2D path for unavailable or lost WebGL contexts. Preserve selections through quality changes, resize, failed optional assets and view transitions.

### Presets

Keep the existing public names `low`, `medium` and `high`. Add `auto` as a policy that chooses a preset. Consider `ultra` only after the first three meet their targets. Expose explicit overrides in the dev route for reproducibility.

| Feature                               | Low                                 | Medium                                         | High                                | Optional ultra               |
| ------------------------------------- | ----------------------------------- | ---------------------------------------------- | ----------------------------------- | ---------------------------- |
| Maximum DPR                           | 1.0                                 | 1.25                                           | 1.5                                 | 2.0                          |
| Static shadows, striped turf and ACES | Yes                                 | Yes                                            | Yes                                 | Yes                          |
| Bloom                                 | Local halos only                    | Reduced-resolution glow if measured affordable | Mipmapped bloom                     | Higher quality if justified  |
| Seat detail                           | Nearest visible group               | Focused section                                | Focused and nearby groups           | Larger close-up range        |
| Exterior                              | Dim city panorama and simple ground | Add lit concourse                              | Add facade depth and distant detail | Additional near detail       |
| Suggested maximum texture edge        | 512 px                              | 1024 px                                        | 2048 px                             | 2048 px                      |
| Live shadow maps                      | Off                                 | Off                                            | Off                                 | Optional measured experiment |

Use the smaller of device DPR, preset cap and a measured total-pixel cap. Keep DOM text and controls at native resolution. Verify composer targets actually shrink when the preset changes. A full-screen pass at DPR 2 touches four times the pixels of DPR 1 at the same CSS size.

### Adaptive behavior to prototype

1. Start `auto` at medium with a conservative pixel budget. Keep a manual override deterministic. Retain the current default until automatic mode passes regression tests.
2. Sample active frame intervals only. Exclude background tabs, demand-render idle gaps, initial shader warmup and context restoration from the controller. Report stalls separately.
3. As a first experiment, step down after two consecutive two-second active windows above the current target by 20%. Step up only after eight seconds of headroom below 80% of the target interval. Apply a five-second cooldown after a change. Tune thresholds against display refresh and actual devices. A 60 Hz display can test an upgrade with a short trial when frame intervals are refresh-limited.
4. Reduce internal resolution first, then bloom cost, then distant geometry. If measurements indicate a CPU or picking bottleneck, fix that path directly. Avoid frequent renderer reallocations and shader compilation during a gesture.
5. Do not remount the canvas or recreate the interaction store when changing quality. Preserve camera, hover, selected IDs and focus. When the tab returns, discard the stale timing interval.

## 4. Implementation phases

Paths below are relative to [packages/seat-picker/src](../packages/seat-picker/src/) unless specified. Names for new helpers are suggestions. Prefer extending existing code where it already solves the task. Estimates cover one developer and include testing. Re-estimate after the prototype.

### Phase 1 — Measurements, camera and performance controls · 2–3 days

**Start with** `SeatPicker.tsx`, `StadiumCanvas.tsx`, `CameraRig.tsx`, `camera.ts`, `camera-focus.ts`, `quality.ts`, `picking/PickingLayer.tsx`, `InteractionLayer.tsx` and [the demo route](../apps/demo-shop/src/app/dev/stadium/).

- [ ] Add an opt-in development overlay or trace showing active frame intervals, drawing-buffer size, DPR, preset, visible seat groups, draw calls, triangles, texture count, picking passes and readback duration. Aggregate all render passes within a frame. Keep profiling overhead out of the normal picker.
- [ ] Capture the existing low, medium and high presets using the test journey in section 5. Separate the cost of the composer, pointer movement, camera motion and seat selection.
- [ ] Write projection tests for portrait, landscape, embedded containers and resize. Fit the projected roof, tiers and important lamp edges into the usable canvas after HUD insets. Start around 25–35° horizontal rotation and 45–55° elevation on wide screens. Try aligning the long axis vertically on phones. Derive the final distance from the limiting field of view and projected bounds.
- [ ] Recompute min/max distance and near/far planes. Keep the focused-sector framing responsive. Provide a return-to-overview pose after orientation changes. Respect reduced motion.
- [ ] Introduce the quality policy as a pure, testable function. Update preset parsing, exports, documentation and tests together. Preserve existing explicit preset behavior where possible.
- [ ] Enable demand rendering behind a development switch. Request frames on pointer and touch input, camera changes, transitions, asset readiness, hover, selection, availability, resize and quality changes. The current picker marks a ref dirty on pointer move. That alone cannot wake an idle canvas.
- [ ] Verify touch input with no preceding hover event. Resolve the current tap coordinates before committing a selection. If readback stalls are significant, prototype coalesced hover requests or asynchronous reads with stale-result rejection. Maintain accurate click and tap handling.
- [ ] Add an early renderer capability and failure boundary so a failed WebGL initialization can reach the fallback in phase 8.

**Acceptance.** All generated seat centers fit the overview at the five baseline sizes before occlusion. Verify the roof and HUD visually. Dragging never selects, tapping from idle works, and explicit presets remain reproducible. An idle camera stops drawing and wakes reliably. Save baseline metrics before proceeding.

### Phase 2 — Pitch and field detail · 1–2 days

**Start with** `structure/Pitch.tsx` and `structure/geometry.ts`.

- [ ] Replace the flat green surface with alternating mowing bands, subtle seeded variation and a gentle brightness gradient. Use pitch-local coordinates so the texture follows field dimensions.
- [ ] Use a small repeating texture with mipmaps or a simple procedural material. Fade fine noise at a distance. Keep line markings readable without z-fighting or shimmering during orbit.
- [ ] Add a grass apron, goals, light net geometry or an alpha-tested net texture, corner flags and perimeter boards. Defer close-up net detail until it is visible. Batch repeated elements.
- [ ] Keep field measurements, seat coordinates and camera targets unchanged. Drive sport-specific details from venue data.

**Acceptance.** The pitch is the focal point in the overview, stripes remain visible in low quality, and lines and nets hold up from the seat camera. The pitch introduces no new full-screen pass.

### Phase 3 — Static shading and floodlights · 3–5 days

**Start with** `NightLighting.tsx`, `tone-map.ts`, `structure/Floodlights.tsx`, `structure/StadiumStructure.tsx` and `structure/geometry.ts`.

- [ ] Prototype ambient occlusion using vertex colors or generated shading masks on risers, tread edges, walls and the underside of the roof. Compute these once per venue configuration. Add UVs if the chosen lightmap technique requires them. The inspected profile sweep generates positions and normals only.
- [ ] Create soft contact shadows along seat rows, at the foot of the facade and under overhangs using a shared mask, atlas or batched shading. Avoid a separate mesh or draw call per seat. Match the mask to actual empty aisles and accessible spaces.
- [ ] Keep the existing four spots for the first comparison. Add repeated emissive lamp clusters along the roof rim, with inexpensive local halos in low mode. Compare fewer real lights plus static illumination against the existing spots.
- [ ] Tune the warm architectural lights against the cool ambient fill. Use the current bloom threshold of 1.5 as a starting point. Check that white markings and selected seats do not bloom. Keep ACES applied exactly once with and without the composer.
- [ ] Reserve any live shadow experiment for a separate high-end comparison. Limit casters to simplified structural meshes. Update shadow maps only when needed. Reject the experiment if it misses the budget or adds no visible benefit.

**Acceptance.** The under-roof area, rows and facade read as separate layers without dynamic shadows. Occupied and accessible seats stay distinguishable in the darkest section. Switching presets does not cause a large background or exposure jump.

### Phase 4 — Venue architecture · 4–6 days

**Start with** `structure/StadiumStructure.tsx`, `structure/geometry.ts`, `StadiumScene.tsx` and `picking/occluder.ts`.

- [ ] Build one full architectural bay beside the prototype section. Include facade depth, structural pillars, roof supports, a hospitality band, concourse windows and warm recessed lighting.
- [ ] Add stairs, railings, aisle markings, entrance tunnels and section signs where the generated layout permits. Request explicit venue-data changes for true openings that affect seat positions. Never silently erase or relocate bookable seats.
- [ ] Add thin LED ribbons between tiers, restrained venue signage and a readable exterior name. Share textures and materials. Keep decorative panels static while idle.
- [ ] Instance repeated bays and merge compatible static pieces by material and spatial group. Decide which objects should block picking. Add simplified depth occluders for physical barriers and exclude decorative glow from the ID pass.
- [ ] Review camera paths for collisions, near-plane clipping, obstructed upper seats and accidental views behind walls.

**Acceptance.** The venue has a distinct exterior silhouette and believable scale from all three cameras. Railings and solids cannot expose clickable seats through walls. Transparent signage and halos never steal input.

### Phase 5 — Instanced seat detail and visual states · 3–5 days

**Start with** `SeatField.tsx`, `seat-colors.ts`, `SelectionOutline.tsx`, `SectionOutline.tsx` and `picking/PickingLayer.tsx`.

| Projected size / situation         | Geometry treatment                          | First triangle budget per chair |
| ---------------------------------- | ------------------------------------------- | ------------------------------: |
| Small in the overview              | Simple folded silhouette or compact proxy   |                             4–8 |
| Approaching a section              | Distinct seat and back                      |                           20–40 |
| Focused section                    | Curved back, shaped base and softened edges |                          60–120 |
| Immediately beside the seat camera | Detailed shell and mounting hardware        |                         150–300 |

- [ ] Build reusable geometry per detail level. Use projected size and the active view to select detail for groups. Add different entry and exit thresholds to prevent flicker. Do not create a React component or a separate LOD object for every seat.
- [ ] Compare one overview batch plus a detailed focus batch with spatial batches by section or row group. Compute correct group bounds for culling, including selected scale and outlines. Suppress duplicate silhouettes. Keep the lower-cost design that passes the visual review.
- [ ] Preserve the global seat index across local instance buffers, picking IDs, selection, availability and accessible flags. Keep simplified picking proxies aligned with the visible chairs. Update the selection outline to follow the new chair shape.
- [ ] Profile color and matrix updates when toggling one seat. Patch changed ranges if full-buffer work is measurable. Keep live availability authoritative during camera and detail transitions.
- [ ] Prototype the optional teal-and-ivory mosaic using per-instance colors derived from a venue-provided mask. Keep interactive state precedence, selected outlines, labels and non-color cues intact.

**Geometry check.** With 676 chairs at 80 triangles and the other 19,688 at six, the seat geometry totals 172,208 triangles. This illustrative count excludes duplicate transition geometry, extra passes and draw-call overhead. Verify the actual cost.

**Acceptance.** Switching detail never moves a seat, changes its ID, creates duplicate geometry or clears a selection. Check lower, upper, corner and accessible sections. Hover and click must target the same seat before and after a quality change.

### Phase 6 — City, concourse and sky · 2–4 days

**Start with** `StadiumScene.tsx`, `NightLighting.tsx`, `camera.ts` and new environment components as needed.

- [ ] Anchor a simple textured ground to the stadium footprint. Include paving, subtle parking patterns, an exterior shadow and warm pools of light at entrances.
- [ ] Add a distant night panorama, sparse window lights and a blue-violet sky gradient. Use a small number of batched layers where parallax improves the orbit. Keep the horizon stable from seat height.
- [ ] Add light distance fog only to distant scenery. Check existing far-plane limits and background compensation before extending the camera range. Avoid transparent layers that repeatedly cover the full screen.
- [ ] Load optional detail progressively. Keep a convincing gradient and ground treatment if a texture fails. Use original or properly licensed assets and record their source.

**Acceptance.** The stadium looks grounded at the initial pose. A full orbit has no visible panorama seam, floating ground or clipping. Background clicks still behave as empty space. The city remains subordinate to the pitch.

### Phase 7 — View from the selected seat · 3–5 days

**Start with** `CameraRig.tsx`, `camera-focus.ts`, `SeatPicker.tsx`, `interaction/store.ts`, the seat-view callback and demo integration.

- [ ] Reuse an existing preview implementation if present. Otherwise add an explicit seat-preview state carrying the stable seat ID and a return pose. Keep host callback behavior compatible and define who owns preview navigation.
- [ ] Derive the eye pose from generated seat position, row height and orientation. Start with an adjustable seated eye offset around 1.15 m above the row tread. Calibrate it against the final chair geometry, including accessible positions. Aim toward the pitch center.
- [ ] Tune the near plane to prevent the camera clipping through nearby rows. Hide only the viewer's own chair when required. Preserve real obstructions, railings and adjacent seats. Limit rotation to a natural range and prevent translation through the venue.
- [ ] Offer a visible preview action for touch and keyboard alongside existing pointer actions. Use a smooth 600–900 ms transition where safe, with a reduced-motion alternative. Keep Back and Escape predictable.
- [ ] Load nearby detail before exposing the close view where practical. Use the current detail level if assets are delayed. Restore focus, camera, section and valid selections on return. Handle a seat becoming unavailable during preview.

**Acceptance.** Compare front and rear rows, an upper corner, a central lower seat and an accessible position. Sightlines must vary with the real seat. The user can leave preview without losing valid selections, totals or keyboard focus.

### Phase 8 — Device validation, fallback and release · 3–5 days

- [ ] Test the production build on physical devices using section 5. Include Safari on iOS, Chrome on Android and a desktop browser on integrated graphics. Track device, browser, power mode, screen size, actual DPR and quality.
- [ ] Inspect transfer sizes and decoded memory. Evaluate GPU-compressed textures such as KTX2 only when savings justify the decoder and fallback cost. Release geometries, textures, targets and listeners correctly when switching venues or unmounting.
- [ ] Provide a keyboard-accessible 2D list of sections, availability, prices and selectable seats using the same venue and selection state. Cover WebGL initialization failure, context loss and optional asset failures. Keep a clear recovery path.
- [ ] Compare all presets, check reduced motion and verify that colors and alternative cues remain readable over the actual rendered background. Check contrast, 44 × 44 CSS pixel controls and screen-reader announcements.
- [ ] Update the design documentation and record material rendering or public API decisions in an ADR. Keep manual quality modes available for diagnosis. Enable automatic mode by default only after validation.

**Acceptance.** Document which devices meet the targets, which degrade gracefully and which remain untested. Ensure the picker still works if advanced effects are disabled. Remove unused experimental code once the replacement is accepted.

**Planning estimate** — 21–35 developer-days across all phases, including the prototype work within those phases. This is a preliminary estimate. Revisit it after measuring the prototype, especially if the seat-preview or 2D flow requires additional product work.

## 5. Repeatable verification

### Prototype decision

Use Aurora Park with availability seed `1`. Pick the first available regular seat near the center of `L-N2` and record its ID. Use the same ID and poses for every comparison. Keep prototype-only section filters in the demo or test harness.

1. Capture the current renderer and the prototype at identical sizes in low, medium and high. Record the overview, focused section and seat camera. Mark any missing baseline view as unavailable.
2. Include one lit facade bay, one detailed seating block, the upgraded pitch, static contact shadows, representative roof lights and a simple skyline. Keep the rest of the venue visible so the baseline load remains realistic.
3. Compare image quality and active frame times with bloom off and on, distant detail reduced and full, and picking idle and active. Change one variable per comparison.
4. If the prototype is slow, isolate pixel cost by lowering DPR, geometry cost by reducing distant seat detail, and interaction cost by comparing the same motion with and without hover work in the diagnostic build. Restore picking for every acceptance run.
5. Expand only after confirming that the low preset still conveys match-night lighting, the selected chair is unmistakable, the camera fits a phone, and the tested entry hardware meets the frame and input targets. Record outstanding risks if a device has yet to be tested.

### Test journey

Run at least three comparable trials per device and preset. Separate cold load from warm-cache navigation. Use a production build for timing, keep instrumentation lightweight and close unrelated profiling tools for the final run.

| Step | Action                                                                                   | Evidence                                                                          |
| ---- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 1    | Open the stadium demo with a cold cache. Wait for the first usable overview.             | Transfer, first interaction time, screenshot and errors.                          |
| 2    | Orbit for 15 seconds, then let the camera settle for 10 seconds.                         | Active frame intervals, draw calls, triangles and idle frame count.               |
| 3    | Sweep or tap across sections, focus on `L-N2`, then switch to an upper section and back. | Input delay, correct IDs, occlusion and camera transitions.                       |
| 4    | Select the recorded seat, inspect it, return and change quality while selected.          | Before/after screenshots, stable ID, outline, count, total and callback behavior. |
| 5    | Rotate the phone or resize the embed. Repeat from an accessible section.                 | Framing, touch targets, keyboard navigation and preserved state.                  |
| 6    | Repeat the journey for ten minutes. Test a failed texture and WebGL loss separately.     | Heat-related slowdown, memory trend, recovery and 2D continuity.                  |

### Automated coverage and commands

- **Unit tests** — camera bounds at all listed sizes, near/far limits, quality thresholds and cooldown, ignored timing gaps, deterministic geometry, instance-to-seat mapping, selected-state precedence, culling bounds and preview return pose.
- **Browser tests** — extend [stadium.spec.ts](../apps/demo-shop/e2e/stadium.spec.ts) and [picker.spec.ts](../apps/demo-shop/e2e/picker.spec.ts). Cover the first tap from idle, dragging, section switching, occupied and accessible seats, selection limits, resize, reduced motion, preview return and failed WebGL. Update tests that assume default high when introducing auto. Replace camera-dependent hover coordinates with stable fixture projections where necessary.
- **Visual comparisons** — use the same viewport, seed, camera, quality and settled state. Capture clean screenshots without debug text. Review both the no-bloom path and the composer path. Use tolerant comparisons for GPU differences.
- **Physical hardware** — the inspected Playwright configuration uses software WebGL. Treat those runs as correctness checks. Use real GPUs for performance conclusions.

Run the repository checks in the implementation worktree.

```sh
pnpm test
pnpm lint
pnpm format:check
pnpm typecheck
pnpm build
```

Run the browser suite when its configured server belongs to the implementation worktree. The inspected configuration reuses port 3000. If another checkout owns that port, isolate both the test server and base URL before running it.

```sh
pnpm --filter @seatly/demo-shop test:e2e
```

### Results template

Record one row per configuration. Include the commit, browser version, device model, GPU where known, viewport, DPR, cache state and timing method alongside each run. Leave unavailable measurements marked as unmeasured.

| Device / browser      | Preset / DPR | Median FPS | p95 frame ms | p95 input ms | Added MB | Minute 1 / 10 FPS | Result   |
| --------------------- | ------------ | ---------: | -----------: | -----------: | -------: | ----------------- | -------- |
| Entry Android         | Low          |          — |            — |            — |        — | —                 | Untested |
| Midrange Android      | Auto         |          — |            — |            — |        — | —                 | Untested |
| iPhone / Safari       | Auto         |          — |            — |            — |        — | —                 | Untested |
| Integrated GPU laptop | Low / auto   |          — |            — |            — |        — | —                 | Untested |
| Desktop GPU           | High         |          — |            — |            — |        — | —                 | Untested |

## 6. Handoff checklist

- [ ] Three reference views captured at desktop and phone sizes, with low and high quality comparisons.
- [ ] Baseline and final performance measurements attached, including skipped devices and unresolved regressions.
- [ ] Selection, pricing, seat IDs, accessibility, touch, keyboard, preview and fallback journeys verified.
- [ ] No dependency on continuous rendering for a static scene. No dynamic shadows required for the low preset.
- [ ] Public API changes, asset licenses, quality overrides and any remaining limitations documented.
- [ ] Each implementation task reports changed files, tests run, measured impact, known gaps and the next smallest useful task.

## Technical references

- [Three.js shadow techniques](https://threejs.org/manual/pages/shadows.html) covers shadow-map cost, precomputed lighting and simulated shadows.
- [React Three Fiber performance guidance](https://r3f.docs.pmnd.rs/advanced/scaling-performance) covers demand rendering, invalidation, instancing and adaptive quality.
- [Three.js MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html) documents lighting maps, ambient occlusion and material controls.
