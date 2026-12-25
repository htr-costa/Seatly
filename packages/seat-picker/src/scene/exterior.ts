import { BackSide, SphereGeometry } from "three";
import { CITY_RADIUS, NIGHT, PLAZA_WIDTH, stalls } from "./city";
import { glslColor, HORIZON, type SharedUniforms } from "./glsl";
import { sceneMaterial } from "./materials";
import { Part } from "./part";
import { outlineSamples, type BowlShape } from "./shape";
import { sparks, type Lamp } from "./sparks";
import { MeshBuilder } from "./sweep";

/** Spacing of the facade fins, meters. */
const FIN = 2.4;
/** Lamp post rings of the plaza: distance from the facade and spacing, meters. */
const LAMP_RINGS = [
  { distance: 10, spacing: 15 },
  { distance: 35, spacing: 21 },
];

function facade(part: Part, shape: BowlShape, shared: SharedUniforms): void {
  const { parapet } = shape;
  const samples = outlineSamples(shape.config, 16, 2);
  const lean = 2.2;
  part.add(
    new MeshBuilder()
      .sweep(shape.outline, samples, [
        [parapet.outer, parapet.y],
        [parapet.outer - lean, 0],
      ])
      .build(),
    sceneMaterial({
      shared,
      haze: false,
      fragment: /* glsl */ `
  float h = clamp(vWorld.y / ${parapet.y.toFixed(3)}, 0.0, 1.0);
  float x = vUv.x / ${FIN.toFixed(2)};
  float px = fwidth(x);
  // Tall fins with light rising between them. Where the light ends draws a slow wave: a skyline.
  float fin = smoothstep(0.30, 0.36, abs(fract(x) - 0.5));
  fin = mix(fin, 0.4, smoothstep(0.3, 0.9, px));
  float bay = floor(x);
  float wave = 0.52 + 0.17 * sin(vUv.x * 0.031 + 1.0) + 0.09 * sin(vUv.x * 0.083);
  wave += 0.10 * (mix(hash11(bay), 0.5, smoothstep(0.3, 0.9, px)) - 0.5);
  float light = 1.0 - smoothstep(wave - 0.34, wave, h);
  vec3 low = ${glslColor("#ffb066")} * 1.25;
  vec3 high = ${glslColor("#e2413a")};
  vec3 lamp = mix(low, high, smoothstep(0.0, wave, h));
  vec3 shell = ${glslColor("#1a2648")} * (0.35 + 0.35 * fin);
  color = shell + lamp * light * (1.0 - 0.86 * fin) * 0.95;
  // Floor slabs cross the light.
  color *= 1.0 - 0.45 * smoothstep(0.44, 0.48, abs(fract(vWorld.y / 5.2) - 0.5)) * light;`,
    }),
  );
  // One pale line closes the wall against the night.
  const rim = new MeshBuilder().sweep(shape.outline, samples, [
    [parapet.outer - 0.1, parapet.y + 0.05],
    [parapet.outer + 0.5, parapet.y + 0.05],
    [parapet.outer + 0.5, parapet.y - 0.7],
  ]);
  part.add(
    rim.build(),
    sceneMaterial({
      shared,
      haze: false,
      fragment: /* glsl */ `
  color = mix(${glslColor("#2a3860")}, ${glslColor("#cfeaf5")} * 1.1, step(abs(vNormal.y), 0.5));`,
    }),
  );
}

/** Texture coordinates from here on mark the stalls in the mesh of the lamp posts. */
const STALL_UV = 100;

