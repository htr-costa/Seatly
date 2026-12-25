import type { EventInfo } from "@seatly/venue-core";
import {
  AdditiveBlending,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
} from "three";
import { COMMON_VERTEX, glslColor, type SharedUniforms } from "./glsl";
import { sceneMaterial } from "./materials";
import { Part } from "./part";
import { outlineSamples, type BowlShape } from "./shape";
import { scoreboardTexture } from "./signs";
import { MeshBuilder } from "./sweep";

const TRUSS_SPACING = 8.5;
const TRUSS_DEPTH = 2.6;
const TRUSS_WEBS = 6;
const RING_SPACING = 7;

/** Screen-door fade: the roof appears as the camera drops below it, without sorting. */
const FADE = /* glsl */ `if (hash21(gl_FragCoord.xy + 7.0) >= uRoof) discard;`;

/**
 * The roof has an underside and no top: seen from above its faces point away and are culled, so
 * the stands stay visible; crossing the roof plane happens edge-on, so nothing pops. Trusses,
 * lamps and scoreboards fade with `uRoof`.
 */
export function createRoof(
  shape: BowlShape,
  shared: SharedUniforms,
  event: EventInfo | undefined,
): Part {
  const part = new Part();
  const { outline, roof, parapet } = shape;
  const top = shape.rings.at(-1)!;
  const samples = outlineSamples(shape.config, 16, 2);
  const slope = (roof.innerY - roof.outerY) / (roof.outer - roof.inner);
  const heightAt = (offset: number) => roof.outerY + (roof.outer - offset) * slope;

  part.add(
    new MeshBuilder()
      .sweep(outline, samples, [
        [roof.outer, roof.outerY],
        [roof.inner, roof.innerY],
      ])
      .build(),
    sceneMaterial({
      shared,
      fragment: /* glsl */ `
  float o = bowlOffset(vWorld.xz);
  float across = (o - uRoofShape.x) / (uRoofShape.y - uRoofShape.x);
  float ribs = smoothstep(0.46, 0.5, abs(fract(vUv.x / 2.1) - 0.5));
  // Pools of lamp light on the panels, stronger toward the back wall.
  float rows = pow(max(0.5 + 0.5 * cos((o - ${(roof.inner + 5).toFixed(2)}) * 6.2832 / 7.0), 0.0), 3.0);
  color = ${glslColor("#48557c")} * (0.10 + 0.45 * across * across + 0.35 * rows) * (1.0 - 0.45 * ribs);
  color += ${glslColor("#ffd9b0")} * 0.03 * across;`,
    }),
  );

  // Inner edge of the roof, facing the pitch.
  part.add(
    new MeshBuilder()
      .sweep(outline, samples, [
        [roof.inner, roof.innerY - 0.15],
        [roof.inner, roof.innerY + 1.3],
      ])
      .build(),
    sceneMaterial({
      shared,
      fragment: /* glsl */ `${FADE}
  color = ${glslColor("#1b2747")} + ${glslColor("#ff6a4a")} * (1.0 - smoothstep(0.0, 0.4, vUv.y)) * 1.1;`,
    }),
  );

  // Back wall behind the last row, washed by lamps from above, and the parapet above it.
  part.add(
    new MeshBuilder()
      .sweep(outline, samples, [
        [top.back, top.top - 0.02],
        [parapet.inner, top.top - 0.02],
        [parapet.inner, parapet.y],
        [parapet.outer, parapet.y],
      ])
      .build(),
    sceneMaterial({
      shared,
      fragment: /* glsl */ `
  float up = clamp((vWorld.y - ${top.top.toFixed(3)}) / ${(roof.outerY - top.top).toFixed(3)}, 0.0, 1.0);
  float wall = step(abs(vNormal.y), 0.5) * step(vWorld.y, ${roof.outerY.toFixed(3)});
  float seams = smoothstep(0.485, 0.5, abs(fract(vUv.x / 1.4) - 0.5));
  // The horizon: a line of coral light along the foot of the wall, night above it.
  vec3 warm = ${glslColor("#33416e")} * (0.30 + 0.55 * pow(up, 1.6)) * (1.0 - 0.25 * seams);
  warm += ${glslColor("#ff6a4a")} * (0.9 * exp(-up * 16.0) + 0.16 * exp(-up * 3.0));
  vec3 dark = ${glslColor("#26345f")} * (0.35 + 0.35 * vNormal.y);
  // A thin seam of the same light runs around the rim, seen from above.
  dark += ${glslColor("#ff6a4a")} * 0.5 * step(vNormal.y, 0.5) * exp(-max(${parapet.y.toFixed(3)} - vWorld.y, 0.0) * 1.6) * (1.0 - uInside);
  color = mix(dark, warm, wall * mix(0.02, 1.0, uInside));`,
    }),
  );

  // Cantilever trusses.
  const steel = new MeshBuilder();
  const middle = (roof.inner + roof.outer) / 2;
  const count = Math.round(outline.perimeter(middle) / TRUSS_SPACING);
  for (let i = 0; i < count; i++) {
    const u = outline.paramAtArc(((i + 0.5) / count) * outline.perimeter(middle), middle);
    const at = (offset: number, drop: number): [number, number, number] => {
      const p = outline.point(u, offset);
      return [p.x, heightAt(offset) - drop, p.z];
    };
    const inner = roof.inner + 0.6;
    const outer = roof.outer - 0.2;
    const chord = (t: number) => outer + (inner - outer) * t;
    const depth = (t: number) => 0.35 + (TRUSS_DEPTH - 0.35) * (1 - t);
    steel.bar(at(outer, 0.25), at(inner, 0.25), 0.2);
    steel.bar(at(outer, depth(0)), at(inner, depth(1)), 0.24);
    for (let w = 0; w < TRUSS_WEBS; w++) {
      const a = w / TRUSS_WEBS;
      const b = (w + 1) / TRUSS_WEBS;
      steel.bar(at(chord(a), depth(a)), at(chord((a + b) / 2), 0.25), 0.13);
      steel.bar(at(chord((a + b) / 2), 0.25), at(chord(b), depth(b)), 0.13);
    }
  }
  // Rings that tie the trusses together.
  for (let offset = roof.inner + RING_SPACING; offset < roof.outer - 4; offset += RING_SPACING) {
    const y = heightAt(offset) - 0.9;
    steel.sweep(outline, samples, [
      [offset + 0.1, y],
      [offset - 0.1, y],
      [offset - 0.1, y + 0.2],
    ]);
  }
  part.add(
    steel.build(),
    sceneMaterial({
      shared,
      fragment: /* glsl */ `${FADE}
  float low = 0.5 - 0.5 * vNormal.y;
  color = ${glslColor("#d3dcf0")} * (0.10 + 0.42 * low + 0.25 * max(vNormal.y, 0.0));`,
    }),
  );

  part.addObject(lamps(part, shape, shared, heightAt));
  glowCurtain(part, shape, shared);
  scoreboards(part, shape, shared, event);
  return part;
}

