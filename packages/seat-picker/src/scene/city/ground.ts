import { ShaderMaterial } from "three";
import { COMMON, COMMON_VERTEX, OUTPUT, type SharedUniforms } from "../glsl";
import type { Part } from "../part";
import type { BowlShape } from "../shape";
import { cityGlsl, GROUND_Y, LAMP_SPACING } from "./glsl";
import { instances } from "./instances";
import {
  BANK_LAMPS,
  CELL_KINDS,
  HARBOR,
  MEDIAN,
  PARK,
  PLAZA_WIDTH,
  RING,
  SIDEWALK,
  type CellKind,
  type City,
} from "./plan";

const is = (kind: CellKind) => `vKind.x == ${CELL_KINDS.indexOf(kind).toFixed(1)}`;

const HEADER = /* glsl */ `
const vec3 ASPHALT = vec3(0.070, 0.086, 0.130);
const vec3 WALK = vec3(0.20, 0.215, 0.275);
const vec3 PAINT = vec3(0.62, 0.62, 0.62);
const vec3 GRASS = vec3(0.075, 0.165, 0.115);
const float LAMPS = ${LAMP_SPACING.toFixed(1)};

/** Meters beyond the curb of a block with rounded corners; negative on the block. */
float curb(vec2 v, vec2 extent) {
  vec2 e = abs(v) - extent + 4.0;
  return length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 4.0;
}

/** Lamps over the middle of a street: s.x along it, s.y from the middle. Light, distance. */
vec2 lampRow(vec2 s, float line, float reach) {
  float i = floor(s.x / LAMPS + 0.5);
  float a = s.x - i * LAMPS;
  float r2 = a * a + s.y * s.y;
  float power = 0.72 + 0.4 * hash21(vec2(i, line * 0.37));
  float pool = 0.8 * exp(-r2 / reach) + 0.7 * exp(-r2 / 6.0);
  return vec2(power * pool + 0.10 * exp(-s.y * s.y / reach), sqrt(r2));
}

/** A lamp seen from above: a point that gets fainter, never smaller than a pixel. */
float bulb(float r, float px) {
  float a = max(0.42, 0.6 * px);
  return 0.176 / (a * a) * (1.0 - smoothstep(a - 0.5 * px, a + 0.5 * px, r));
}

/** Roofs of parked cars, in a few colors. */
vec3 paintwork(float r) {
  vec3 c = mix(vec3(0.42, 0.45, 0.52), vec3(0.15, 0.18, 0.28), step(0.45, r));
  c = mix(c, vec3(0.45, 0.13, 0.10), step(0.86, r));
  return mix(c, vec3(0.16, 0.30, 0.42), step(0.93, r));
}
/** A car around the origin, headed along x. rgb and coverage. */
vec4 car(vec2 k, float r, float px) {
  float glass = band(abs(k.x + 0.1) - 1.05, 0.28, px) * band(k.y, 0.7, px);
  return vec4(mix(paintwork(r), vec3(0.03, 0.04, 0.07), 0.8 * glass), box(k, vec2(2.1, 0.86), px));
}
`;

