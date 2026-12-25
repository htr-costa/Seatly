# ADR 0001: Tech stack

## Status

Accepted. drei and the single `InstancedMesh` are replaced by ADR 0005. The picker keeps its state in a small store of its own (`interaction/store.ts`) instead of Zustand.

## Context

Seatly renders thousands of seats (about 10-20k for a stadium, 5k for an arena) in the browser, must run at 60 fps on a mid-range laptop with integrated GPU, and must be embeddable in other sites. It is built by one developer working with AI agents, so tooling should be mainstream and well documented.

## Decision

- TypeScript throughout.
- Next.js (App Router) for the demo shop, deployed on Vercel. The picker component itself must not depend on Next.js.
- React Three Fiber, drei and three.js for the 3D scene. Seats use instancing (a single `InstancedMesh`); availability is a separate data layer.
- Zustand for client state.
- pnpm workspaces for the monorepo.
- Vitest for logic tests; Playwright for end-to-end tests via a test hook. No visual regression tests in v1.
- Node >=26 (`engines` in `package.json`, `.nvmrc`).
- TypeScript is pinned to `~6.0` because typescript-eslint does not yet support TypeScript 7. Revisit when it does.

## Consequences

- Strong ecosystem and typing across scene, data and shop.
- R3F ties the picker to React; a web component wrapper is deferred.
- The TypeScript pin means we skip TS 7 features for now and must remember to revisit it.
- Rejected alternatives:
  - Raw three.js without React: more boilerplate and weaker fit with the shop UI.
  - Babylon.js: capable, but smaller React ecosystem and less familiar to the target audience.
  - npm or yarn: pnpm gives faster installs and strict dependency resolution for workspaces.
  - Jest: Vitest is faster and shares the Vite toolchain and TypeScript setup.
  - Cypress: Playwright has better multi-browser support and tooling for WebGL pages.
  - Redux: more ceremony than this state needs.
