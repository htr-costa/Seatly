import { describe, expect, it } from "vitest";
import { validatePushRefs } from "./check-push-refs.mjs";

const Z = "0000000000000000000000000000000000000000";
const A = "1111111111111111111111111111111111111111";
const line = (remote: string, local = A) => `${remote} ${local} ${remote} ${Z}`;

describe("validatePushRefs", () => {
  it("rejects a push to main", () => {
    const errors = validatePushRefs(line("refs/heads/main"));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/pull request/i);
  });
  it("accepts a valid branch", () => {
    expect(validatePushRefs(line("refs/heads/feat/ok"))).toEqual([]);
  });
  it("rejects an invalid branch name", () => {
    expect(validatePushRefs(line("refs/heads/Bad_Name"))).toHaveLength(1);
  });
  it("ignores deletions", () => {
    expect(validatePushRefs(line("refs/heads/Bad_Name", Z))).toEqual([]);
    expect(validatePushRefs(line("refs/heads/main", Z))).toEqual([]);
  });
  it("ignores tags and empty input", () => {
    expect(validatePushRefs(line("refs/tags/v1.0.0"))).toEqual([]);
    expect(validatePushRefs("")).toEqual([]);
  });
  it("reports every bad ref", () => {
    const input = [line("refs/heads/main"), line("refs/heads/Bad_Name")].join("\n");
    expect(validatePushRefs(input)).toHaveLength(2);
  });
});
