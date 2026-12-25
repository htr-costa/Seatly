# ADR 0004: Rendering stack and workspace consumption

## Status

Accepted. ADR 0005 removes `@react-three/drei` and `@react-three/postprocessing`; ADR 0007 replaces the addendum.

## Context

The seat picker needs a React-based 3D renderer and a Next.js host app (ADR 0001). TypeScript is pinned to ~6.0 and must not be bumped, so every rendering dependency has to work with it. The picker and venue packages change together with the app, so publishing them is not worth the cost yet.

## Decision

The versions below were the latest stable releases compatible with TypeScript ~6.0 when this was written. None of them requires a different TypeScript version, and `pnpm install` reported no peer dependency warnings.

| Package                       | Version |
| ----------------------------- | ------- |
| `next`                        | 16.5.3  |
| `react`, `react-dom`          | 19.3.1  |
| `three`, `@types/three`       | 0.187.0 |
| `@react-three/fiber`          | 9.8.2   |
| `@react-three/drei`           | 10.7.9  |
| `@react-three/postprocessing` | 3.2.2   |

- Constraint: `@react-three/fiber` 9.8.2 accepts React `>=19 <19.4`, so React stays below 19.4 until fiber widens its range.
- Rendering dependencies are pinned to exact versions in `packages/seat-picker`; the demo shop pins `next`, `react` and `react-dom`.
- `@seatly/venue-core` and `@seatly/seat-picker` are consumed as TypeScript source through `workspace:*` dependencies and `exports` pointing at `src/index.ts`. Next.js compiles them via `transpilePackages`. There is no build or publish step.
- The canvas is a client component loaded with `next/dynamic` and `ssr: false`, so WebGL never runs on the server.
- CI runs `pnpm --filter @seatly/demo-shop build` as the `Build demo shop` job.

## Consequences

- No packaging pipeline to maintain while the packages are private.
- Upgrading React, three or fiber must keep the fiber peer range satisfied; TypeScript stays at ~6.0.
- Publishing the picker later will need a build step and an ADR.
- The Next.js build is a required check; the canvas itself is verified by eye and by local browser tests, not in CI.

## Addendum: postprocessing and quality presets

- Bloom uses `@react-three/postprocessing` (`EffectComposer` + `Bloom`, luminance threshold 1.5 so only the emissive lamps glow, not spot-lit seats). The `low` preset skips postprocessing entirely.
- The composer turns the renderer tone mapping off, so `high` and `medium` end the effect chain with `ToneMapping` (ACES filmic) to match the renderer default used by `low`. The composer also tone maps the clear color, so the background is pre-compensated (`composerBackground`) to look the same in every preset.
- `getQualitySettings(preset, devicePixelRatio)` in `packages/seat-picker` is the single place for DPR (clamped to 1 to 2), bloom and shadows. Shadows are off in all presets for now.
- `getCameraLimits(config)` derives the initial framing and orbit limits from the venue data, keeping the camera above the horizon.
- The Playwright smoke test lives in `apps/demo-shop/e2e` and runs locally only.
