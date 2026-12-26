import { ShaderMaterial } from "three";
import { FLAG_ASIDE, planBuilding } from "../building/plan";
import { COMMON_VERTEX, glslColor, OUTPUT, type SharedUniforms } from "../glsl";
import type { Part } from "../part";
import type { BowlShape } from "../shape";
import { cityGlsl, GROUND_Y } from "./glsl";
import { instances } from "./instances";
import { BRIDGE, CITY_RADIUS, HARBOR, PLAZA_WIDTH, random, worldPoint, type City } from "./plan";
import { crossings, STALL_ASIDE, stalls } from "./ring";
import { ACCELERATION, CYCLE, PLACES, type Slot } from "./signals";

/** What moves outside. The numbers are the `aKind` of the shader. */
export const CAR = 0;
export const FAN = 1;
export const BOAT = 2;
const STALL = 3;
export const LIGHT = 4;

/** People on the square: on their way from the crossings, and on their own. */
const FANS = { streams: 420, scattered: 200, pace: 1.3 };

/**
 * Something on a straight way: it starts at `x`, `z`, heads for `dx`, `dz` and begins again at
 * the end. On the ring road `x` is the offset of the lane, `z` the direction, and `dx` and `dz`
 * are 0.
 */
export type Mover = {
  kind: number;
  x: number;
  z: number;
  dx: number;
  dz: number;
  /** Where it is when the clock starts, meters from the start of its way. */
  from: number;
  speed: number;
  length: number;
  seed: number;
  /** A car between two traffic lights: `from` is when it starts, `seed` the number of its lane. */
  slot?: Slot;
};

/** Fans walk from the ring road to the gates, most of them from the zebra crossings. */
export function fans(shape: BowlShape): Mover[] {
  const rnd = random(1903);
  const { outline } = shape;
  const start = shape.parapet.outer + PLAZA_WIDTH - 0.5;
  const length = PLAZA_WIDTH - 3;
  const perimeter = outline.perimeter(start);
  const out: Mover[] = [];
  const ways = crossings(shape).map((u) => outline.arcLength(0, u, start));
  const { main, tower, towers } = planBuilding(shape);
  const axis = main && { n: outline.normal(main.u), at: outline.point(main.u, 0) };
  /** Nobody walks into a stair tower or a flag pole. */
  const inTheWay = (u: number) => {
    const end = outline.point(u, start - length);
    const hits = towers.some((t) => {
      const c = outline.point(t.u, tower.offset);
      return Math.hypot(end.x - c.x, end.z - c.z) < tower.radius + 1;
    });
    if (hits || !axis) return hits;
    const right = (end.x - axis.at.x) * axis.n.z - (end.z - axis.at.z) * axis.n.x;
    return end.x * axis.n.x + end.z * axis.n.z > 0 && Math.abs(Math.abs(right) - FLAG_ASIDE) < 0.8;
  };
  const add = (i: number, aside: number) => {
    // Around the stalls, not through them.
    const clear = Math.abs(Math.abs(aside) - STALL_ASIDE) < 3.2 ? aside / 2 : aside;
    const arc = ways[i % ways.length]! + clear;
    const u = outline.paramAtArc((arc + perimeter) % perimeter, start);
    if (inTheWay(u)) return;
    const { x, z } = outline.point(u, start);
    const n = outline.normal(u);
    const speed = FANS.pace * (0.8 + 0.4 * rnd());
    const from = rnd() * length;
    out.push({ kind: FAN, x, z, dx: -n.x, dz: -n.z, from, speed, length, seed: rnd() });
  };
  // Close to the middle of the stream, with a few strays.
  for (let i = 0; i < FANS.streams; i++) add(i, (rnd() + rnd() + rnd() - 1.5) * 10);
  for (let i = 0; i < FANS.scattered; i++) add(i, (rnd() - 0.5) * (perimeter / ways.length));
  return out;
}

