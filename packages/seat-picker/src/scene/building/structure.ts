import type { Outline } from "@seatly/venue-core";
import { glslColor, type SharedUniforms } from "../glsl";
import { sceneMaterial } from "../materials";
import type { Part } from "../part";
import { outlineSamples, type BowlShape } from "../shape";
import { MeshBuilder, type Point } from "../sweep";
import { FLAG_ASIDE, frameAt, type BuildingPlan, type Place } from "./plan";

/** Finishes of the solid parts; the second texture coordinate carries them. */
const SLATE = 0;
const LINE = 1;
const SOFFIT = 2;
const VAULT = 3;
/** Kinds of glass, in the first texture coordinate. */
const SUN = 0;
const DOORS = 1000;
const SHAFT = 2000;
const LENS = 3000;

const COLUMN_SPACING = 8;
const ARC = 40;

/** Flags along the way to the main entrance: meters from the wall, and how many on each side. */
export const FLAGS = { from: 14, spacing: 7.5, count: 5, pole: 12 };

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const flat = (paint: number, x = 0) => [0, 1, 2, 3].map(() => [x, paint] as const);

/** Directions of a local frame. */
function axes(at: Place) {
  const o = at(0, 0, 0);
  return { right: minus(at(1, 0, 0), o), out: minus(at(0, 1, 0), o), up: [0, 1, 0] as Point };
}

type Box = { right: [number, number]; out: [number, number]; y: [number, number] };

/** A box in a local frame; `front` paints the face toward the square. */
function box(b: MeshBuilder, at: Place, { right: r, out: o, y }: Box, front: number): void {
  const d = axes(at);
  const neg = (v: Point): Point => [-v[0], -v[1], -v[2]];
  const face = (corners: Array<[number, number, number]>, paint: number, toward: Point) =>
    b.quad(
      corners.map((c) => at(...c)) as unknown as [Point, Point, Point, Point],
      flat(paint),
      toward,
    );
  const wall = (right: number, toward: Point) =>
    face(
      [
        [right, o[0], y[0]],
        [right, o[1], y[0]],
        [right, o[1], y[1]],
        [right, o[0], y[1]],
      ],
      SLATE,
      toward,
    );
  const floor = (level: number, paint: number, toward: Point) =>
    face(
      [
        [r[0], o[0], level],
        [r[1], o[0], level],
        [r[1], o[1], level],
        [r[0], o[1], level],
      ],
      paint,
      toward,
    );
  face(
    [
      [r[0], o[1], y[0]],
      [r[1], o[1], y[0]],
      [r[1], o[1], y[1]],
      [r[0], o[1], y[1]],
    ],
    front,
    d.out,
  );
  wall(r[0], neg(d.right));
  wall(r[1], d.right);
  floor(y[1], SLATE, d.up);
  if (y[0] > 0) floor(y[0], SOFFIT, neg(d.up));
}

/** The covered walk: a thin deck on columns around the whole building. */
function gallery(b: MeshBuilder, shape: BowlShape, plan: BuildingPlan): void {
  const { outline } = shape;
  const { y, edge } = plan.gallery;
  const inner = shape.parapet.outer - 2.4;
  const at = (u: number, o: number, h: number): Point => {
    const p = outline.point(u, o);
    return [p.x, h, p.z];
  };
  const samples = outlineSamples(shape.config, 16, 2);
  for (let i = 1; i < samples.length; i++) {
    const [u, v] = [samples[i - 1]!, samples[i]!];
    const [s, t] = [outline.arcLength(0, u, edge), outline.arcLength(0, v, edge)];
    const uv = (paint: number) =>
      [
        [s, paint],
        [t, paint],
        [t, paint],
        [s, paint],
      ] as const;
    const n = outline.normal((u + v) / 2);
    const top = [at(u, inner, y), at(v, inner, y), at(v, edge, y), at(u, edge, y)] as const;
    const low = y - 0.55;
    b.quad(top, uv(SLATE), [0, 1, 0]);
    b.quad([at(u, edge, low), at(v, edge, low), at(v, edge, y), at(u, edge, y)], uv(LINE), [
      n.x,
      0,
      n.z,
    ]);
    b.quad(
      [at(u, inner, low), at(v, inner, low), at(v, edge, low), at(u, edge, low)],
      uv(SOFFIT),
      [0, -1, 0],
    );
  }
  const place = edge - 0.7;
  for (const u of evenly(outline, place, COLUMN_SPACING)) {
    b.bar(at(u, place, 0), at(u, place, y - 0.5), 0.45);
  }
}