/** Billboards for every lamp: a hot core with a soft halo, so they glow without any bloom. */
function lamps(
  part: Part,
  shape: BowlShape,
  shared: SharedUniforms,
  heightAt: (offset: number) => number,
): Mesh {
  const { outline, roof } = shape;
  /** x, y, z, radius of the halo. */
  const place: number[] = [];
  const strength: number[] = [];
  const ring = (offset: number, spacing: number, drop: number, size: number, power: number) => {
    const perimeter = outline.perimeter(offset);
    const n = Math.round(perimeter / spacing);
    for (let i = 0; i < n; i++) {
      // Floodlights come in clusters of five with a gap.
      if (power > 1 && i % 6 === 5) continue;
      const p = outline.point(outline.paramAtArc((i / n) * perimeter, offset), offset);
      place.push(p.x, heightAt(offset) - drop, p.z, size);
      strength.push(power);
    }
  };
  ring(roof.inner + 0.3, 1.9, 0.5, 2.1, 2.2);
  for (const offset of [roof.inner + 8, roof.inner + 15]) {
    if (offset < roof.outer - 5) ring(offset, 5.2, 1.3 + 0.026 * (offset - roof.inner), 1.5, 0.8);
  }
  ring(roof.outer - 2.2, 4.25, 2.2, 1.7, 0.9);
  const quad = part.own(new PlaneGeometry(2, 2));
  const g = part.own(new InstancedBufferGeometry());
  g.setAttribute("position", quad.getAttribute("position"));
  g.setIndex(quad.getIndex());
  g.setAttribute("aLamp", new InstancedBufferAttribute(new Float32Array(place), 4));
  g.setAttribute("aPower", new InstancedBufferAttribute(new Float32Array(strength), 1));
  g.instanceCount = strength.length;
  const material = part.own(
    new ShaderMaterial({
      uniforms: { ...shared },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
${COMMON_VERTEX}
attribute vec4 aLamp;
attribute float aPower;
varying vec2 vQuad;
varying float vPower;
void main() {
  vec4 view = viewMatrix * vec4(aLamp.xyz, 1.0);
  // Never smaller than a few pixels, so distant lamps do not flicker.
  float size = max(aLamp.w, -view.z * 0.006);
  vQuad = position.xy;
  vPower = aPower * uRoof * mix(0.3, 1.0, uGlow) * mix(0.3, 1.0, smoothstep(35.0, 100.0, -view.z));
  view.xy += position.xy * size;
  gl_Position = projectionMatrix * view;
}
`,
      fragmentShader: /* glsl */ `
varying vec2 vQuad;
varying float vPower;
void main() {
  float d = length(vQuad);
  float core = (1.0 - smoothstep(0.06, 0.13, d)) * 7.0;
  float halo = pow(max(0.0, 1.0 - d), 3.0) * 0.95;
  vec3 color = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.97, 0.92), 1.0 - smoothstep(0.0, 0.30, d));
  gl_FragColor = vec4(color * (core + halo) * vPower, 1.0);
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

/** The blaze of the opposite roof edge: one additive band, only seen from far across. */
function glowCurtain(part: Part, shape: BowlShape, shared: SharedUniforms): void {
  const { roof } = shape;
  const reach = 13;
  part.add(
    new MeshBuilder()
      .sweep(shape.outline, outlineSamples(shape.config, 12, 2), [
        [roof.inner - 0.4, roof.innerY - reach],
        [roof.inner - 0.4, roof.innerY + reach],
      ])
      .build(),
    sceneMaterial({
      shared,
      haze: false,
      fragment: /* glsl */ `
  float y = (vUv.y - ${reach.toFixed(1)}) / ${reach.toFixed(1)};
  float band = exp(-y * y * 34.0) * 0.95 + exp(-y * y * 4.5) * 0.34;
  band *= 1.0 - smoothstep(0.75, 1.0, abs(y));
  float far = smoothstep(62.0, 125.0, distance(vWorld, uEye));
  float ripple = 0.86 + 0.14 * sin(vUv.x * 0.55);
  color = vec3(0.70, 0.84, 1.0) * band * ripple * far * uRoof * uGlow * 0.62;`,
      params: { transparent: true, depthWrite: false, blending: AdditiveBlending },
    }),
    4,
  );
}

/** One board over each end. Both faces show the score: the stand behind reads it from below. */
function scoreboards(
  part: Part,
  shape: BowlShape,
  shared: SharedUniforms,
  event: EventInfo | undefined,
): void {
  const texture = part.own(scoreboardTexture(event, shape.config.name));
  const { y, width, height } = shape.scoreboard;
  const faces = new MeshBuilder();
  const frame = new MeshBuilder();
  for (const side of [-1, 1]) {
    const x = side * (shape.halfLength + shape.roof.inner + 1.6);
    const z = 0;
    // The face looks at the pitch center.
    const yaw = side === 1 ? -Math.PI / 2 : Math.PI / 2;
    for (const turn of [yaw, yaw + Math.PI]) {
      const [s, c] = [Math.sin(turn), Math.cos(turn)];
      const at = (u: number, v: number) =>
        faces.vertex(
          x + (u - 0.5) * width * c + 0.36 * s,
          y + v * height,
          z - (u - 0.5) * width * s + 0.36 * c,
          s,
          0,
          c,
          u,
          v,
        );
      const [i, j, k, l] = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)];
      faces.triangle(i, j, k);
      faces.triangle(i, k, l);
    }
    frame.box([x, y - 0.2, z], [width + 0.5, height + 0.4, 0.6], yaw);
    for (const dz of [-6, 6])
      frame.bar([x, y + height, z + dz], [x, y + height + 1.5, z + dz], 0.12);
  }
  part.add(
    frame.build(),
    sceneMaterial({ shared, fragment: `${FADE}\n  color = vec3(0.012, 0.012, 0.016);` }),
  );
  part.add(
    faces.build(),
    sceneMaterial({
      shared,
      uniforms: { uFace: { value: texture } },
      header: "uniform sampler2D uFace;",
      fragment: `${FADE}\n  color = texture2D(uFace, vUv).rgb * 1.25;`,
    }),
  );
}
