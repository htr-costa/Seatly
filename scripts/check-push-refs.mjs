import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isValidBranchName } from "./check-branch-name.mjs";

const ZERO_SHA = /^0+$/;
const HEADS = "refs/heads/";

/**
 * Validates the ref lines git passes to a pre-push hook on stdin
 * (`<local ref> <local sha> <remote ref> <remote sha>`).
 * @param {string} input
 * @returns {string[]} error messages, empty when the push is allowed
 */
export function validatePushRefs(input) {
  const errors = [];
  for (const line of input.split(/\r?\n/)) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 4) continue;
    const [, localSha, remoteRef] = parts;
    if (ZERO_SHA.test(localSha)) continue;
    if (!remoteRef.startsWith(HEADS)) continue;
    const branch = remoteRef.slice(HEADS.length);
    if (branch === "main") {
      errors.push("Direct pushes to main are not allowed. Open a pull request instead.");
    } else if (!isValidBranchName(branch)) {
      errors.push(
        `Invalid branch name: "${branch}". Use type/short-kebab-case-description ` +
          "(feat|fix|docs|chore|refactor|test|ci|perf|style).",
      );
    }
  }
  return errors;
}

function main() {
  const errors = validatePushRefs(readFileSync(0, "utf8"));
  for (const e of errors) console.error(e);
  process.exit(errors.length > 0 ? 1 : 0);
}

const isDirectRun =
  process.argv[1] !== undefined &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));

if (isDirectRun) main();
