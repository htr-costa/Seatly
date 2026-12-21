# Contributing

## Branches

Name branches `type/short-description-in-kebab-case`. Allowed types: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `ci`, `perf`, `style`.

Examples: `feat/section-hover`, `docs/project-docs`, `ci/github-actions`.

The name is checked by `scripts/check-branch-name.mjs` (run it with `pnpm check:branch`), by a git hook, and in CI. `main` and bot branches (dependabot, renovate) are accepted. Never commit directly to `main`.

Work is split into small tasks, one pull request per task. A branch may be stacked on the previous task's branch until that PR is merged.

## Commits

Commits follow [Conventional Commits](https://www.conventionalcommits.org/): `type(optional-scope): description`. Types are the same as for branches. The header is at most 72 characters.

```text
feat(seat-picker): highlight section on hover
fix: keep camera above the pitch when zooming
docs: add ADR for venue data model
ci: run typecheck in the pipeline
```

A message such as `fixed stuff` is rejected by commitlint locally (husky `commit-msg` hook) and in CI.

## Pull requests

- Use the pull request template.
- Keep it focused on one task, with a clear description of what and why.
- All checks in CI must pass: lint, format, typecheck, tests, the demo shop build, and the branch/commit convention checks.
- Update docs (and add an ADR for architectural decisions) when behavior or design changes.
- Pull requests are squash merged into `main`, so the PR title must itself be a valid Conventional Commit.

## Running the checks

```sh
pnpm install      # also installs git hooks
pnpm lint
pnpm format:check # pnpm format to fix
pnpm typecheck
pnpm test
pnpm build         # builds the demo shop
```

Line endings are LF everywhere. Write all code, docs, commits and PRs in English.
