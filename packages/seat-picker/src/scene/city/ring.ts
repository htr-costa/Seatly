import type { SharedUniforms } from "../glsl";
import { sceneMaterial } from "../materials";
import type { Part } from "../part";
import { outlineSamples, type BowlShape } from "../shape";
import type { Lamp } from "../sparks";
import { MeshBuilder } from "../sweep";
import { cityGlsl } from "./glsl";
import { PLAZA_WIDTH, RING, type Frame } from "./plan";

/** Ways across the ring road to the square, evenly spread. */
export const CROSSINGS = 12;

/** Lamps on the outer sidewalk of the ring road. */
function ringLampRow(shape: BowlShape) {
  const offset = shape.parapet.outer + PLAZA_WIDTH + (RING.road + RING.walk) / 2;
  const perimeter = shape.outline.perimeter(offset);
  return { offset, perimeter, count: CROSSINGS * Math.round(perimeter / 26 / CROSSINGS) };
}

/** Meters from the middle of a way onto the square to the food stalls beside it. */
export const STALL_ASIDE = 9.5;

/** Where on the perimeter the crossings are. One is on each axis of the stadium. */
export function crossings(shape: BowlShape): number[] {
  const { offset, perimeter } = ringLampRow(shape);
  return Array.from({ length: CROSSINGS }, (_, i) =>
    shape.outline.paramAtArc((i / CROSSINGS) * perimeter, offset),
  );
}

/** Two food stalls stand beside every way onto the square. */
export function stalls(shape: BowlShape) {
  const { outline } = shape;
  const offset = shape.parapet.outer + PLAZA_WIDTH - 7.5;
  const perimeter = outline.perimeter(offset);
  return crossings(shape).flatMap((u) =>
    [-STALL_ASIDE, STALL_ASIDE].map((aside) => {
      const arc = outline.arcLength(0, u, offset) + aside;
      const at = outline.paramAtArc((arc + perimeter) % perimeter, offset);
      return { ...outline.point(at, offset), n: outline.normal(at) };
    }),
  );
}

export function ringLamps(shape: BowlShape): Lamp[] {
  const { offset, perimeter, count } = ringLampRow(shape);
  return Array.from({ length: count }, (_, i) => {
    const u = shape.outline.paramAtArc(((i + 0.5) / count) * perimeter, offset);
    const { x, z } = shape.outline.point(u, offset);
    return { x, y: 7, z, power: 0.5, warm: true };
  });
}

/** The road around the square: a planted verge, four lanes and zebra crossings. */
export function createRing(part: Part, frame: Frame, shape: BowlShape, shared: SharedUniforms) {
  const square = shape.parapet.outer + PLAZA_WIDTH;
  const { offset, perimeter, count } = ringLampRow(shape);
  part.add(
    new MeshBuilder()
      .sweep(
        shape.outline,
        outlineSamples(shape.config, 18, 4),
        [
          [square - 0.5, -0.12],
          [square + RING.road, -0.12],
        ],
        offset,
      )
      .build(),
    sceneMaterial({
      shared,
      haze: false,
      header: cityGlsl(frame, shape.parapet.outer),
      fragment: /* glsl */ `
  vec2 foot = fwidth(vWorld.xz);
  float px = max(foot.x, foot.y);
  float o = bowlOffset(vWorld.xz) - ${square.toFixed(3)};
  float a = vUv.x;
  // Meters to the nearest crossing and to the nearest lamp.
  float crossing = abs(fract(a / ${(perimeter / CROSSINGS).toFixed(4)} + 0.5) - 0.5) * ${(perimeter / CROSSINGS).toFixed(4)};
  float lamp = (fract(a / ${(perimeter / count).toFixed(4)}) - 0.5) * ${(perimeter / count).toFixed(4)};
  float fine = 1.0 - smoothstep(0.7, 1.5, px);
  vec3 surface = vec3(0.070, 0.086, 0.130);
  float dash = smoothstep(0.0, 0.3, 0.32 - abs(fract(a / 8.0) - 0.5));
  float marks = 0.7 * max(dash * max(band(o - 7.45, 0.09, px), band(o - 14.55, 0.09, px)), band(abs(o - 11.0) - 0.2, 0.07, px));
  float zebra = band(crossing, 2.6, px);
  marks = mix(marks, mix(step(0.5, fract(o / 1.3)), 0.5, smoothstep(0.35, 0.7, px)) * 0.8, zebra);
  surface = mix(surface, vec3(0.62), marks * fine);
  // The verge opens to a path at every crossing.
  float verge = 1.0 - smoothstep(${RING.verge.toFixed(1)} - px, ${RING.verge.toFixed(1)}, o);
  vec3 green = vec3(0.075, 0.165, 0.115) * (0.8 + 0.4 * noise2(vWorld.xz * 0.4));
  surface = mix(surface, mix(green, vec3(0.20, 0.215, 0.275), band(crossing, 3.4, px)), verge);
  surface = mix(surface, vec3(0.42, 0.45, 0.54), max(band(o - ${RING.verge.toFixed(1)}, 0.18, px), band(o - 0.2, 0.35, px)));
  float r2 = lamp * lamp + (o - ${(offset - square).toFixed(2)}) * (o - ${(offset - square).toFixed(2)});
  float glow = 0.75 * exp(-r2 / 110.0) + 0.11;
  color = surface * (SKYLIGHT + LAMP * glow * 0.85 + facadeGlow(vWorld, vec3(0.0, 1.0, 0.0)));
  color = dither(color);`,
    }),
    1,
  );
}
