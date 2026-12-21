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

Early development. Exists: venue generation (`venue-core`, fictional Aurora Park with about 20,000 seats) and a night-time 3D stadium scene at `/dev/stadium` (instanced seats, bowl, roof, pitch, floodlights, bloom, quality presets, orbit camera). Pending: section hover, seat selection, zoom to section, view from seat, the basketball arena, and the shop pages and checkout. The 60 fps target on integrated GPUs is not yet measured on real hardware. Also pending: a non-color cue for occupied seats (states currently differ by color only).

## Stack

TypeScript, Next.js (App Router), React Three Fiber + drei + three.js, Zustand, pnpm workspaces, Vitest and Playwright. See [ADR 0001](docs/adr/0001-tech-stack.md). Rendering versions are recorded in [ADR 0004](docs/adr/0004-rendering-stack.md).

## Structure

- `packages/venue-core`: venue schema, validation, geometry generation, price zones.
- `packages/seat-picker`: the embeddable 3D picker component (night scene, quality presets and camera limits; no interaction yet).
- `apps/demo-shop`: the example shop (Next.js). Mock API and checkout are planned.

## Getting started

Requires Node >=26 and pnpm. pnpm is pinned via `packageManager` in `package.json`; install it with `npm i -g pnpm` (Node 25+ no longer ships corepack).

```sh
pnpm install
pnpm test
```

`pnpm install` also installs the git hooks.

To see the stadium dev page:

```sh
pnpm --filter @seatly/demo-shop dev
```

Then open http://localhost:3000/dev/stadium. Add `?quality=high|medium|low` to pick a preset (default `high`; an unknown value falls back to `medium`). `low` turns off bloom and renders at DPR 1.

A local-only Playwright smoke test checks that the canvas renders without console errors:

```sh
pnpm --filter @seatly/demo-shop exec playwright install chromium   # once
pnpm --filter @seatly/demo-shop test:e2e
```

It is not run by `pnpm test` or CI (headless WebGL in CI is deferred). Port 3000 must be free or already serving this app. It needs port 3000: it reuses a dev server already running there, otherwise it starts `pnpm dev -p 3000`. It uses software WebGL.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Design decisions are recorded in [docs/adr](docs/adr), the visual language in [DESIGN.md](DESIGN.md), and the agent workflow in [docs/agent-workflow.md](docs/agent-workflow.md).