/** Cars parked along the curbs, lane marks, crossings, and the green middle of the avenues. */
const STREET = /* glsl */ `
  bool alongP = e.y > e.x;
  // Along the street, from its middle, and from the nearest crossing.
  vec2 s = alongP ? vec2(vCity.x, abs(toQ)) : vec2(vCity.y, abs(toP));
  float inside = alongP ? -e.x : -e.y;
  float width = alongP ? streetQ : streetP;
  float fine = 1.0 - smoothstep(0.7, 1.5, px);
  surface = ASPHALT;
  if (fine > 0.0) {
    float dash = smoothstep(0.0, 0.3, 0.32 - abs(fract(s.x / 8.0) - 0.5)) * step(6.0, inside);
    float middle = width > 7.0 ? band(s.y - (width > 10.0 ? 5.6 : 3.5), 0.09, px) : band(s.y, 0.09, px);
    float stop = band(inside - 3.4, 1.4, px) * step(s.y, width - 0.8);
    float zebra = stop * mix(step(0.5, fract(s.y / 1.3)), 0.5, smoothstep(0.35, 0.7, px));
    surface = mix(surface, PAINT, fine * max(dash * middle * 0.7, zebra * 0.55));
    float slot = floor(s.x / 5.8);
    float slotAt = (slot + 0.5) * 5.8;
    float r = hash21(vec2(slot, line * 0.11));
    float parks = step(0.34, r) * step(abs(slotAt - (alongP ? mid.x : mid.y)), (alongP ? extent.x : extent.y) - 8.5);
    vec4 c = car(vec2(s.x - slotAt, width - s.y - 1.3), fract(r * 17.0), px);
    if (width < 8.0 || width > 10.0) surface = mix(surface, c.rgb, c.a * parks * fine);
  }
  if (width > 10.0) {
    float green = (1.0 - smoothstep(${MEDIAN.toFixed(1)} - px, ${MEDIAN.toFixed(1)} + px, s.y)) * smoothstep(4.5, 5.5, inside);
    surface = mix(surface, GRASS, green);
  }`;

const PARK_BLOCK = /* glsl */ `
  float shortest = min(extent.x, extent.y);
  float round0 = ${(PARK.round * 2).toFixed(3)} * shortest;
  float slope = extent.y / extent.x;
  float r = length(v);
  float across = abs(abs(v.y) - abs(v.x) * slope) / sqrt(1.0 + slope * slope);
  float path = max(band(across, ${PARK.path.toFixed(1)}, px), band(r - round0, ${PARK.path.toFixed(1)}, px));
  surface = GRASS * (0.75 + 0.5 * noise2(vCity * 0.16));
  // Half of the parks have a pond around the pavilion.
  if (vKind.y > 0.45) {
    float shore = r - round0 + 3.4;
    surface = mix(surface, vec3(0.05, 0.13, 0.28), 1.0 - smoothstep(-px, px, shore));
    surface += WALK * 0.7 * band(shore, 0.35, px);
    path *= smoothstep(-0.4, 0.4, shore);
  }
  surface = mix(surface, WALK * 1.1, path);
  // Lamps on the round path and along the diagonals.
  float turn = atan(v.y, v.x) / 6.28318 * 8.0;
  float around = (fract(turn) - 0.5) * 6.28318 / 8.0 * r;
  float outer = (fract((r - round0) / 13.0 + 0.5) - 0.5) * 13.0;
  float r1 = length(vec2(around, r - round0));
  float r2 = r > round0 + 6.0 ? length(vec2(across, outer)) : 99.0;
  float near = min(r1, r2);
  light = 0.75 * exp(-near * near / 26.0) + 0.05;
  dot0 = bulb(near, px) * 0.8;`;

const PARKING_BLOCK = /* glsl */ `
  bool turned = extent.y > extent.x;
  vec2 g = turned ? v.yx : v;
  // Two rows of cars nose to nose, an aisle, and so on, as many as fit.
  float room0 = (turned ? extent.x : extent.y) - 3.6;
  float shift = floor(room0 / 8.2) * 8.2;
  float row = floor((g.y + shift) / 8.2);
  float side = mod(row, 2.0) * 2.0 - 1.0;
  float inRow = g.y + shift - row * 8.2;
  float fromBack = side > 0.0 ? inRow : 8.2 - inRow;
  float slot = floor(g.x / 2.7);
  vec2 center = vec2((slot + 0.5) * 2.7, (row + 0.5) * 8.2 - side * 1.5 - shift);
  vec2 there = turned ? center.yx : center;
  float room = max(curb(there, extent), RING_ROAD - (bowlOffset(toWorld(there + mid)) - SQUARE));
  float fits = step(room, -SIDEWALK - 2.8);
  surface = mix(GRASS, ASPHALT * 1.25, 1.0 - smoothstep(shift, shift + px, abs(g.y)));
  surface = mix(surface, PAINT, 0.5 * fits * band(abs(g.x - center.x) - 1.35, 0.06, px) * step(fromBack, 5.0));
  float r = hash21(vec2(slot, row) + vKind.y * 91.0);
  vec4 c = car(vec2(fromBack - 2.6, g.x - center.x), fract(r * 13.0), px);
  surface = mix(surface, c.rgb, c.a * fits * step(0.12, r));
  // Masts over the aisles.
  vec2 mast = vec2(fract(g.x / 24.0) - 0.5, fract((g.y + shift) / 16.4 + 0.5) - 0.5) * vec2(24.0, 16.4);
  float away = length(mast);
  light = 0.55 * exp(-away * away / 80.0) + 0.08;
  dot0 = bulb(away, px) * step(d, -6.0);
  tint = vec3(0.72, 0.86, 1.0);
  light *= abs(g.y) > shift ? 0.45 : 1.0;`;

