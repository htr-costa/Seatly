import { describe, expect, it } from "vitest";
import { isValidBranchName } from "./check-branch-name.mjs";

describe("isValidBranchName", () => {
  it.each([
    "feat/seat-picker",
    "docs/project-docs",
    "chore/tooling-base",
    "fix/hover-flicker-2",
    "main",
    "dependabot/npm_and_yarn/vite-5.1",
    "renovate/vite-5.x",
  ])("accepts %s", (name) => {
    expect(isValidBranchName(name)).toBe(true);
  });

  it.each(["Feature/MyStuff", "fix_bug", "feat/", "feat/Two Words", "wip", "feat/UPPER"])(
    "rejects %s",
    (name) => {
      expect(isValidBranchName(name)).toBe(false);
    },
  );
});
