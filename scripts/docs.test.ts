import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path: string): string => readFileSync(resolve(root, path), "utf8");

const files = [
  "README.md",
  "CONTRIBUTING.md",
  "CLAUDE.md",
  "DESIGN.md",
  "docs/adr/0000-template.md",
  "docs/adr/0001-tech-stack.md",
  "docs/adr/0002-venue-as-data.md",
  "docs/agent-workflow.md",
];
const adrs = files.filter((f) => f.startsWith("docs/adr/"));

describe("project docs", () => {
  it.each(files)("%s exists", (file) => {
    expect(existsSync(resolve(root, file))).toBe(true);
  });

  it("CLAUDE.md is short and has the required sections", () => {
    const text = read("CLAUDE.md");
    expect(text.split("\n").length).toBeLessThanOrEqual(150);
    for (const section of ["Commands", "Conventions", "Structure"]) {
      expect(text).toContain(section);
    }
  });

  it.each(adrs)("%s has the ADR sections", (file) => {
    const text = read(file);
    for (const section of ["Status", "Context", "Decision", "Consequences"]) {
      expect(text).toContain(section);
    }
  });

  it("README.md names the project and links to the demo", () => {
    const text = read("README.md");
    expect(text).toContain("Seatly");
    expect(text).toContain("https://seatly-demo.vercel.app");
  });
});
