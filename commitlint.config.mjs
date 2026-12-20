export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "type-enum": [
      2,
      "always",
      ["feat", "fix", "docs", "chore", "refactor", "test", "ci", "perf", "style"],
    ],
    "header-max-length": [2, "always", 72],
  },
};