export function movers(city: City, shape: BowlShape): Mover[] {
  const rnd = random(4711);
  const out: Mover[] = [];
  for (const lane of city.lanes) {
    const { x, z } = worldPoint(city.frame, lane.p, lane.q);
    const d = worldPoint(city.frame, lane.dp, lane.dq);
    const way = { x, z, dx: d.x, dz: d.z, speed: lane.speed, length: lane.length };
    for (const from of lane.cars) out.push({ kind: CAR, ...way, from, seed: rnd() });
  }
  for (const slot of city.slots) {
    const d = worldPoint(city.frame, slot.dp, slot.dq);
    const at = (s: number) => worldPoint(city.frame, slot.p + slot.dp * s, slot.q + slot.dq * s);
    const way = { ...at(0), dx: d.x, dz: d.z, length: slot.length, speed: slot.speed };
    out.push({ kind: CAR, ...way, from: slot.go, seed: slot.lane, slot });
    // Every lane has its own light, right in front of the first car.
    if (slot.toRest && slot.place === 0 && slot.turn === 0) {
      const from = slot.go + slot.stay;
      out.push({ kind: LIGHT, ...way, ...at(slot.length + 3.6), from, seed: 0 });
    }
  }
  for (const lane of city.ringLanes) {
    const way = { x: lane.offset, z: lane.way, dx: 0, dz: 0, speed: lane.speed };
    for (const from of lane.cars) {
      out.push({ kind: CAR, ...way, from, length: lane.length, seed: rnd() });
    }
  }
  // The light of a stall is a picture on the ground, too.
  const lit = stalls(shape).map(({ x, z, n }): Mover => {
    const start = { x: x - n.x * 20, z: z - n.z * 20, dx: n.x, dz: n.z, from: 20 };
    return { kind: STALL, ...start, speed: 0, length: 40, seed: rnd() };
  });
  return out.concat(fans(shape), lit);
}

