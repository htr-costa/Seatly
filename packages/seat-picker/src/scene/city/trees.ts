import { ShaderMaterial } from "three";
import { COMMON, COMMON_VERTEX, OUTPUT, type SharedUniforms } from "../glsl";
import type { Part } from "../part";
import type { BowlShape } from "../shape";
import { cityGlsl, GROUND_Y } from "./glsl";
import { instances } from "./instances";
import type { City } from "./plan";

/**
 * The trees of the city in one draw call. A crown is a round leafy picture that always faces the
 * eye, lit like a ball: two triangles that look better from above than a mesh of thirty.
 */
export function createTrees(
  part: Part,
  city: City,
  shape: BowlShape,
  shared: SharedUniforms,
): void {
  const chunk = cityGlsl(city.frame, shape.parapet.outer);
  const { trees } = city;
  const material = new ShaderMaterial({
    uniforms: { ...shared },
    // Multisampling smooths the leafy edge, without sorting or blending.
    alphaToCoverage: true,
    vertexShader: /* glsl */ `
${COMMON_VERTEX}
${chunk}
attribute vec4 aTree;
varying vec2 vAt;
varying vec2 vPlace;
flat varying float vSeed;
flat varying vec3 vUp;
flat varying vec3 vToward;
flat varying vec3 vGlow;
void main() {
  float r = aTree.z;
  vec2 w = toWorld(aTree.xy);
  vec3 center = vec3(w.x, ${GROUND_Y.toFixed(2)} + 1.1 * r, w.y);
  vec3 toward = -normalize(vec3(center.x, 0.0, center.z));
  vAt = position.xy;
  vPlace = w;
  vSeed = aTree.w;
  vUp = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  vToward = (viewMatrix * vec4(toward, 0.0)).xyz;
  vGlow = facadeGlow(center, toward);
  vec4 view = viewMatrix * vec4(center, 1.0);
  view.xy += position.xy * r * 1.1;
  // In front of the wall behind it, which would cut the flat picture.
  view.z += r;
  gl_Position = projectionMatrix * view;
}
`,
    fragmentShader: /* glsl */ `
${COMMON}
${chunk}
varying vec2 vAt;
varying vec2 vPlace;
flat varying float vSeed;
flat varying vec3 vUp;
flat varying vec3 vToward;
flat varying vec3 vGlow;
void main() {
  float d = length(vAt);
  float px = fwidth(d);
  vec2 leaf = vAt * 3.0 + vSeed * 71.0;
  float a = noise2(leaf);
  float b = noise2(leaf + 23.0);
  float alpha = clamp((0.72 + 0.26 * a - d) / max(px, 1e-4) + 0.5, 0.0, 1.0);
  if (alpha < 0.1) discard;
  // A ball with tufts.
  vec3 n = normalize(vec3(vAt, sqrt(max(1.0 - d * d, 0.05))) + 1.1 * vec3(a - 0.5, b - 0.5, 0.0));
  float up = 0.5 + 0.5 * dot(n, vUp);
  vec3 leaves = mix(vec3(0.10, 0.23, 0.15), vec3(0.19, 0.27, 0.11), fract(vSeed * 7.0));
  leaves *= 0.75 + 0.5 * b;
  vec3 color = leaves * (SKYLIGHT * (0.25 + 2.0 * up * up) + LAMP * 0.42 * (1.0 - up)
    + vGlow * (0.3 + 1.2 * max(dot(n, vToward), 0.0)));
  gl_FragColor = vec4(intoNight(color, vPlace), alpha);
  ${OUTPUT}
}
`,
  });
  instances(
    part,
    {
      index: [0, 1, 2, 0, 2, 3],
      attributes: { position: [3, [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]] },
    },
    {
      count: trees.length,
      attributes: { aTree: [4, trees.flatMap((t) => [t.p, t.q, t.size, t.seed])] },
    },
    material,
  );
}