/** Three small floodlit courts side by side. */
const COURTS_BLOCK = /* glsl */ `
  bool turned = extent.y > extent.x;
  vec2 g = turned ? v.yx : v;
  vec2 h = (turned ? extent.yx : extent) - 5.5;
  float module = 2.0 * h.x / 3.0;
  float n = clamp(floor((g.x + h.x) / module), 0.0, 2.0);
  vec2 c = vec2(g.x + h.x - (n + 0.5) * module, g.y);
  vec2 size = vec2(module * 0.5 - 1.6, h.y - 1.5);
  float play = box(c, size, px);
  vec3 field = n == 1.0 ? vec3(0.52, 0.15, 0.10) : vec3(0.09, 0.34, 0.16);
  field *= n == 1.0 ? 1.0 : mix(0.86, 1.08, step(0.5, fract(c.y / 5.0)));
  vec2 inner = size - 1.0;
  float lines = max(band(abs(c.x) - inner.x, 0.12, px) * step(abs(c.y), inner.y),
                    band(abs(c.y) - inner.y, 0.12, px) * step(abs(c.x), inner.x));
  lines = max(lines, band(c.y, 0.12, px) * step(abs(c.x), inner.x));
  lines = max(lines, band(length(c) - 2.6, 0.12, px));
  vec2 goal = vec2(abs(c.x), inner.y - abs(c.y));
  lines = max(lines, max(band(goal.x - 3.2, 0.12, px) * step(0.0, goal.y) * step(goal.y, 4.0),
                         band(goal.y - 4.0, 0.12, px) * step(goal.x, 3.2)));
  surface = mix(WALK * 0.55, field, play);
  surface = mix(surface, vec3(0.85), lines * play * 0.8);
  light = (0.46 + 0.26 * exp(-dot(c, c) / 90.0)) * smoothstep(0.0, -4.0, d + SIDEWALK);
  tint = vec3(0.86, 0.95, 1.0);`;

const SQUARE_BLOCK = /* glsl */ `
  float r = length(v / vec2(1.0, extent.y / extent.x));
  float course = fract(r / 5.0);
  surface = WALK * mix(0.95, 1.35, smoothstep(0.45, 0.5, course) * (1.0 - smoothstep(0.95, 1.0, course)));
  // Strings of small lights over the tables around the church.
  float turn = atan(v.y, v.x) / 6.28318 * 34.0;
  float away = length(vec2((fract(turn) - 0.5) * 6.28318 / 34.0 * r, r - extent.x * 0.72));
  light = 0.42 + 0.5 * exp(-pow(r - extent.x * 0.72, 2.0) / 30.0);
  dot0 = 0.7 * bulb(away, px);`;

/** Stacks of containers between the sheds. */
const WORKS_BLOCK = /* glsl */ `
  vec2 g = vec2(vCity.x / 7.0, vCity.y / 3.1);
  vec2 cell = floor(g);
  float r = hash21(cell + 5.0);
  float body = box((fract(g) - 0.5) * vec2(7.0, 3.1), vec2(3.1, 1.25), px) * step(0.4, hash21(floor(g / vec2(1.0, 4.0))));
  vec3 paint = r < 0.35 ? vec3(0.45, 0.14, 0.10) : r < 0.7 ? vec3(0.12, 0.26, 0.36) : vec3(0.42, 0.36, 0.26);
  surface = mix(ASPHALT, paint, body * smoothstep(-SIDEWALK, -SIDEWALK - 1.0, d));
  light = 0.3;
  tint = vec3(0.9, 0.92, 1.0);`;

