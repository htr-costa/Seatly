import { describe, expect, it } from "vitest";
import { isWebGLAvailable } from "./webgl";

const docWith = (getContext: (kind: string) => unknown) =>
  ({ createElement: () => ({ getContext }) }) as unknown as Pick<Document, "createElement">;

describe("isWebGLAvailable", () => {
  it("returns false when getContext returns null", () => {
    expect(isWebGLAvailable(docWith(() => null))).toBe(false);
  });
  it("returns false when getContext throws", () => {
    expect(
      isWebGLAvailable(
        docWith(() => {
          throw new Error("blocked");
        }),
      ),
    ).toBe(false);
  });
  it("returns true when a context exists", () => {
    expect(isWebGLAvailable(docWith((kind) => (kind === "webgl2" ? {} : null)))).toBe(true);
    expect(isWebGLAvailable(docWith((kind) => (kind === "webgl" ? {} : null)))).toBe(true);
  });
});