function evenly(outline: Outline, offset: number, spacing: number): number[] {
  const perimeter = outline.perimeter(offset);
  const count = Math.round(perimeter / spacing);
  return Array.from({ length: count }, (_, i) =>
    outline.paramAtArc(((i + 0.5) / count) * perimeter, offset),
  );
}

/** A frame with its light inside, doors and a small roof over them. */
function gates(b: MeshBuilder, glass: MeshBuilder, shape: BowlShape, plan: BuildingPlan): void {
  const { width, height, front, glass: pane } = plan.gate;
  const back = shape.parapet.outer - 2;
  const half = width / 2;
  const pier = 0.9;
  for (const g of plan.gates) {
    const at = frameAt(shape, g.u);
    const out: [number, number] = [back, front];
    box(b, at, { right: [-half, -half + pier], out, y: [0, height] }, LINE);
    box(b, at, { right: [half - pier, half], out, y: [0, height] }, LINE);
    const top: [number, number] = [height - 1, height];
    box(b, at, { right: [-half + pier, half - pier], out, y: top }, LINE);
    const inside = half - pier;
    glass.quad(
      [
        at(-inside, pane, 0),
        at(inside, pane, 0),
        at(inside, pane, height - 1),
        at(-inside, pane, height - 1),
      ],
      [
        [DOORS - inside, 0],
        [DOORS + inside, 0],
        [DOORS + inside, 1],
        [DOORS - inside, 1],
      ],
      axes(at).out,
    );
  }
}

/** The main entrance: a glass sun that rises from the ground under a vault. */
function mainEntrance(
  b: MeshBuilder,
  glass: MeshBuilder,
  shape: BowlShape,
  plan: BuildingPlan,
): void {
  if (!plan.main) return;
  const { u, radius: r, front, glass: pane } = plan.main;
  const at = frameAt(shape, u);
  const { right, out } = axes(at);
  const back = shape.parapet.outer - 2.4;
  const shell = r + 1.3;
  const on = (a: number, radius: number, o: number) =>
    at(-Math.cos(a) * radius, o, Math.sin(a) * radius);
  for (let i = 0; i < ARC; i++) {
    const [a, c] = [(i / ARC) * Math.PI, ((i + 1) / ARC) * Math.PI];
    const m = (a + c) / 2;
    const away = right.map((v, k) => -v * Math.cos(m) + (k === 1 ? Math.sin(m) : 0));
    const outward = away as unknown as Point;
    const inward = away.map((v) => -v) as unknown as Point;
    const uv = (paint: number) =>
      [
        [a, paint],
        [c, paint],
        [c, paint],
        [a, paint],
      ] as const;
    b.quad(
      [on(a, shell, back), on(c, shell, back), on(c, shell, front), on(a, shell, front)],
      uv(VAULT),
      outward,
    );
    b.quad(
      [on(a, r, front), on(c, r, front), on(c, shell, front), on(a, shell, front)],
      uv(LINE),
      out,
    );
    b.quad([on(a, r, pane), on(c, r, pane), on(c, r, front), on(a, r, front)], uv(SOFFIT), inward);
    const [p, q] = [on(a, r, pane), on(c, r, pane)];
    glass.quad(
      [at(0, pane, 0), p, q, q],
      [
        [SUN, 0],
        [-Math.cos(a) * r, Math.sin(a) * r],
        [-Math.cos(c) * r, Math.sin(c) * r],
        [-Math.cos(c) * r, Math.sin(c) * r],
      ],
      out,
    );
  }
  // A thin roof over the row of doors.
  const half = r * 0.82;
  box(b, at, { right: [-half, half], out: [pane - 0.2, front + 2.6], y: [4.4, 4.85] }, LINE);
  // Poles of the flags.
  for (const { side, offset } of flagPlaces(shape)) {
    b.bar(at(side * FLAG_ASIDE, offset, 0), at(side * FLAG_ASIDE, offset, FLAGS.pole), 0.22);
  }
}

