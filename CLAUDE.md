# CLAUDE.md

Seatly is an embeddable 3D seat picker for ticketing (portfolio project). The repo is in early development: tooling, conventions, docs and the first product packages exist.

## Commands

- `pnpm install` installs dependencies and git hooks.
- `pnpm test` runs Vitest (scripts, packages and apps).
- `pnpm lint` runs ESLint.
- `pnpm format:check` checks Prettier; `pnpm format` fixes.
- `pnpm typecheck` runs `tsc --noEmit` over the root, `venue-core`, `seat-picker` and `demo-shop` projects.
- `pnpm dev:shop` starts the demo shop (open `/dev/stadium`); `pnpm build` builds it.
- `pnpm --filter @seatly/demo-shop test:e2e` runs the local-only Playwright smoke test (not in CI or `pnpm test`).
- `pnpm check:branch` validates the current branch name.

Run test, lint, format:check, typecheck and build before declaring work done.

## Conventions

- Write everything in the repo in English: code, docs, commits, PRs.
- Branches: `type/short-kebab-description`, types `feat|fix|docs|chore|refactor|test|ci|perf|style`.
- Commits: Conventional Commits, header at most 72 characters.
- Never commit to `main`. One PR per task; PRs are squash merged. Branches may be stacked.
- Use LF line endings.
- Use pnpm only. TypeScript is pinned to ~6.0 (see ADR 0001); do not bump it.
- Write a failing test first (TDD), then the code.
- Read `DESIGN.md` before touching any UI.
- Venue data is separate from rendering: the venue is described by data and the 3D scene only renders it (ADR 0002). Never put venue logic in rendering code.
- Record architectural decisions as ADRs in `docs/adr/` (copy `0000-template.md`).
- Do not commit secrets or `.env` files.
- The agent workflow (planner, implementer, reviewer) is in `docs/agent-workflow.md`.

## Structure

- `scripts/`: repo scripts and their tests (`check-branch-name.mjs`, `*.test.ts`).
- `docs/adr/`: architecture decision records.
- `docs/agent-workflow.md`: how agents work on this repo.
- `.github/`: CI workflow and pull request template.
- `.husky/`: git hooks (commit message and branch name checks).
- `DESIGN.md`: visual language and design tokens.
- `CONTRIBUTING.md`: human contributor guide.
- `packages/venue-core`: venue schema, validation, geometry, price zones.
- `packages/seat-picker`: embeddable 3D picker component (React Three Fiber).
- `apps/demo-shop`: Next.js demo shop; `/dev/stadium` is the stadium dev page.

Planned, not yet present: mock API and checkout in `apps/demo-shop`.
