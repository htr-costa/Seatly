# Seatly

An embeddable 3D seat picker for ticketing. Open the stadium as a cinematic night scene, hover sections, zoom in, pick an available seat, and see the view from that seat before you pay.

## The problem

Ticket buyers choose seats on a flat 2D map and only discover the view after buying, often to disappointment. Seatly shows every available seat, its price and its view before the choice is made.

## What the demo shows

Seatly is a portfolio project with a public demo. The planned demo includes:

- Two hand-made fictional venues: a football stadium and a basketball arena.
- Section hover, zoom, seat availability (available seats in green), price and area, and a "view from seat" preview.
- A small example shop (events, event page, seat picker, simulated checkout) that hosts the picker in a realistic context.

There is no real sales backend: payments, accounts and inventory are all simulated.

## Status

Works today: the full picking journey in Aurora Park, a fictional stadium with 41,960 seats in three rings. The home page of the demo shop opens the stadium at night; hovering a section lights its free seats and shows its price, a click flies to it, a click on a seat flies into its view, and the way back keeps the selection. Mouse, touch and keyboard all do the whole journey, and a list replaces the scene when WebGL is missing. The buy button hands the selection to the host page, which shows a simple confirmation.

Pending: the basketball arena, the shop pages, a mock API and the checkout. The target of 60 fps on integrated GPUs is designed for but not yet measured on such a machine; see [Performance](#performance).

## Stack

TypeScript, Next.js (App Router), React Three Fiber, three.js, postprocessing, pnpm workspaces, Vitest and Playwright. See [ADR 0001](docs/adr/0001-tech-stack.md) for the choices, [ADR 0004](docs/adr/0004-rendering-stack.md) for versions and [ADR 0005](docs/adr/0005-scene-as-three-objects.md) for how the scene is built.

## Structure

- `packages/venue-core`: venue schema, validation, geometry generation, price zones, seat queries.
- `packages/seat-picker`: the embeddable 3D picker component: scene, camera, picking, interface and list fallback.
- `apps/demo-shop`: the example shop (Next.js). Mock API and checkout are planned.

## Getting started

Requires Node >=26 and pnpm. pnpm is pinned via `packageManager` in `package.json`; install it with `npm i -g pnpm` (Node 25+ no longer ships corepack).

```sh
pnpm install     # also installs the git hooks
pnpm dev:shop
```

Then open http://localhost:3000. `/dev/stadium` shows the same picker with a readout for diagnostics. Both accept `?quality=auto|high|medium|low` (default `auto`) and `?debug=1`, which exposes `window.__seatly` to scripts.

For the real speed, use a production build: `pnpm build`, then `pnpm --filter @seatly/demo-shop start`.

## Using the picker

```tsx
<SeatPicker
  venue={venue} // generateVenue(config)
  availability={availability} // one byte per seat, 0 is taken
  event={event}
  onSelectionChange={(seats) => {}}
  onContinue={(seats) => {}} // the buy button: ids, labels and prices
/>
```

It fills its container and adapts to the container's size, not the window's.

## Tests

```sh
pnpm test
pnpm --filter @seatly/demo-shop exec playwright install chromium   # once
pnpm --filter @seatly/demo-shop test:e2e
```

The end-to-end tests run the whole journey with mouse, touch and keyboard, every quality preset, reduced motion and the list without WebGL. They use the real GPU, so they run locally only, not in `pnpm test` or CI. They reuse a dev server on port 3100 or start one.

## Performance

`apps/demo-shop/tools` has three scripts for the picture and its cost:

- `capture.mjs` saves fixed camera poses as PNG, to compare changes side by side.
- `perf.mjs` measures GPU and CPU time per frame, draw calls, triangles and texture memory of a production build, per preset and view.
- `record.mjs` records the whole journey as a video (needs ffmpeg).

Per frame at 1920x1080 on an RTX 5070, production build, vsync off (median):

| Preset | View     | GPU ms | CPU ms | Draw calls | Triangles | Textures |
| ------ | -------- | ------ | ------ | ---------- | --------- | -------- |
| low    | overview | 0.26   | 0.3    | 142        | 294 k     | 3.5 MB   |
| low    | section  | 0.21   | 0.2    | 55         | 213 k     | 3.5 MB   |
| low    | seat     | 0.35   | 0.2    | 124        | 464 k     | 3.5 MB   |
| medium | overview | 0.38   | 0.4    | 153        | 294 k     | 101 MB   |
| medium | section  | 0.41   | 0.3    | 66         | 428 k     | 117 MB   |
| medium | seat     | 0.48   | 0.3    | 136        | 585 k     | 117 MB   |
| high   | overview | 0.45   | 0.4    | 157        | 294 k     | 149 MB   |
| high   | section  | 0.49   | 0.3    | 70         | 428 k     | 164 MB   |
| high   | seat     | 0.62   | 0.3    | 139        | 756 k     | 164 MB   |

An idle picker draws no frames. These numbers compare versions and presets; a fast GPU says little about a slow one, and no integrated GPU or phone was measured yet.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Design decisions are recorded in [docs/adr](docs/adr), the visual language in [DESIGN.md](DESIGN.md), and the agent workflow in [docs/agent-workflow.md](docs/agent-workflow.md).