export function flagPlaces(shape: BowlShape): Array<{ side: 1 | -1; offset: number }> {
  return ([-1, 1] as const).flatMap((side) =>
    Array.from({ length: FLAGS.count }, (_, i) => ({
      side,
      offset: shape.parapet.outer + FLAGS.from + i * FLAGS.spacing,
    })),
  );
}

/** Stair towers: a ramp winds up inside a glass cylinder, like the lens of a lighthouse. */
function towers(b: MeshBuilder, glass: MeshBuilder, shape: BowlShape, plan: BuildingPlan): void {
  const { radius, offset, height } = plan.tower;
  const steps = 28;
  for (const t of plan.towers) {
    const c = shape.outline.point(t.u, offset);
    const on = (i: number, r: number, y: number): Point => {
      const a = (i / steps) * 2 * Math.PI;
      return [c.x + Math.cos(a) * r, y, c.z + Math.sin(a) * r];
    };
    const cap = radius + 0.7;
    const dome = radius * 0.82;
    for (let i = 0; i < steps; i++) {
      const a = ((i + 0.5) / steps) * 2 * Math.PI;
      const away: Point = [Math.cos(a), 0, Math.sin(a)];
      const [s, e] = [SHAFT + i / steps, SHAFT + (i + 1) / steps];
      glass.quad(
        [on(i, radius, 0), on(i + 1, radius, 0), on(i + 1, radius, height), on(i, radius, height)],
        [
          [s, 0],
          [e, 0],
          [e, height],
          [s, height],
        ],
        away,
      );
      const roof = height + 0.6;
      b.quad(
        [on(i, cap, height), on(i + 1, cap, height), on(i + 1, cap, roof), on(i, cap, roof)],
        flat(LINE),
        away,
      );
      b.quad(
        [on(i, cap, roof), on(i + 1, cap, roof), on(i + 1, dome, roof), on(i, dome, roof)],
        flat(SLATE),
        [0, 1, 0],
      );
      for (let k = 0; k < 5; k++) {
        const [lo, hi] = [(k / 5) * (Math.PI / 2), ((k + 1) / 5) * (Math.PI / 2)];
        const at = (j: number, e: number) =>
          on(j, dome * Math.cos(e), roof + dome * 0.8 * Math.sin(e));
        glass.quad([at(i, lo), at(i + 1, lo), at(i + 1, hi), at(i, hi)], flat(roof, LENS), [
          away[0],
          1,
          away[2],
        ]);
      }
    }
  }
}

