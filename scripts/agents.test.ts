import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const parseFrontmatter = (text: string): Record<string, string> => {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text.replace(/\r\n/g, "\n"));
  if (!match?.[1]) throw new Error("missing frontmatter");
  const data: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const idx = line.indexOf(":");
    if (idx > 0) data[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  return data;
};

const load = (name: string): Record<string, string> =>
  parseFrontmatter(readFileSync(resolve(root, ".claude/agents", `${name}.md`), "utf8"));

const crlf = "---\r\nname: x\r\ntools: Read, Grep\r\n---\r\nbody\r\n";

const models = { planner: "opus", implementer: "sonnet", reviewer: "opus" };

describe("Claude Code agents", () => {
  it.each(Object.entries(models))("%s has valid frontmatter and model %s", (name, model) => {
    const fm = load(name);
    expect(fm["name"]).toBe(name);
    expect(fm["description"]).toBeTruthy();
    expect(fm["model"]).toBe(model);
  });

  it.each(["planner", "reviewer"])("%s does not list Edit or Write", (name) => {
    const tools = (load(name)["tools"] ?? "").split(",").map((t) => t.trim());
    expect(tools.length).toBeGreaterThan(0);
    expect(tools).not.toContain("Edit");
    expect(tools).not.toContain("Write");
  });

  it("parses CRLF frontmatter", () => {
    expect(parseFrontmatter(crlf)).toEqual({ name: "x", tools: "Read, Grep" });
  });

  it.each(["planner", "reviewer"])("%s tools are exactly Read, Grep, Glob", (name) => {
    const tools = (load(name)["tools"] ?? "").split(",").map((t) => t.trim());
    expect(tools).toEqual(["Read", "Grep", "Glob"]);
    expect(tools).not.toContain("NotebookEdit");
    expect(tools).not.toContain("Bash");
  });
});
