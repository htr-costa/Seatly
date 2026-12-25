export const MAX_PICK_ID = 0xffffff;

/** Splits an id (0 = nothing) into 3 bytes [r, g, b]. */
export function encodeId(id: number): [number, number, number] {
  if (!Number.isInteger(id) || id < 0 || id > MAX_PICK_ID) {
    throw new RangeError(`Pick id out of range: ${id}`);
  }
  return [(id >> 16) & 0xff, (id >> 8) & 0xff, id & 0xff];
}

export function decodeId(r: number, g: number, b: number): number {
  return (r << 16) | (g << 8) | b;
}

/** Writes 3 floats in 0..1 per id into `out`. */
export function fillIdColors(ids: ArrayLike<number>, out: Float32Array): void {
  for (let i = 0; i < ids.length; i++) {
    const [r, g, b] = encodeId(ids[i]!);
    out[i * 3] = r / 255;
    out[i * 3 + 1] = g / 255;
    out[i * 3 + 2] = b / 255;
  }
}