/** Everything solid that stands in front of the wall, and the glass in it: two draw calls. */
export function createStructure(
  part: Part,
  shape: BowlShape,
  plan: BuildingPlan,
  shared: SharedUniforms,
): void {
  const solid = new MeshBuilder();
  const glass = new MeshBuilder();
  gallery(solid, shape, plan);
  gates(solid, glass, shape, plan);
  mainEntrance(solid, glass, shape, plan);
  towers(solid, glass, shape, plan);
  part.add(
    solid.build(),
    sceneMaterial({
      shared,
      haze: false,
      fragment: /* glsl */ `
  // Bars carry their thickness here, always less than half a meter.
  float paint = floor(vUv.y + 0.3);
  vec3 slate = ${glslColor("#54669a")};
  if (paint == ${LINE.toFixed(1)}) color = ${glslColor("#cfeaf5")} * 1.08;
  else if (paint == ${SOFFIT.toFixed(1)}) color = ${glslColor("#ffb066")} * 0.95;
  else {
    // Skylight from above, and the coral light that lies over the square from below.
    color = slate * (0.16 + 0.20 * max(vNormal.y, 0.0) + 0.10 * abs(vNormal.x));
    color += ${glslColor("#ff6a48")} * 0.22 * exp(-vWorld.y * 0.22) * (1.0 - max(vNormal.y, 0.0));
    if (paint == ${VAULT.toFixed(1)}) {
      // Rays of light run over the vault.
      float ray = abs(fract(vUv.x / 3.14159 * 14.0) - 0.5);
      color += ${glslColor("#ff6a48")} * 0.75 * smoothstep(0.44, 0.49, ray);
    }
  }`,
    }),
  );
  const r = plan.main?.radius ?? 1;
  part.add(
    glass.build(),
    sceneMaterial({
      shared,
      haze: false,
      header: /* glsl */ `
/** Row of doors: frames, handles and the light behind them. */
vec3 doors(float x, float y, float px) {
  float leaf = abs(fract(x / 1.5) - 0.5) * 1.5;
  float frame = smoothstep(0.62 - px, 0.66, leaf);
  float busy = noise2(vec2(x * 1.4, 7.0)) * smoothstep(2.0, 0.8, y);
  return ${glslColor("#ffd6a4")} * (1.05 - 0.5 * busy) * (1.0 - 0.8 * frame * (1.0 - smoothstep(0.3, 1.2, px)));
}`,
      fragment: /* glsl */ `
  vec3 apricot = ${glslColor("#ffb066")};
  vec3 coral = ${glslColor("#ff5d45")};
  vec3 wine = ${glslColor("#8c2c45")};
  vec3 dark = ${glslColor("#16213f")};
  float px = fwidth(vWorld.x) + fwidth(vWorld.z);
  if (vUv.x > ${((SHAFT + LENS) / 2).toFixed(1)}) {
    // The lamp of the lighthouse: a small sun.
    color = mix(coral, apricot * 1.35, clamp((vWorld.y - ${plan.tower.height.toFixed(2)}) / 2.4, 0.0, 1.0));
  } else if (vUv.x > ${((DOORS + SHAFT) / 2).toFixed(1)}) {
    float turn = vUv.x - ${SHAFT.toFixed(1)};
    float up = vUv.y / ${plan.tower.height.toFixed(2)};
    float step1 = fract(vUv.y / 5.2 - turn);
    float ramp = 1.0 - smoothstep(0.16, 0.20, step1);
    float handrail = smoothstep(0.30, 0.32, step1) * (1.0 - smoothstep(0.35, 0.37, step1));
    float bars = smoothstep(0.40, 0.46, abs(fract(turn * 22.0) - 0.5)) * (1.0 - smoothstep(0.15, 0.5, px));
    vec3 light = mix(apricot * 1.15, coral, smoothstep(0.05, 0.6, up));
    light = mix(light, wine, smoothstep(0.55, 1.0, up));
    // The lamp room at the top.
    light = mix(light, apricot * 1.45, smoothstep(0.915, 0.925, up));
    float round1 = 0.45 + 0.55 * max(dot(vNormal, normalize(vec3(uEye.x - vWorld.x, 0.0, uEye.z - vWorld.z))), 0.0);
    color = light * round1 * (1.0 - 0.45 * bars) * (1.0 - 0.3 * handrail);
    color = mix(color, ${glslColor("#cfeaf5")} * 0.62 * round1, max(ramp * step(up, 0.915), step(abs(up - 0.915), 0.011)));
  } else if (vUv.x > ${(DOORS / 2).toFixed(1)}) {
    float x = vUv.x - ${DOORS.toFixed(1)};
    float y = vWorld.y;
    color = mix(coral, apricot, 0.35 + 0.65 * (1.0 - vUv.y)) * 0.95;
    if (y < 3.2) color = doors(x, y, px);
    color = mix(color, dark, step(3.2, y) * step(y, 3.6) * 0.85);
  } else {
    float d = length(vUv);
    float s = d / ${r.toFixed(3)};
    float a = atan(vUv.y, vUv.x) / 3.14159 * 14.0;
    float wedge = step(0.5, fract(a * 0.5));
    // The sun, and the sky it colors, in panes that run like rays.
    color = mix(coral * 1.0, wine * 1.1, smoothstep(0.55, 1.0, s)) * (0.82 + 0.3 * wedge);
    color = mix(color, apricot * 1.35, 1.0 - smoothstep(0.545, 0.555, s));
    float bar = (0.5 - abs(fract(a) - 0.5)) / 14.0 * 3.14159 * d;
    float lines = 1.0 - smoothstep(0.10, 0.14 + px * 0.5, bar);
    lines = max(lines, 1.0 - smoothstep(0.12, 0.16 + px * 0.5, abs(d - ${(r * 0.55).toFixed(3)})));
    lines = max(lines, 1.0 - smoothstep(0.10, 0.14 + px * 0.5, abs(d - ${(r * 0.8).toFixed(3)})));
    color = mix(color, dark, lines * 0.8);
    if (vUv.y < 4.4 && abs(vUv.x) < ${(r * 0.82).toFixed(3)}) color = mix(doors(vUv.x, vUv.y, px), dark, step(3.7, vUv.y) * 0.85);
  }`,
    }),
  );
}
