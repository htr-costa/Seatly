export type PickResult = { kind: "section" | "seat"; index: number } | null;

/** Maps a decoded id to a result using the kind of the mesh that was actually built. */
export function resolvePickResult(builtKind: "section" | "seat" | null, id: number): PickResult {
  if (builtKind === null || id === 0) return null;
  return { kind: builtKind, index: id - 1 };
}