const VERTEX = /* glsl */ `
attribute vec4 aWay;
attribute vec4 aRun;
/** Seconds between two lights, platoons on the way, which one of them, place in it. */
attribute vec4 aStop;
/** What it is, and whether it starts and ends standing. */
attribute vec3 aKind;
varying vec2 vAt;
/** What it is, its number, and how hard it brakes or which color it shows. */
flat varying vec3 vWho;
varying float vShow;
varying vec2 vPlace;

/** Point and direction on the ring road, s meters clockwise from the end of the long axis. */
vec4 onRing(float s, float offset) {
  vec2 b = uBowl.xy - uBowl.z;
  float r = uBowl.z + offset;
  float arc = r * 1.5707963;
  float quarter = b.y + arc + b.x;
  float k = floor(s / quarter);
  float t = s - k * quarter;
  bool back = mod(k, 2.0) > 0.5;
  if (back) t = quarter - t;
  vec4 at;
  if (t < b.y) at = vec4(b.x + r, t, 0.0, 1.0);
  else if (t < b.y + arc) {
    float a = (t - b.y) / r;
    at = vec4(b.x + r * cos(a), b.y + r * sin(a), -sin(a), cos(a));
  } else at = vec4(b.x - (t - b.y - arc), b.y + r, -1.0, 0.0);
  // Every other quarter mirrors the one before and runs the other way.
  if (k == 1.0) return vec4(-at.x, at.y, at.z, -at.w);
  if (k == 2.0) return -at;
  if (k == 3.0) return vec4(at.x, -at.y, -at.z, at.w);
  return at;
}

void main() {
  float kind = aKind.x;
  float s = kind == ${LIGHT.toFixed(1)} ? 0.0 : mod(aRun.x + aRun.y * uTraffic, aRun.z);
  vWho = vec3(kind, aRun.w, 0.0);
  vec2 rest = aKind.yz;
  if (aStop.x > 0.0) {
    // Every cycle sends a new platoon of two to five cars; slotAt in signals.ts does the same.
    float period = aStop.y * CYCLE;
    float since = uTraffic - aRun.x;
    float turn = floor(since / period);
    float t = since - turn * period;
    // A car keeps its number, and so its color, on its way through the city.
    float platoon = turn * aStop.y + aStop.z;
    if (t >= aStop.x || aStop.w >= 2.0 + floor(PLACES * hash21(vec2(platoon, aRun.w)))) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    float ramp = aRun.y / ACCELERATION;
    float end = aRun.z / aRun.y + 0.5 * ramp * (rest.x + rest.y);
    float left = max(end - t, 0.0);
    bool slows = rest.y > 0.5 && left < ramp;
    s = rest.x > 0.5 && t < ramp ? 0.5 * ACCELERATION * t * t
      : slows ? aRun.z - 0.5 * ACCELERATION * left * left
      : aRun.y * (t - 0.5 * ramp * rest.x);
    vWho.yz = vec2(hash21(vec2(platoon + 0.37, aRun.w * 7.0 + aStop.w)), slows ? 1.0 : 0.0);
  }
  if (kind == ${LIGHT.toFixed(1)}) vWho.z = mod(uTraffic - aRun.x, CYCLE);
  bool ring = aWay.z == 0.0 && aWay.w == 0.0;
  vec4 at;
  if (ring) {
    at = onRing(aWay.y > 0.0 ? s : aRun.z - s, aWay.x);
    at.zw *= aWay.y;
  } else at = vec4(aWay.xy + aWay.zw * s, aWay.zw);
  // Nobody pops up or vanishes at the ends of a way.
  float ease = kind == ${FAN.toFixed(1)} ? 3.0 : 9.0;
  vec2 ends = max(smoothstep(0.0, ease, vec2(s, aRun.z - s)), rest);
  vShow = ring || kind == ${LIGHT.toFixed(1)} ? 1.0 : ends.x * ends.y;
  // Length ahead and behind, half width: room for the lights of a car, the shadow of a fan.
  vec3 size = kind == ${CAR.toFixed(1)} ? vec3(9.5, 3.9, 1.7) : kind == ${FAN.toFixed(1)} ? vec3(0.45, 2.6, 0.45)
    : kind == ${BOAT.toFixed(1)} ? vec3(6.5, 6.5, 2.3) : kind == ${LIGHT.toFixed(1)} ? vec3(1.8) : vec3(7.0);
  // Far away everything keeps a little of its size.
  float grow = clamp(distance(uEye, vec3(at.x, 0.0, at.y)) / 520.0, 1.0, 1.6);
  size *= grow;
  vAt = vec2(mix(-size.y, size.x, position.x), position.y * size.z) / grow;
  vec2 side = vec2(-at.w, at.z);
  vec2 w = at.xy + at.zw * vAt.x * grow + side * vAt.y * grow;
  vPlace = w;
  float y = ${(GROUND_Y + 0.3).toFixed(2)};
  if (kind == ${FAN.toFixed(1)}) y = 0.14;
  if (kind == ${STALL.toFixed(1)}) y = 0.10;
  // Up and down over the bridge.
  vec2 c = toCity(w);
  float t = (c.y - NEAR_BANK) / ${HARBOR.width.toFixed(1)};
  if (abs(c.x - ${BRIDGE.p.toFixed(1)}) < ${(BRIDGE.half + 3).toFixed(1)} && t > 0.0 && t < 1.0 && kind == ${CAR.toFixed(1)}) {
    y += ${BRIDGE.rise.toFixed(1)} * 4.0 * t * (1.0 - t) + 0.35;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(w.x, y, w.y, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vAt;
flat varying vec3 vWho;
varying float vShow;
varying vec2 vPlace;
void main() {
  vec2 foot = fwidth(vAt);
  float px = max(foot.x, foot.y);
  float seed = vWho.y;
  vec3 color = vec3(0.0);
  float alpha = 0.0;
  if (vWho.x == ${CAR.toFixed(1)}) {
    float x = vAt.x;
    float y = abs(vAt.y);
    alpha = box(vAt, vec2(2.15, 0.88), px);
    vec3 paint = seed < 0.4 ? vec3(0.30, 0.32, 0.38) : seed < 0.78 ? vec3(0.05, 0.06, 0.10) : seed < 0.9 ? vec3(0.34, 0.09, 0.07) : vec3(0.09, 0.19, 0.28);
    float glass = band(abs(x + 0.15) - 1.05, 0.30, px) * band(y, 0.7, px);
    color = mix(paint, vec3(0.02, 0.03, 0.05), glass) * (SKYLIGHT + LAMP * 0.35) * alpha;
    // Headlights reach ahead, tail lights glow behind.
    float ahead = max(x - 2.1, 0.0);
    float spread = 0.55 + 0.10 * ahead;
    float beam = exp(-ahead / 3.0) * exp(-pow((y - 0.55) / spread, 2.0)) * step(2.1, x) * smoothstep(9.5, 6.0, x);
    float behind = max(-2.1 - x, 0.0);
    float trail = exp(-behind / 0.9) * exp(-pow((y - 0.5) / 0.55, 2.0)) * step(x, -2.1) * smoothstep(3.9, 3.0, -x);
    float front = band(x - 2.0, 0.22, px) * band(y - 0.58, 0.24, px);
    float rear = band(x + 2.05, 0.18, px) * band(y - 0.58, 0.28, px);
    color += vec3(1.0, 0.86, 0.66) * (0.24 * beam * uGlow + 1.4 * front);
    color += vec3(1.0, 0.10, 0.06) * (0.4 * trail * uGlow + 1.3 * rear) * (1.0 + 0.8 * vWho.z);
  } else if (vWho.x == ${FAN.toFixed(1)}) {
    // A head and shoulders, and a long shadow away from the bright wall.
    float r = length(vAt);
    float body = 1.0 - smoothstep(0.30 - 0.5 * px, 0.34 + 0.5 * px, r);
    float shade = band(vAt.y, 0.2, px) * smoothstep(0.1, -0.2, vAt.x) * smoothstep(-2.6, -0.4, vAt.x);
    vec3 shirt = seed < 0.36 ? ${glslColor("#ff5d45")} : seed < 0.55 ? ${glslColor("#ffc68c")} : seed < 0.8 ? ${glslColor("#d9f1f5")} : ${glslColor("#8fb0ea")};
    color = shirt * 0.75 * body;
    alpha = max(body, 0.55 * shade);
  } else if (vWho.x == ${STALL.toFixed(1)}) {
    color = LAMP * 0.62 * exp(-dot(vAt, vAt) / 11.0) * mix(0.7, 1.0, uGlow);
  } else if (vWho.x == ${LIGHT.toFixed(1)}) {
    vec3 signal = vWho.z < 9.0 ? vec3(0.10, 1.0, 0.45) : vWho.z < 11.0 ? vec3(1.0, 0.62, 0.12) : vec3(1.0, 0.10, 0.07);
    float r = length(vAt);
    color = signal * (0.9 * band(r, 0.42, px) + 0.35 * exp(-r * r / 0.7));
  } else {
    // A boat seen from above: pointed hull, deck and a lit cabin.
    float x = vAt.x / 6.0;
    float hull = 1.55 * (1.0 - smoothstep(0.1, 1.0, x) * smoothstep(0.1, 1.0, x)) * step(-0.95, x);
    float y = abs(vAt.y);
    alpha = (1.0 - smoothstep(hull - 0.5 * px, hull + 0.5 * px, y)) * step(x, 0.98);
    vec3 deck = seed < 0.6 ? vec3(0.50, 0.54, 0.62) : seed < 0.8 ? vec3(0.34, 0.22, 0.15) : vec3(0.12, 0.17, 0.32);
    color = mix(vec3(0.75, 0.78, 0.85), deck, 1.0 - smoothstep(hull - 0.55, hull - 0.35, y));
    float cabin = box(vAt - vec2(-0.6, 0.0), vec2(1.9, 0.85), px);
    color = mix(color, vec3(0.10, 0.12, 0.20), cabin);
    color *= SKYLIGHT * 1.6 + LAMP * 0.10;
    color += LAMP * 0.8 * cabin * step(0.55, fract(seed * 13.0)) * band(abs(vAt.x + 0.6) - 0.9, 0.55, px);
    color *= alpha;
  }
  float far = smoothstep(${(CITY_RADIUS * 0.4).toFixed(1)}, ${(CITY_RADIUS * 0.96).toFixed(1)}, length(vPlace));
  float show = vShow * (1.0 - far) * outside();
  gl_FragColor = vec4(color * show, alpha * show);
  ${OUTPUT}
}
`;