/** Pale slabs along the water, under the lamps that the water mirrors. */
const QUAY_BLOCK = /* glsl */ `
  float far = step(0.0, vCity.y - FAR_BANK);
  float shore = far > 0.5 ? vCity.y - FAR_BANK : FAR_BANK - HARBOR_WIDTH - vCity.y;
  float slab = fract(shore / 4.0);
  surface = WALK * (0.9 + 0.35 * smoothstep(0.46, 0.5, slab) * (1.0 - smoothstep(0.96, 1.0, slab)));
  float place = vCity.x / ${BANK_LAMPS.spacing.toFixed(1)};
  light = 0.10;
  for (int i = -1; i <= 1; i++) {
    float at = floor(place) + float(i);
    float id = at + far * ${BANK_LAMPS.phase.toFixed(1)};
    float along = (place - at - 0.5 - 0.26 * sin(id * 2.4)) * ${BANK_LAMPS.spacing.toFixed(1)};
    vec2 to = vec2(along, shore - ${BANK_LAMPS.setback.toFixed(1)});
    light += 0.9 * (0.55 + 0.4 * sin(id * 4.1 + 1.0)) * exp(-dot(to, to) / 60.0);
  }
  tint = mix(LAMP, vec3(0.8, 0.9, 1.0), 0.45);
  // The stone edge.
  surface = mix(surface, vec3(0.62, 0.68, 0.8), band(shore - 0.7, 0.6, px));`;

