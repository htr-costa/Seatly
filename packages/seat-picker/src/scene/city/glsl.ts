import { glslColor, HORIZON } from "../glsl";
import { CITY_RADIUS, type Frame } from "./plan";

/** Fades scenery into the night, by distance from the stadium. Bluer than the page behind it. */
export const NIGHT = "#0c1430";
/** Height of the streets: just under the square, so the two never fight for the same depth. */
export const GROUND_Y = -0.25;
/** Spacing of the street lamps, meters. They hang over the middle of the streets. */
export const LAMP_SPACING = 26;

/**
 * Light and drawing helpers of the city. Its light is warm and low, so the stadium stays the
 * brightest thing in the picture: apricot lamps in the streets, a trace of the dawn behind the
 * harbor, and the glow of the facade on everything that faces it.
 */
export const cityGlsl = (frame: Frame, facade: number) => /* glsl */ `
const vec2 SEAWARD = vec2(${frame.dx.toFixed(6)}, ${frame.dz.toFixed(6)});
const vec2 BANKWISE = vec2(-SEAWARD.y, SEAWARD.x);
const vec3 LAMP = ${glslColor("#ffb877")};
const vec3 SKYLIGHT = vec3(0.090, 0.122, 0.245);

vec2 toCity(vec2 w) { return vec2(dot(w, BANKWISE), dot(w, SEAWARD)); }
vec2 toWorld(vec2 c) { return BANKWISE * c.x + SEAWARD * c.y; }

vec3 intoNight(vec3 color, vec2 w) {
  float far = smoothstep(${(CITY_RADIUS * 0.4).toFixed(1)}, ${(CITY_RADIUS * 0.96).toFixed(1)}, length(w));
  return mix(${glslColor(HORIZON)}, mix(color, ${glslColor(NIGHT)} * 0.55, far), outside());
}

/** Light of the facade: strong across the square, gone a few blocks away. */
vec3 facadeGlow(vec3 p, vec3 n) {
  float away = max(bowlOffset(p.xz) - ${facade.toFixed(1)}, 0.0);
  float facing = 0.25 + 0.75 * max(dot(n.xz, -normalize(p.xz)), 0.0);
  return ${glslColor("#ff8a5c")} * facing * exp(-away / 62.0);
}

/** Coverage of a band of half width w around x = 0. Thinner than a pixel it fades, not flickers. */
float band(float x, float w, float px) {
  float a = max(w, 0.5 * px);
  return w / a * (1.0 - smoothstep(a - 0.5 * px, a + 0.5 * px, abs(x)));
}
/** Coverage of a box of half size h around the origin. */
float box(vec2 p, vec2 h, float px) {
  return band(p.x, h.x, px) * band(p.y, h.y, px);
}
`;
