export type PickResult = { kind: "section" | "seat"; index: number } | null;

/** Maps a decoded id to a result using the kind of the mesh that was actually built. */
export function resolvePickResult(builtKind: "section" | "seat" | null, id: number): PickResult {
  if (builtKind === null || id === 0) return null;
  return { kind: builtKind, index: id - 1 };
}

/**
 * Seat mode, seat pass missed: the section mesh's id at the same pixel. Only a
 * section other than the current one is reported (to switch to it).
 */
export function resolveSeatModeMiss(currentSection: number, sectionId: number): PickResult {
  const result = resolvePickResult("section", sectionId);
  return result && result.index !== currentSection ? result : null;
}

/** Dedup test for picks; `undefined` means "nothing delivered yet" (or the cache was invalidated). */
export function isSamePick(prev: PickResult | undefined, next: PickResult): boolean {
  if (prev === undefined) return false;
  if (prev === null || next === null) return prev === next;
  return prev.kind === next.kind && prev.index === next.index;
}

/** What to remember after delivering a result: a rejected one (`false`) is forgotten so it is re-delivered. */
export function recordedPick(
  result: PickResult,
  delivered: boolean | void,
): PickResult | undefined {
  return delivered === false ? undefined : result;
}