/** The streets and what lies between the houses: one quad per cell of the plan. */
export function createGround(
  part: Part,
  city: City,
  shape: BowlShape,
  shared: SharedUniforms,
): void {
  const chunk = cityGlsl(city.frame, shape.parapet.outer);
  const { cells, harbor } = city;
  const material = new ShaderMaterial({
    uniforms: { ...shared },
    vertexShader: /* glsl */ `
${COMMON_VERTEX}
${chunk}
attribute vec4 aRect;
attribute vec4 aStreets;
attribute vec2 aKind;
varying vec3 vWorld;
varying vec2 vCity;
flat varying vec4 vRect;
flat varying vec4 vStreets;
flat varying vec2 vKind;
void main() {
  vRect = aRect;
  vStreets = aStreets;
  vKind = aKind;
  vCity = mix(aRect.xz, aRect.yw, position.xy);
  vec2 w = toWorld(vCity);
  vWorld = vec3(w.x, ${GROUND_Y.toFixed(2)}, w.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`,
    fragmentShader: /* glsl */ `
${COMMON}
${chunk}
const float SQUARE = ${(shape.parapet.outer + PLAZA_WIDTH).toFixed(3)};
const float RING_ROAD = ${RING.road.toFixed(1)};
const float SIDEWALK = ${SIDEWALK.toFixed(1)};
const float FAR_BANK = ${(harbor?.far ?? 1e5).toFixed(3)};
const float HARBOR_WIDTH = ${HARBOR.width.toFixed(1)};
varying vec3 vWorld;
varying vec2 vCity;
flat varying vec4 vRect;
flat varying vec4 vStreets;
flat varying vec2 vKind;
${HEADER}
void main() {
  vec2 foot = fwidth(vCity);
  float px = max(foot.x, foot.y);
  vec2 lo = vRect.xz + vStreets.xz;
  vec2 hi = vRect.yw - vStreets.yw;
  vec2 mid = 0.5 * (lo + hi);
  // Without a cross street the block goes on: the promenade has no corners.
  vec2 extent = 0.5 * (hi - lo) + (vStreets.x + vStreets.y > 0.0 ? vec2(0.0) : vec2(1000.0, 0.0));
  vec2 v = vCity - mid;
  vec2 e = abs(v) - extent;
  // The nearest street in both directions: its middle line and half width.
  float lineP = v.x > 0.0 ? vRect.y : vRect.x;
  float lineQ = v.y > 0.0 ? vRect.w : vRect.z;
  float streetP = v.x > 0.0 ? vStreets.y : vStreets.x;
  float streetQ = v.y > 0.0 ? vStreets.w : vStreets.z;
  float toP = vCity.x - lineP;
  float toQ = vCity.y - lineQ;
  float line = e.y > e.x ? lineQ + sign(v.y) : lineP + sign(v.x);

  // Street light. Both neighbors of a street compute the same, so no seam shows.
  vec2 alongP0 = streetQ > 0.0 ? lampRow(vec2(vCity.x, toQ), lineQ, streetQ * 7.5) : vec2(0.0, 99.0);
  vec2 alongQ0 = streetP > 0.0 ? lampRow(vec2(vCity.y, toP), lineP, streetP * 7.5) : vec2(0.0, 99.0);
  float glow = max(alongP0.x, alongQ0.x);

  float o = bowlOffset(vWorld.xz) - SQUARE;
  float ringGlow = 0.55 * exp(-pow((o - ${(RING.road + 1.5).toFixed(1)}) / 7.0, 2.0));
  glow = max(glow, ringGlow);
  // The ring road joins the streets, corners included.
  float d = max(curb(v, extent), RING_ROAD - o);

  vec3 surface = WALK;
  vec3 tint = LAMP;
  float light = 0.0;
  float dot0 = 0.0;
  if (d > 0.0) {
    ${STREET}
    dot0 = bulb(min(alongP0.y, alongQ0.y), px);
    surface = mix(surface, WALK * 1.5, 1.0 - smoothstep(0.0, 0.3 + px, d));
  } else if (d > -SIDEWALK) {
    surface = WALK * (0.85 + 0.3 * noise2(vCity * 0.9));
    // Shops and doors spill their light over the sidewalk.
    if (vKind.x < 2.5) light = 0.35 * smoothstep(0.35, 0.8, noise2(vCity * 0.13 + vKind.y * 40.0)) * smoothstep(0.0, -SIDEWALK, d);
  } else if (${is("park")}) {
    ${PARK_BLOCK}
  } else if (${is("parking")}) {
    ${PARKING_BLOCK}
  } else if (${is("courts")}) {
    ${COURTS_BLOCK}
  } else if (${is("square")}) {
    ${SQUARE_BLOCK}
  } else if (${is("works")}) {
    ${WORKS_BLOCK}
  } else if (${is("quay")}) {
    ${QUAY_BLOCK}
  } else {
    // A garden behind the houses: lawn, two paths and a lamp where they cross.
    vec2 g = v + (vKind.y - 0.5) * vec2(9.0, 5.0);
    surface = GRASS * (0.8 + 0.4 * noise2(vCity * 0.35));
    float path = max(band(g.x, 0.9, px), band(g.y, 0.9, px));
    surface = mix(surface, WALK * 0.9, path);
    float r = length(g);
    light = 0.06 + 0.6 * exp(-r * r / 45.0);
    dot0 = 0.7 * bulb(r, px);
  }
  vec3 color = surface * (SKYLIGHT + LAMP * glow * 0.85 + tint * light + facadeGlow(vWorld, vec3(0.0, 1.0, 0.0)));
  color += mix(tint, vec3(1.0), 0.35) * dot0 * 1.1;
  color = dither(intoNight(color, vWorld.xz));
  gl_FragColor = vec4(color, 1.0);
  ${OUTPUT}
}
`,
  });
  instances(
    part,
    {
      index: [0, 1, 2, 0, 2, 3],
      attributes: { position: [3, [1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 0]] },
    },
    {
      count: cells.length,
      attributes: {
        aRect: [4, cells.flatMap((c) => [c.p0, c.p1, c.q0, c.q1])],
        aStreets: [4, cells.flatMap((c) => [...c.streets])],
        aKind: [2, cells.flatMap((c) => [CELL_KINDS.indexOf(c.kind), c.seed])],
      },
    },
    material,
    1,
  );
}
