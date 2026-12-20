# CLAUDE.md

Seatly is an embeddable 3D seat picker for ticketing (portfolio project). The repo is in early development: tooling, conventions and docs exist; product packages do not yet.

## Commands

- `pnpm install` installs dependencies and git hooks.
- `pnpm test` runs Vitest (`scripts/**/*.test.ts`).
- `pnpm lint` runs ESLint.
- `pnpm format:check` checks Prettier; `pnpm format` fixes.
- `pnpm typecheck` runs `tsc --noEmit`.
- `pnpm check:branch` validates the current branch name.

Run test, lint, format:check and typecheck before declaring work done.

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
- `packages/venue-core`: venue config types and validation (geometry and price zones to come).
- `docs/adr/`: architecture decision records.
- `docs/agent-workflow.md`: how agents work on this repo.
- `.github/`: CI workflow and pull request template.
- `.husky/`: git hooks (commit message and branch name checks).
- `DESIGN.md`: visual language and design tokens.
- `CONTRIBUTING.md`: human contributor guide.

Planned, not yet present:

- `packages/seat-picker`: embeddable 3D picker component.
- `apps/demo-shop`: demo shop with mock API and checkout.
