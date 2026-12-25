import { glslColor, type SharedUniforms } from "../glsl";
import { sceneMaterial } from "../materials";
import type { Part } from "../part";
import { outlineSamples, type BowlShape } from "../shape";
import { MeshBuilder } from "../sweep";
import { frameAt, wallOffset, type BuildingPlan } from "./plan";

/** Fins along the wall, meters: spacing, thickness and depth. */
const FIN = { spacing: 2.4, thick: 0.5, deep: 0.95 };
/** Texture coordinates that tell the parts of the wall apart. */
const FRONT = 100;
const SIDE = 200;

/** The outer wall: light that rises between real fins, and one pale line that closes it. */
export function createFacade(
  part: Part,
  shape: BowlShape,
  plan: BuildingPlan,
  shared: SharedUniforms,
): void {
  const { parapet, outline } = shape;
  const samples = outlineSamples(shape.config, 16, 2);
  const middle = (parapet.outer + wallOffset(shape, 0)) / 2;
  const perimeter = outline.perimeter(middle);
  const count = Math.round(perimeter / FIN.spacing);
  const wall = new MeshBuilder().sweep(outline, samples, [
    [parapet.outer, parapet.y],
    [wallOffset(shape, 0), 0],
  ]);
  const [y0, y1] = [plan.gallery.y, parapet.y - 0.4];
  for (let k = 0; k < count; k++) {
    const arc = (k / count) * perimeter;
    const at = frameAt(shape, outline.paramAtArc(arc, middle));
    const out = at(0, 1, 0).map((v, i) => v - at(0, 0, 0)[i]!) as [number, number, number];
    const corner = (right: number, deep: number, y: number) =>
      at(right, wallOffset(shape, y) + deep, y);
    const h = FIN.thick / 2;
    // Every face takes the light of one bay. On the line between two it would flicker.
    const uv = (kind: number, bay = 0.1) => [0, 1, 2, 3].map(() => [arc + bay, kind] as const);
    wall.quad(
      [
        corner(-h, FIN.deep, y0),
        corner(h, FIN.deep, y0),
        corner(h, FIN.deep, y1),
        corner(-h, FIN.deep, y1),
      ],
      uv(FRONT),
      out,
    );
    for (const side of [-h, h]) {
      const aside = at(side, 0, 0).map((v, i) => v - at(0, 0, 0)[i]!) as [number, number, number];
      wall.quad(
        [
          corner(side, 0, y0),
          corner(side, FIN.deep, y0),
          corner(side, FIN.deep, y1),
          corner(side, 0, y1),
        ],
        // Looking at the wall, the arc grows to the left.
        uv(SIDE, side < 0 ? 0.1 : -0.1),
        aside,
      );
    }
  }
  part.add(
    wall.build(),
    sceneMaterial({
      shared,
      haze: false,
      fragment: /* glsl */ `
  float h = clamp(vWorld.y / ${parapet.y.toFixed(3)}, 0.0, 1.0);
  float x = vUv.x / ${(perimeter / count).toFixed(5)};
  float px = fwidth(x);
  // Where the light ends draws a slow wave: a skyline.
  float wave = 0.52 + 0.17 * sin(vUv.x * 0.031 + 1.0) + 0.09 * sin(vUv.x * 0.083);
  wave += 0.10 * (mix(hash11(floor(x)), 0.5, smoothstep(0.3, 0.9, px)) - 0.5);
  ${behindSigns(shape, plan)}
  float light = 1.0 - smoothstep(wave - 0.34, wave, h);
  vec3 lamp = mix(${glslColor("#ffb066")} * 1.25, ${glslColor("#e2413a")}, smoothstep(0.0, wave, h)) * light;
  float slab = smoothstep(0.44, 0.48, abs(fract(vWorld.y / 5.2) - 0.5));
  if (vUv.y > ${(SIDE - 1).toFixed(1)}) {
    // The sides of the fins catch the light of their bay.
    color = ${glslColor("#1a2648")} * 0.55 + lamp * 0.72;
  } else if (vUv.y > ${(FRONT - 1).toFixed(1)}) {
    color = ${glslColor("#1f2d55")} * (0.55 + 0.35 * h) + lamp * 0.10;
  } else if (vWorld.y < ${plan.gallery.y.toFixed(3)}) {
    // The lobby behind the covered walk: a glass wall with people and lamps behind it.
    float pane = smoothstep(0.42, 0.46, abs(fract(x * 2.0) - 0.5));
    float beam = step(${(plan.gallery.y * 0.66).toFixed(3)}, vWorld.y) * step(vWorld.y, ${(plan.gallery.y * 0.72).toFixed(3)});
    float busy = noise2(vec2(vUv.x * 0.9, 2.0)) * smoothstep(2.2, 0.6, vWorld.y);
    color = ${glslColor("#ffc48a")} * (0.62 + 0.3 * h) * (1.0 - 0.6 * busy);
    color *= 1.0 - 0.75 * max(mix(pane, 0.2, smoothstep(0.2, 0.6, px)), beam);
  } else {
    color = ${glslColor("#1a2648")} * 0.35 + lamp * 1.15 * (1.0 - 0.45 * slab);
  }`,
    }),
  );
  const rim = parapet.outer + FIN.deep + 0.2;
  part.add(
    new MeshBuilder()
      .sweep(outline, samples, [
        [parapet.outer - 0.1, parapet.y + 0.05],
        [rim, parapet.y + 0.05],
        [rim, parapet.y - 0.7],
        [parapet.outer - 0.1, parapet.y - 0.7],
      ])
      .build(),
    sceneMaterial({
      shared,
      haze: false,
      fragment: /* glsl */ `
  color = mix(${glslColor("#2a3860")}, ${glslColor("#cfeaf5")} * 1.1, step(abs(vNormal.y), 0.5));`,
    }),
  );
}

/** The light of the wall stays below the name, so the letters stand against the night. */
function behindSigns(shape: BowlShape, plan: BuildingPlan): string {
  const f = (x: number) => x.toFixed(4);
  return plan.signs
    .map((s) => {
      const n = shape.outline.normal(s.u);
      const p = shape.outline.point(s.u, 0);
      const right = `dot(vWorld.xz - vec2(${f(p.x)}, ${f(p.z)}), vec2(${f(n.z)}, ${f(-n.x)}))`;
      const front = `step(0.0, dot(vWorld.xz, vec2(${f(n.x)}, ${f(n.z)})))`;
      const half = s.width / 2;
      const below = (s.y - s.height / 2 + 1) / shape.parapet.y;
      return `wave = mix(wave, min(wave, ${f(below)}), ${front} * (1.0 - smoothstep(${f(half)}, ${f(half + 14)}, abs(${right}))));`;
    })
    .join("\n  ");
}
