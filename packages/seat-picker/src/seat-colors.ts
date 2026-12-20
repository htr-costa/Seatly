/** RGB triple with each channel in 0..1. */
export type RgbTuple = [number, number, number];

export type SeatPalette = {
  available: RgbTuple;
  unavailable: RgbTuple;
};

function hexToRgb(hex: number): RgbTuple {
  return [((hex >> 16) & 0xff) / 255, ((hex >> 8) & 0xff) / 255, (hex & 0xff) / 255];
}

/** DESIGN.md tokens: --seat-available #34D399 and --seat-unavailable #6B7280. */
export const defaultSeatPalette: SeatPalette = {
  available: hexToRgb(0x34d399),
  unavailable: hexToRgb(0x6b7280),
};

/**
 * Builds a flat RGB color buffer (3 floats per seat). Any non-zero availability
 * value counts as available; 0 is unavailable.
 */
export function buildSeatColors(
  availability: Uint8Array,
  seatCount: number,
  palette: SeatPalette = defaultSeatPalette,
): Float32Array {
  if (availability.length !== seatCount) {
    throw new Error(
      `availability length (${availability.length}) does not match seat count (${seatCount})`,
    );
  }
  const colors = new Float32Array(seatCount * 3);
  for (let i = 0; i < seatCount; i++) {
    const c = availability[i] !== 0 ? palette.available : palette.unavailable;
    colors[i * 3] = c[0];
    colors[i * 3 + 1] = c[1];
    colors[i * 3 + 2] = c[2];
  }
  return colors;
}

/**
 * Converts an sRGB buffer (0..1) to linear values with the standard sRGB
 * transfer function. Three.js treats instance colors as linear working-space
 * values and encodes to sRGB on output, so sRGB palette colors must be
 * linearized before they are written to `instanceColor`.
 */
export function srgbBufferToLinear(colors: Float32Array): Float32Array {
  const out = new Float32Array(colors.length);
  for (let i = 0; i < colors.length; i++) {
    const c = colors[i]!;
    out[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  return out;
}
