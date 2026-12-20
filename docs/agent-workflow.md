# Agent workflow

Seatly is built by one developer with Claude Code agents. A strong model plans and reviews, a cheaper model implements.

## Roles

| Role        | Model tier                   | Responsibility                                                  |
| ----------- | ---------------------------- | --------------------------------------------------------------- |
| Planner     | Strongest                    | Turns a goal into small, ordered tasks with exact requirements. |
| Implementer | Cheaper                      | Implements one task test-first, runs checks, commits.           |
| Reviewer    | `.claude/agents/reviewer.md` | opus                                                            | Read, Grep, Glob only; the controller provides the diff as a file |

Agents are defined in `.claude/agents/`. All agents read `CLAUDE.md`, and `DESIGN.md` before UI work.

| Agent       | File                            | Model  | Tools                                                             |
| ----------- | ------------------------------- | ------ | ----------------------------------------------------------------- |
| Planner     | `.claude/agents/planner.md`     | opus   | Read, Grep, Glob only                                             |
| Implementer | `.claude/agents/implementer.md` | sonnet | read, edit, write, Bash                                           |
| Reviewer    | `.claude/agents/reviewer.md`    | opus   | Read, Grep, Glob only; the controller provides the diff as a file |

## Per-task cycle

1. The planner writes the task: files, interfaces, exact values, acceptance checks.
2. The implementer creates or uses the task's branch, writes a failing test, makes it pass, and runs `pnpm test`, `pnpm lint`, `pnpm format:check` and `pnpm typecheck`.
3. The implementer commits with a Conventional Commit message and reports what was done and any concerns.
4. The reviewer checks the diff against the task and conventions. Findings go back to the implementer.
5. Once approved, the branch is pushed and a PR is opened. It is squash merged into `main`.

## Stacked branches

Each task is one branch and one PR. A task's branch starts from the previous task's branch when it depends on it, so PRs are stacked. Merge them in order; after a squash merge, rebase the next branch onto `main`.

## Orca worktrees

Use one Orca worktree per branch/PR. The worktree isolates files and running processes, so the implementer of one task never disturbs the reviewer of another. Remove the worktree once its PR is merged.