/** Cars, fans and boats: flat drawings on the ground in one draw call. The clock is `uTraffic`. */
export function createTraffic(
  part: Part,
  city: City,
  shape: BowlShape,
  shared: SharedUniforms,
  boats: readonly Mover[] = [],
): void {
  const all = [...movers(city, shape), ...boats];
  const chunk = cityGlsl(city.frame, shape.parapet.outer);
  const material = new ShaderMaterial({
    uniforms: { ...shared },
    transparent: true,
    depthWrite: false,
    // Solid bodies and added light in one: the color comes already multiplied by its coverage.
    premultipliedAlpha: true,
    vertexShader: `${COMMON_VERTEX}${chunk}
const float NEAR_BANK = ${(city.harbor?.near ?? 1e6).toFixed(3)};
const float CYCLE = ${CYCLE.toFixed(1)};
const float ACCELERATION = ${ACCELERATION.toFixed(1)};
const float PLACES = ${(PLACES - 1).toFixed(1)};
${VERTEX}`,
    fragmentShader: `${COMMON_VERTEX}${chunk}${FRAGMENT}`,
  });
  instances(
    part,
    {
      index: [0, 1, 2, 0, 2, 3],
      attributes: { position: [3, [0, 1, 0, 1, 1, 0, 1, -1, 0, 0, -1, 0]] },
    },
    {
      count: all.length,
      attributes: {
        aWay: [4, all.flatMap((m) => [m.x, m.z, m.dx, m.dz])],
        aRun: [4, all.flatMap((m) => [m.from, m.speed, m.length, m.seed])],
        aStop: [
          4,
          all.flatMap(({ slot: s }) => (s ? [s.stay, s.turns, s.turn, s.place] : [0, 1, 0, 0])),
        ],
        aKind: [
          3,
          all.flatMap(({ kind, slot }) => [
            kind,
            Number(slot?.fromRest ?? false),
            Number(slot?.toRest ?? false),
          ]),
        ],
      },
    },
    material,
    4,
  );
}
