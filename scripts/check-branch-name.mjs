import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const CONVENTIONAL_BRANCH =
  /^(feat|fix|docs|chore|refactor|test|ci|perf|style)\/[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * @param {string} name
 * @returns {boolean}
 */
export function isValidBranchName(name) {
  if (name === "main") return true;
  if (name.startsWith("dependabot/") || name.startsWith("renovate/")) return true;
  return CONVENTIONAL_BRANCH.test(name);
}

function main() {
  const name =
    process.argv[2] ??
    execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim();

  if (!name) {
    console.error("Could not determine the branch name (detached HEAD?). Pass it as an argument.");
    process.exit(1);
  }

  if (!isValidBranchName(name)) {
    console.error(
      `Invalid branch name: "${name}".\n` +
        "Use type/short-kebab-case-description with type one of " +
        "feat|fix|docs|chore|refactor|test|ci|perf|style (e.g. feat/seat-picker).",
    );
    process.exit(1);
  }

  console.log(`Branch name OK: ${name}`);
}

const isDirectRun =
  process.argv[1] !== undefined &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));

if (isDirectRun) main();