/** A small tent with a striped roof, turned with the wall. */
function stall(b: MeshBuilder, x: number, z: number, n: { x: number; z: number }): void {
  const at = (r: number, side: number, y: number): [number, number, number] => [
    x + n.x * r - n.z * side,
    y,
    z + n.z * r + n.x * side,
  ];
  const ring = (half: number, y: number) =>
    [
      [-half, -half],
      [half, -half],
      [half, half],
      [-half, half],
    ].map(([r, s]) => at(r!, s!, y));
  const [foot, top, eaves] = [ring(1.7, 0), ring(1.7, 2.3), ring(2.3, 2.2)];
  const point = at(0, 0, 3.9);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const face = (points: Array<[number, number, number]>, us: number[]) =>
      points.map((p, k) => b.vertex(...p, 0, 1, 0, STALL_UV + us[k]!));
    const wall = face([foot[i]!, foot[j]!, top[j]!, top[i]!], [0, 1, 1, 0]);
    b.hardQuad(wall[1]!, wall[0]!, wall[3]!, wall[2]!);
    const roof = face([eaves[i]!, eaves[j]!, point, point], [0, 1, 0.5, 0.5]);
    b.hardQuad(roof[1]!, roof[0]!, roof[3]!, roof[2]!);
  }
}

function plaza(part: Part, shape: BowlShape, shared: SharedUniforms): void {
  const inner = shape.parapet.outer - 3;
  const outer = shape.parapet.outer + PLAZA_WIDTH;
  const rings = LAMP_RINGS.map((r) => {
    const offset = shape.parapet.outer + r.distance;
    const perimeter = shape.outline.perimeter(offset);
    return { offset, perimeter, count: Math.round(perimeter / r.spacing) };
  });

  // Each vertex carries its share of every lamp ring's perimeter, so pools land under the lamps.
  const samples = outlineSamples(shape.config, 18, 4);
  const b = new MeshBuilder();
  const steps = 10;
  for (let k = 0; k < steps; k++) {
    let previous: [number, number] | null = null;
    for (const u of samples) {
      const at = (o: number) => {
        const p = shape.outline.point(u, o);
        return b.vertex(
          p.x,
          0,
          p.z,
          0,
          1,
          0,
          shape.outline.arcLength(0, u, rings[0]!.offset) / rings[0]!.perimeter,
          shape.outline.arcLength(0, u, rings[1]!.offset) / rings[1]!.perimeter,
        );
      };
      const i = at(inner + ((outer - inner) * k) / steps);
      const j = at(inner + ((outer - inner) * (k + 1)) / steps);
      if (previous) {
        const [pi, pj] = previous;
        b.triangle(pi, i, pj);
        b.triangle(i, j, pj);
      }
      previous = [i, j];
    }
  }
  const pool = (i: number) => {
    const r = rings[i]!;
    const spacing = r.perimeter / r.count;
    return `{
    float along = (fract(${i === 0 ? "vUv.x" : "vUv.y"} * ${r.count.toFixed(1)} + 0.5) - 0.5) * ${spacing.toFixed(3)};
    float d2 = along * along + (o - ${r.offset.toFixed(3)}) * (o - ${r.offset.toFixed(3)});
    pools += exp(-d2 / 95.0) + 0.9 * exp(-d2 / 7.0);
  }`;
  };
  part.add(
    b.build(),
    sceneMaterial({
      shared,
      haze: false,
      fragment: /* glsl */ `
  float o = bowlOffset(vWorld.xz);
  float pools = 0.0;
  ${pool(0)}
  ${pool(1)}
  float t = (o - ${shape.parapet.outer.toFixed(3)}) / ${PLAZA_WIDTH.toFixed(1)};
  float grain = noise2(vWorld.xz * 0.11 + 4.0);
  // Slate paving in broad courses that follow the building, like ripples around it.
  float course = fract(o / 7.4);
  float melt = smoothstep(0.1, 0.5, fwidth(o / 7.4));
  float pale = mix(smoothstep(0.46, 0.5, course) * (1.0 - smoothstep(0.96, 1.0, course)), 0.5, melt);
  vec3 stone = ${glslColor("#54669a")} * mix(0.62, 1.0, pale) * (0.86 + 0.28 * grain);
  // The coral light of the facade runs out over the courses, brighter on the polished ones.
  float spill = exp(-max(t, 0.0) * 4.2);
  color = stone * (0.22 + 0.46 * pools);
  color += ${glslColor("#ff6a48")} * spill * mix(0.55, 0.26, pale);
  color += ${glslColor("#bcd8f2")} * 0.06 * pools * pools;
  // Contact shadow at the foot of the wall.
  color *= 0.45 + 0.55 * smoothstep(-2.4, 1.6, o - ${shape.parapet.outer.toFixed(3)});
  // A pale curb closes the square toward the ring road.
  float curb = smoothstep(${(PLAZA_WIDTH - 0.9).toFixed(1)}, ${(PLAZA_WIDTH - 0.6).toFixed(1)}, t * ${PLAZA_WIDTH.toFixed(1)});
  color = mix(color, ${glslColor("#54669a")} * 0.42, curb);
  color = dither(color);`,
    }),
  );

  // Lamp posts: thin poles and a glowing head.
  const poles = new MeshBuilder();
  const heads: Lamp[] = [];
  for (const r of rings) {
    for (let i = 0; i < r.count; i++) {
      const p = shape.outline.point(
        shape.outline.paramAtArc((i / r.count) * r.perimeter, r.offset),
        r.offset,
      );
      poles.bar([p.x, 0, p.z], [p.x, 6.4, p.z], 0.16);
      heads.push({ x: p.x, y: 6.6, z: p.z, power: 1 });
    }
  }
  for (const { x, z, n } of stalls(shape)) stall(poles, x, z, n);
  part.add(
    poles.build(),
    sceneMaterial({
      shared,
      haze: false,
      fragment: /* glsl */ `
  if (vUv.x < ${STALL_UV.toFixed(1)}) color = ${glslColor("#46547c")} * (0.2 + 0.5 * vWorld.y / 6.4);
  else if (vNormal.y < 0.1) {
    // The open counter, lit from inside, over a dark base.
    color = mix(${glslColor("#ffb877")} * 0.85, ${glslColor("#16213f")}, step(vWorld.y, 1.0));
  } else {
    float stripe = step(0.5, fract((vUv.x - ${STALL_UV.toFixed(1)}) * 3.0));
    color = mix(${glslColor("#ff5d45")}, ${glslColor("#d9f1f5")}, stripe) * (0.34 + 0.2 * vNormal.x);
  }`,
    }),
  );
  part.addObject(sparks(part, shared, heads));
}

