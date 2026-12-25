import { ShaderMaterial, type IUniform, type ShaderMaterialParameters } from "three";
import { COMMON, COMMON_VERTEX, OUTPUT, type SharedUniforms } from "./glsl";

export type SceneMaterialOptions = {
  shared: SharedUniforms;
  uniforms?: Record<string, IUniform>;
  /** GLSL declarations for the fragment shader. */
  header?: string;
  /**
   * GLSL statements that set `vec3 color` (and may lower `float alpha` or discard). Available:
   * `vWorld`, `vNormal` (unit, world space), `vUv`.
   */
  fragment: string;
  params?: ShaderMaterialParameters;
  /** Skip the haze, for lights and far scenery that bring their own fade. */
  haze?: boolean;
};

const VERTEX = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec2 vUv;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = mat3(modelMatrix) * normal;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/** Material for the static, world-space geometry of the building and its surroundings. */
export function sceneMaterial(o: SceneMaterialOptions): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...o.shared, ...o.uniforms },
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
${COMMON}
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec2 vUv;
${o.header ?? ""}
void main() {
  vec3 vNormal = normalize(vNormalW);
  float alpha = 1.0;
  vec3 color = vec3(0.0);
  ${o.fragment}
  ${o.haze === false ? "" : "color = applyHaze(color, vWorld);"}
  // Multisampling evaluates thin edges a little outside the triangle, where a formula may blow
  // up; one such sample would bloom into a flash.
  gl_FragColor = vec4(clamp(color, 0.0, 12.0), alpha);
  ${OUTPUT}
}
`,
    ...o.params,
  });
}

export { COMMON_VERTEX };
