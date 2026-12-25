import { getSunCenter, MAX_GLOW } from "@seatly/venue-core";
import { Color, Vector4, type IUniform } from "three";
import type { BowlShape } from "./shape";

const DEFAULT_SEAT = "#4a5a86";

/**
 * The colors of the chairs as a smooth function of position, for the surfaces between and over
 * them: from far away the gaps must not break the picture the chairs draw.
 */
export function toneUniforms(shape: BowlShape, tierId: string): Record<string, IUniform> {
  const look = shape.config.presentation;
  const sun = look?.sunrise;
  const center = getSunCenter(shape.config, shape.outline);
  const plain = look?.seatColors[tierId] ?? DEFAULT_SEAT;
  const glow = sun?.glow ?? [{ color: plain, at: 0 }];
  // Shaders need arrays of a fixed size: the last color repeats, farther and farther out.
  const last = glow.at(-1)!;
  const stops = Array.from(
    { length: MAX_GLOW },
    (_, i) => glow[i] ?? { color: last.color, at: last.at + i },
  );
  return {
    uSun: {
      value:
        sun && center && sun.tierId === tierId
          ? new Vector4(center.x, center.y, center.z, sun.radius)
          : new Vector4(center?.x ?? 0, center?.y ?? 0, center?.z ?? 0, 0),
    },
    uSunColor: { value: new Color(sun?.disc ?? plain) },
    uTones: { value: stops.map((s) => new Color(s.color)) },
    uToneAt: { value: stops.map((s) => s.at) },
  };
}

export const TONE = /* glsl */ `
uniform vec4 uSun;
uniform vec3 uSunColor;
uniform vec3 uTones[${MAX_GLOW}];
uniform float uToneAt[${MAX_GLOW}];
vec3 seatTone(vec3 p) {
  float d = distance(p, uSun.xyz);
  vec3 c = uTones[0];
  for (int i = 1; i < ${MAX_GLOW}; i++) c = mix(c, uTones[i], smoothstep(uToneAt[i - 1], uToneAt[i], d));
  return d < uSun.w ? uSunColor : c;
}
`;
