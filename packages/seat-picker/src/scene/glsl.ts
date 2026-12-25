import { Color, Vector3 } from "three";
import type { BowlShape } from "./shape";

/**
 * Uniforms shared by every material of the scene (same objects, so one write updates them all).
 * There are no three.js lights: the light of the stadium is a function of position and normal,
 * evaluated in the shaders. It is static by nature, costs a few instructions and looks the same
 * in every quality preset.
 */
export type SharedUniforms = {
  /** 0 seen from above, 1 inside the bowl. Eases exposure, haze and warm lights. */
  uInside: { value: number };
  /** 1 while roof lamps and trusses are visible (camera below the roof). */
  uRoof: { value: number };
  /** Strength of additive glows: lower when each one is tone mapped before it is added. */
  uGlow: { value: number };
  /** LED ribbon scroll, meters. */
  uTicker: { value: number };
  /** Clock of everything that moves outside, seconds. */
  uTraffic: { value: number };
  /** Half length, half width, corner radius of the pitch outline. */
  uBowl: { value: Vector3 };
  /** Roof inner offset, roof outer offset, roof inner height. */
  uRoofShape: { value: Vector3 };
  uEye: { value: Vector3 };
};

export function createSharedUniforms(shape: BowlShape): SharedUniforms {
  const { roof } = shape;
  return {
    uInside: { value: 0 },
    uRoof: { value: 0 },
    uGlow: { value: 1 },
    uTicker: { value: 0 },
    uTraffic: { value: 0 },
    uBowl: {
      value: new Vector3(shape.halfLength, shape.halfWidth, shape.cornerRadius),
    },
    uRoofShape: { value: new Vector3(roof.inner, roof.outer, roof.innerY) },
    uEye: { value: new Vector3() },
  };
}

/** `#rrggbb` as a linear GLSL vec3 literal. */
export function glslColor(hex: string, scale = 1): string {
  const c = new Color(hex);
  const f = (x: number) => (x * scale).toFixed(5);
  return `vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)})`;
}

/** The sky low over the city, as seen from inside the bowl. */
export const HORIZON = "#3f5d9c";

export const COMMON = /* glsl */ `
uniform float uInside;
uniform float uRoof;
uniform float uGlow;
uniform float uTicker;
uniform float uTraffic;
uniform vec3 uBowl;
uniform vec3 uRoofShape;
uniform vec3 uEye;

/**
 * 1 outside, 0 inside the bowl, where the city is not drawn. Whatever still rises over the roof
 * fades into the sky on the way in, instead of vanishing.
 */
float outside() { return 1.0 - smoothstep(0.90, 0.99, uInside); }

float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
             mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}

/** Meters outward from the pitch outline. */
float bowlOffset(vec2 p) {
  vec2 q = abs(p) - (uBowl.xy - uBowl.z);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uBowl.z;
}

/** Light arriving at a surface: floodlights on the roof edge, warm lamps under the roof, sky. */
vec3 stadiumLight(vec3 p, vec3 n, float ao) {
  float o = bowlOffset(p.xz);
  vec3 center = normalize(vec3(-p.x, 0.0, -p.z) + vec3(0.0, 1e-3, 0.0));
  float under = smoothstep(uRoofShape.x - 4.0, max(uRoofShape.y - 6.0, uRoofShape.x - 3.0), o);
  float bowl = smoothstep(-6.0, 6.0, o);
  // Floodlights reach a stand from across the pitch, and the pitch from every side.
  vec3 flood = normalize(center * 0.85 * bowl + vec3(0.0, 0.8, 0.0));
  float key = max(dot(n, flood), 0.0) * 0.85 + max(n.y, 0.0) * 0.15;
  float reach = mix(1.0, mix(0.46, 0.36, uInside), smoothstep(4.0, max(uRoofShape.y - 4.0, 5.0), o));
  // Lamps under the roof fall on the back rows, from above and slightly behind.
  float lamp = max(dot(n, normalize(vec3(0.0, 1.0, 0.0) + center * 0.35)), 0.0);
  float warm = under * lamp * smoothstep(uRoofShape.z - 28.0, uRoofShape.z - 6.0, p.y);
  // Chair backs face away from the bowl and see little of its light.
  float sky = (0.55 + 0.45 * n.y) * mix(1.0, 0.62 + 0.38 * dot(n, center), 0.85 * bowl);
  // Light bounced off the grass onto the lowest rows and the undersides.
  float bounce = exp(-max(o, 0.0) * 0.045) * (0.55 - 0.45 * n.y);
  vec3 keyColor = mix(vec3(1.02, 1.0, 1.02), vec3(1.0, 1.0, 1.0), uInside);
  // The rows around the eye fall into shade: they frame the view instead of competing with it.
  float shade = mix(0.5, 1.0, smoothstep(1.0, 13.0, distance(p, uEye)));
  return shade * (keyColor * key * reach * 2.3
    + vec3(1.0, 0.80, 0.62) * warm * mix(0.15, 0.95, uInside)
    + mix(vec3(0.34, 0.40, 0.56), vec3(0.24, 0.29, 0.42), uInside) * sky * ao * mix(0.95, 0.85, uInside)
    + vec3(0.28, 0.5, 0.3) * bounce * 0.35 * ao);
}

/** Night grading of the stands seen from above: dim toward the rim, a cold sheen at a graze. */
vec3 fromAbove(vec3 color, vec3 p, vec3 rake) {
  float out0 = 1.0 - uInside;
  if (out0 <= 0.0) return color;
  float o = bowlOffset(p.xz);
  float gray = dot(color, vec3(0.3, 0.5, 0.2));
  vec3 cool = mix(color, gray * vec3(0.92, 1.05, 1.2), 0.08);
  cool *= mix(1.24, 0.56, smoothstep(uRoofShape.x + 4.0, max(uRoofShape.y - 1.0, uRoofShape.x + 5.0), o));
  // The roof edge lights the straight sides more than the corners.
  vec2 q = max(abs(p.xz) - (uBowl.xy - uBowl.z), 0.0);
  cool *= 1.0 - 0.34 * smoothstep(0.1, 0.9, 2.0 * min(q.x, q.y) / (q.x + q.y + 1.0));
  float graze = 1.0 - max(dot(rake, normalize(uEye - p)), 0.0);
  cool += vec3(0.40, 0.52, 0.80) * graze * graze * 0.34;
  return mix(color, cool, out0);
}

/** Night air under the floodlights: thickens with distance and height, only inside the bowl. */
vec3 applyHaze(vec3 color, vec3 p) {
  float d = distance(p, uEye);
  float h = smoothstep(min(6.0, uRoofShape.z * 0.5), uRoofShape.z, p.y);
  float amount = uInside * (1.0 - exp(-max(d - 66.0, 0.0) * 0.0095)) * (0.05 + 0.42 * h);
  vec3 haze = mix(vec3(0.16, 0.20, 0.32), vec3(0.34, 0.42, 0.64), h);
  return mix(color, haze, amount);
}

/** Hides banding in dark gradients on 8-bit targets. */
vec3 dither(vec3 color) {
  return color + (hash21(gl_FragCoord.xy) - 0.5) / 255.0;
}
`;

/** `dither` needs gl_FragCoord, so vertex shaders use the chunk without it. */
export const COMMON_VERTEX = COMMON.slice(0, COMMON.indexOf("/** Hides banding"));

/** Ends every fragment shader: tone mapping and color space, as built-in materials do. */
export const OUTPUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;
