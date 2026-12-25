import {
  AdditiveBlending,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
} from "three";
import { COMMON_VERTEX, type SharedUniforms } from "./glsl";
import type { Part } from "./part";

/** A light source outside. `power` 1 is a street lamp of the square. */
export type Lamp = { x: number; y: number; z: number; power: number; warm?: boolean };

/** Small glowing points that keep a minimum size on screen. */
export function sparks(part: Part, shared: SharedUniforms, lamps: readonly Lamp[]): Mesh {
  const quad = part.own(new PlaneGeometry(2, 2));
  const g = part.own(new InstancedBufferGeometry());
  g.setAttribute("position", quad.getAttribute("position"));
  g.setIndex(quad.getIndex());
  const places = lamps.flatMap((l) => [l.x, l.y, l.z, l.power]);
  g.setAttribute("aSpark", new InstancedBufferAttribute(new Float32Array(places), 4));
  const warm = lamps.map((l) => (l.warm ? 1 : 0));
  g.setAttribute("aWarm", new InstancedBufferAttribute(new Float32Array(warm), 1));
  g.instanceCount = lamps.length;
  const material = part.own(
    new ShaderMaterial({
      uniforms: { ...shared },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
${COMMON_VERTEX}
attribute vec4 aSpark;
attribute float aWarm;
varying vec2 vQuad;
varying vec3 vLight;
void main() {
  vec4 view = viewMatrix * vec4(aSpark.xyz, 1.0);
  float size = max(1.6, -view.z * 0.0052);
  vQuad = position.xy;
  vLight = mix(vec3(0.86, 0.94, 1.0), vec3(1.0, 0.74, 0.48), aWarm) * aSpark.w * outside();
  view.xy += position.xy * size;
  gl_Position = projectionMatrix * view;
}
`,
      fragmentShader: /* glsl */ `
varying vec2 vQuad;
varying vec3 vLight;
void main() {
  float d = length(vQuad);
  float core = (1.0 - smoothstep(0.12, 0.36, d)) * 1.6;
  float halo = pow(max(0.0, 1.0 - d), 2.5) * 0.35;
  gl_FragColor = vec4(vLight * (core + halo), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`,
    }),
  );
  const mesh = new Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 5;
  return mesh;
}