function sky(part: Part, shared: SharedUniforms): void {
  const mesh = part.add(
    new SphereGeometry(CITY_RADIUS * 2.3, 32, 16),
    sceneMaterial({
      shared,
      haze: false,
      fragment: /* glsl */ `
  float h = normalize(vWorld).y;
  vec3 zenith = ${glslColor("#080e2c")};
  vec3 middle = ${glslColor("#162a64")};
  vec3 low = ${glslColor(HORIZON)};
  vec3 dusk = mix(low, middle, smoothstep(0.0, 0.30, h));
  dusk = mix(dusk, zenith, smoothstep(0.22, 0.75, h));
  float veil = noise2(vWorld.xz / (abs(vWorld.y) + 300.0) * 5.0);
  dusk *= 0.93 + 0.14 * veil;
  vec3 night = ${glslColor(NIGHT)} * 0.55;
  color = mix(night, dusk, uInside);
  color = dither(color);`,
      params: { side: BackSide, depthWrite: false },
    }),
    // After everything solid: from above the city covers all of it, and hidden pixels cost nothing.
    10,
  );
  mesh.frustumCulled = false;
}

/** What surrounds the bowl: facade, lit square and sky. */
export function createExterior(shape: BowlShape, shared: SharedUniforms): Part {
  const part = new Part();
  sky(part, shared);
  plaza(part, shape, shared);
  facade(part, shape, shared);
  return part;
}
