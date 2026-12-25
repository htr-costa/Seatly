/** True when a WebGL (2 or 1) context can be created. Never throws. */
export function isWebGLAvailable(
  doc: Pick<Document, "createElement"> | undefined = typeof document === "undefined"
    ? undefined
    : document,
): boolean {
  if (!doc) return false;
  try {
    const canvas = doc.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}
