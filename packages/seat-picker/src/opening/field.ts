/** A block of chairs seen from the front; the numbers are units of its drawing. */
export const FIELD = { width: 640, height: 300 };

/** Top left corner and width of a chair. */
export type Place = { x: number; y: number; size: number };
export type Row = { back: string; seat: string; places: Place[] };

function row(count: number, y: number, size: number, step: number, back: string, seat: string) {
  const first = FIELD.width / 2 - ((count - 1) * step + size) / 2;
  const places = Array.from({ length: count }, (_, i) => ({ x: first + i * step, y, size }));
  return { back, seat, places };
}

/** From the back to the front: closer rows are larger and lighter. */
export const rows: Row[] = [
  row(10, 0, 58, 66, "#1A2747", "#15203C"),
  row(7, 78, 84, 96, "#25355F", "#1D2A4E"),
  row(6, 184, 106, 122, "#304375", "#263661"),
];

/** Where the light goes, close enough to the middle for a phone; it stays on the last one, in the middle of the picture. */
export const hops: Place[] = [
  rows[2]!.places[2]!,
  rows[0]!.places[6]!,
  rows[1]!.places[4]!,
  rows[1]!.places[3]!,
];
