import { glslColor, type SharedUniforms } from "../glsl";
import { sceneMaterial } from "../materials";
import type { Part } from "../part";
import type { BowlShape } from "../shape";
import { gateTexture, nameTexture } from "../signs";
import { MeshBuilder, type Point } from "../sweep";
import { frameAt, wallOffset, type BuildingPlan } from "./plan";

/** The letters are boxes: the same picture stacked this many times, `DEEP` meters thick. */
const SLICES = 9;
const DEEP = 1.3;
/** In front of the fins. */
const CLEAR = 1.1;

/** The name of the venue in lit letters on the wall, and the letter of every gate. */
export function createSigns(
  part: Part,
  shape: BowlShape,
  plan: BuildingPlan,
  shared: SharedUniforms,
): void {
  if (plan.signs.length > 0) {
    const name = nameTexture(shape.config.name);
    const letters = new MeshBuilder();
    for (const s of plan.signs) {
      const at = frameAt(shape, s.u);
      const width = Math.min(s.width / name.fill, s.height * name.aspect * 1.35);
      const height = width / name.aspect;
      const [y0, y1] = [s.y - height / 2, s.y + height / 2];
      const n = shape.outline.normal(s.u);
      // The glow on the wall first, then the box from back to front.
      for (let i = -1; i < SLICES; i++) {
        const out = CLEAR + (Math.max(i, 0) / (SLICES - 1)) * DEEP;
        const corner = (right: number, y: number) =>
          at((right - 0.5) * width, wallOffset(shape, y) + out, y);
        const layer = 2 * (i + 1);
        letters.quad(
          [corner(0, y0), corner(1, y0), corner(1, y1), corner(0, y1)],
          [
            [layer, 0],
            [layer + 1, 0],
            [layer + 1, 1],
            [layer, 1],
          ],
          [n.x, 0, n.z],
        );
      }
    }
    part.add(
      letters.build(),
      sceneMaterial({
        shared,
        haze: false,
        uniforms: { uName: { value: part.own(name.texture) } },
        header: "uniform sampler2D uName;",
        fragment: /* glsl */ `
  // Layers start at even numbers; the shift keeps their edges away from the step.
  float layer = floor(vUv.x * 0.5 + 0.25);
  vec2 picture = texture2D(uName, vec2(vUv.x - 2.0 * layer, vUv.y)).rg;
  float depth = (layer - 1.0) / ${(SLICES - 1).toFixed(1)};
  if (layer < 0.5) {
    color = ${glslColor("#ff5d45")} * 0.9;
    alpha = picture.g * 0.8;
  } else if (depth < 0.99) {
    color = mix(${glslColor("#8c2c45")}, ${glslColor("#ff5d45")}, depth) * 0.75;
    alpha = picture.r;
  } else {
    color = mix(${glslColor("#ffe2bd")}, ${glslColor("#e6f7fb")}, smoothstep(0.25, 0.6, vUv.y)) * 1.12;
    alpha = picture.r;
  }
  alpha *= outside();`,
        params: { transparent: true, depthWrite: false },
      }),
      2,
    );
  }

  if (plan.gates.length === 0) return;
  const boards = new MeshBuilder();
  const { height, front } = plan.gate;
  const size = Math.min(6, shape.parapet.y * 0.2);
  plan.gates.forEach((g, i) => {
    const at = frameAt(shape, g.u);
    const n = shape.outline.normal(g.u);
    const corner = (side: number, up: number): Point =>
      at(side * size * 0.42, front - 0.4, height + 0.2 + up * size);
    const [a, b] = [i / plan.gates.length, (i + 1) / plan.gates.length];
    boards.quad(
      [corner(-1, 0), corner(1, 0), corner(1, 1), corner(-1, 1)],
      [
        [a, 0],
        [b, 0],
        [b, 1],
        [a, 1],
      ],
      [n.x, 0, n.z],
    );
  });
  part.add(
    boards.build(),
    sceneMaterial({
      shared,
      haze: false,
      uniforms: { uGates: { value: part.own(gateTexture(plan.gates.map((g) => g.label))) } },
      header: "uniform sampler2D uGates;",
      fragment: /* glsl */ `
  vec4 stub = texture2D(uGates, vUv);
  color = stub.rgb / max(stub.a, 0.01) * 0.95;
  alpha = stub.a * outside();`,
      params: { transparent: true, depthWrite: false },
    }),
    2,
  );
}
