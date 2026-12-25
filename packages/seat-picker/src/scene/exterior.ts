import type { Vec2 } from "@seatly/venue-core";
import { BackSide, SphereGeometry } from "three";
import { FLAG_ASIDE, planBuilding } from "./building";
import { CITY_RADIUS, NIGHT, PLAZA_WIDTH, stalls } from "./city";
import { glslColor, HORIZON, type SharedUniforms } from "./glsl";
import { sceneMaterial } from "./materials";
import { Part } from "./part";
import { outlineSamples, type BowlShape } from "./shape";
import { sparks, type Lamp } from "./sparks";
import { MeshBuilder } from "./sweep";

/** Lamp post rings of the plaza: distance from the facade and spacing, meters. */
const LAMP_RINGS = [
  { distance: 10, spacing: 15 },
  { distance: 35, spacing: 21 },
];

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

/**
 * GLSL for the reflection of the glass sun on the square, as on water: broken streaks close to
 * the doors, and rays that run out over the paving. x is how
 * much light, y its color, z where no lamps stand and w the dark paving under it.
 */
function sunOnGround(p: Vec2, n: Vec2, radius: number, front: number): string {
  const f = (x: number) => x.toFixed(4);
  return /* glsl */ `
vec4 sunOnGround(vec2 w) {
  vec2 q = w - vec2(${f(p.x)}, ${f(p.z)});
  vec2 c = vec2(dot(q, vec2(${f(n.z)}, ${f(-n.x)})), dot(q, vec2(${f(n.x)}, ${f(n.z)})) - ${f(front)});
  float d = length(c);
  float side = step(0.0, dot(w, vec2(${f(n.x)}, ${f(n.z)})));
  float place = side * (1.0 - smoothstep(${f(FLAG_ASIDE + 4)}, ${f(FLAG_ASIDE + 8)}, abs(c.x)));
  // Courses of 1.2 m. Farther from the doors the streaks are thinner, shorter and more broken.
  float row = c.y / 1.2;
  float k = floor(row);
  float t = clamp(c.y / ${f(radius)}, 0.0, 1.0);
  float thick = mix(0.94, 0.34, t);
  float line = mix(1.0 - smoothstep(thick - 0.1, thick, fract(row)), thick, smoothstep(0.3, 0.9, fwidth(row)));
  float wide = sqrt(max(1.0 - t * t, 0.0)) * ${f(radius)} * (0.72 + 0.42 * hash11(k + 3.0));
  float shift = (hash11(k + 17.0) - 0.5) * 5.0 * t;
  float broken = smoothstep(0.30, 0.42, noise2(vec2(c.x * 0.16 + k * 7.3, k)) + 0.5 * (1.0 - t));
  float streak = line * broken * (1.0 - smoothstep(wide - 1.2, wide + 0.4, abs(c.x + shift)));
  float a = atan(max(c.y, 0.0), c.x) / 3.14159 * 14.0;
  float ray = smoothstep(0.0, 0.06, abs(fract(a * 0.5) - 0.5) - 0.25);
  float reach = smoothstep(${f(radius + 1)}, ${f(radius + 1.6)}, d) * (1.0 - smoothstep(${f(radius + 3)}, ${f(radius + 26)}, d));
  float ahead = step(0.0, c.y);
  float light = ahead * side * (streak * mix(0.85, 0.5, t) + ray * reach * 0.36);
  float dark = side * (1.0 - smoothstep(${f(radius * 0.8)}, ${f(radius + 27)}, d)) * 0.85;
  return vec4(light, smoothstep(0.1, 0.95, d / ${f(radius)}), place, dark);
}
`;
}

function plaza(part: Part, shape: BowlShape, shared: SharedUniforms): void {
  const inner = shape.parapet.outer - 3;
  const outer = shape.parapet.outer + PLAZA_WIDTH;
  const rings = LAMP_RINGS.map((r) => {
    const offset = shape.parapet.outer + r.distance;
    const perimeter = shape.outline.perimeter(offset);
    return { offset, perimeter, count: Math.round(perimeter / r.spacing) };
  });

  const { main } = planBuilding(shape);
  const at = main && { p: shape.outline.point(main.u, 0), n: shape.outline.normal(main.u) };
  /** The sun of the main entrance lies on the paving in front of it: no lamps there. */
  const onCarpet = (x: number, z: number) =>
    at !== null &&
    x * at.n.x + z * at.n.z > 0 &&
    Math.abs((x - at.p.x) * at.n.z - (z - at.p.z) * at.n.x) < FLAG_ASIDE + 6;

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
      header: main && at ? sunOnGround(at.p, at.n, main.radius, main.front) : "",
      fragment: /* glsl */ `
  float o = bowlOffset(vWorld.xz);
  float pools = 0.0;
  ${pool(0)}
  ${pool(1)}
  ${main ? `vec4 sunrise = sunOnGround(vWorld.xz);\n  pools *= 1.0 - sunrise.z;` : ""}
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
  ${main ? `color = mix(color, stone * 0.3, sunrise.w);\n  color += mix(${glslColor("#ffb066")}, ${glslColor("#ff5d45")}, sunrise.y) * sunrise.x;` : ""}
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
      if (onCarpet(p.x, p.z)) continue;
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

/** What surrounds the building: the lit square and the sky. */
export function createExterior(shape: BowlShape, shared: SharedUniforms): Part {
  const part = new Part();
  sky(part, shared);
  plaza(part, shape, shared);
  return part;
}
