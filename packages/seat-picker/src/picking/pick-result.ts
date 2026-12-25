/** What lies under the pointer: a section or seat index, or nothing. */
export type PickResult = { kind: "section" | "seat"; index: number } | null;
