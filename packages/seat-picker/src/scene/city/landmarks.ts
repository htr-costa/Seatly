import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Matrix4,
  Mesh,
  ShaderMaterial,
  type Object3D,
} from "three";
import { COMMON, COMMON_VERTEX, glslColor, OUTPUT, type SharedUniforms } from "../glsl";
import type { Part } from "../part";
import type { BowlShape } from "../shape";
import type { Lamp } from "../sparks";
import { MeshBuilder } from "../sweep";
import { cityGlsl, GROUND_Y, LAMP_SPACING } from "./glsl";
import { BRIDGE, HARBOR, PROMENADE, worldPoint, type City, type Frame } from "./plan";
import { BOAT, type Mover } from "./traffic";

type Harbor = NonNullable<City["harbor"]>;

/** The wheel stands on its own pier; it repeats the sun of the stands in lights. */
export const WHEEL = { p: 150, out: 17, radius: 21, hub: 25.5, cabins: 12 } as const;
/** Cables of the bridge on either side of the pylon, and the distance between their feet. */
const CABLES = { count: 8, step: 13, top: 58, spread: 2.2 } as const;
/** Piers of the marinas and the boats on each side of one. */
const PIERS = { at: [-112, -78, 66, 100], length: 46, boats: 7, step: 5.4 } as const;
export const FERRY = { p: -165, berth: 16, period: 96, phase: 24 } as const;

/** Colors of the landmarks; the numbers are the `aPaint` of the shader. */
const PAINT = { deck: 0, stone: 1, wood: 2, steel: 3, hull: 4, cabin: 5 } as const;

/** Position of the ferry, 0 at the near and 1 at the far berth, and its speed; it rests at both. */
export const FERRY_GLSL = /* glsl */ `
vec2 ferry() {
  float u = fract((uTraffic + ${FERRY.phase.toFixed(1)}) / ${FERRY.period.toFixed(1)}) * 2.0;
  bool back = u > 1.0;
  float t = clamp((fract(u) - 0.1) / 0.8, 0.0, 1.0);
  float at = t * t * (3.0 - 2.0 * t);
  float speed = 4.0 * t * (1.0 - t);
  return back ? vec2(1.0 - at, -speed) : vec2(at, speed);
}
`;

/** Height of the bridge over the ground, as a share `t` of the way across. */
const arch = (t: number) => (t > 0 && t < 1 ? BRIDGE.rise * 4 * t * (1 - t) : 0);

/** The landmarks are built with x along p and z against q, which keeps the frame right-handed. */
function stand(object: Object3D, frame: Frame): void {
  object.matrixAutoUpdate = false;
  object.matrix = new Matrix4().makeRotationY(Math.atan2(-frame.dx, -frame.dz));
}

function structures(harbor: Harbor): BufferGeometry {
  const b = new MeshBuilder();
  const paints: number[] = [];
  const paint = (id: number, build: () => void) => {
    build();
    while (paints.length < b.vertexCount) paints.push(id);
  };
  const { near, far } = harbor;

  // The deck: a strip that rises over the water, with sides.
  const half = BRIDGE.half + 1.5;
  const steps = 18;
  const deck = Array.from({ length: steps + 1 }, (_, i) => {
    const q = near - PROMENADE + ((HARBOR.width + 2 * PROMENADE) * i) / steps;
    return { q, y: GROUND_Y + 0.35 + arch((q - near) / HARBOR.width) };
  });
  paint(PAINT.deck, () => {
    for (let i = 0; i < steps; i++) {
      const [a, c] = [deck[i]!, deck[i + 1]!];
      const at = (x: number, y: number, q: number, nx: number, ny: number) =>
        b.vertex(BRIDGE.p + x, y, -q, nx, ny, 0, x, q - near);
      const top = [
        at(-half, a.y, a.q, 0, 1),
        at(half, a.y, a.q, 0, 1),
        at(half, c.y, c.q, 0, 1),
        at(-half, c.y, c.q, 0, 1),
      ] as const;
      b.triangle(top[0], top[1], top[2]);
      b.triangle(top[0], top[2], top[3]);
      for (const side of [-1, 1] as const) {
        const x = side * half;
        const v = [
          at(x, a.y - 1.5, a.q, side, 0),
          at(x, c.y - 1.5, c.q, side, 0),
          at(x, c.y, c.q, side, 0),
          at(x, a.y, a.q, side, 0),
        ] as const;
        const [i0, i1, i2, i3] = side > 0 ? v : [v[1], v[0], v[3], v[2]];
        b.triangle(i0, i1, i2);
        b.triangle(i0, i2, i3);
      }
    }
  });
  const middle = (near + far) / 2;
  paint(PAINT.stone, () => {
    // The pylon in the median: a slender blade. And the pillars under the deck.
    const foot = arch(0.5);
    b.box([BRIDGE.p, 0, -middle], [2.6, foot + 24, 6.5]);
    b.box([BRIDGE.p, foot + 24, -middle], [1.9, CABLES.top - 22, 4.2]);
    for (const t of [0.18, 0.5, 0.82]) {
      b.box([BRIDGE.p, -1, -(near + HARBOR.width * t)], [17, arch(t) + 0.2, 4]);
    }
  });
  paint(PAINT.wood, () => {
    for (const p of PIERS.at) {
      b.box([p, -1, -(near + PIERS.length / 2)], [2.6, 1.3, PIERS.length]);
    }
    // The pier of the wheel and the berths of the ferry.
    b.box([WHEEL.p, -1, -(near + WHEEL.out)], [32, 1.4, 20]);
    b.box([WHEEL.p, -1, -(near + 4)], [9, 1.35, 9]);
    b.box([FERRY.p, -1, -(near + 2.5)], [10, 1.4, 5]);
    b.box([FERRY.p, -1, -(far - 2.5)], [10, 1.4, 5]);
  });
  paint(PAINT.steel, () => {
    for (const z of [-3.6, 3.6]) {
      for (const x of [-10, 10]) {
        b.bar(
          [WHEEL.p + x, 0.4, -(near + WHEEL.out) + z],
          [WHEEL.p, WHEEL.hub, -(near + WHEEL.out) + z * 0.3],
          0.7,
        );
      }
    }
  });
  // The ferry lies at the near berth; the shader moves it across. Pointed at both ends.
  const at = -(near + FERRY.berth);
  const outline: Array<[number, number]> = [
    [0, -14],
    [4.2, -8.5],
    [4.2, 8.5],
    [0, 14],
    [-4.2, 8.5],
    [-4.2, -8.5],
  ];
  paint(PAINT.hull, () => {
    outline.forEach(([x0, z0], i) => {
      const [x1, z1] = outline[(i + 1) % outline.length]!;
      const l = Math.hypot(x1 - x0, z1 - z0);
      const [nx, nz] = [(z1 - z0) / l, (x0 - x1) / l];
      const v = [
        b.vertex(FERRY.p + x1, -0.3, at + z1, nx, 0, nz, 0, 0),
        b.vertex(FERRY.p + x0, -0.3, at + z0, nx, 0, nz, l, 0),
        b.vertex(FERRY.p + x0, 2.1, at + z0, nx, 0, nz, l, 1),
        b.vertex(FERRY.p + x1, 2.1, at + z1, nx, 0, nz, 0, 1),
      ] as const;
      b.triangle(v[0], v[1], v[2]);
      b.triangle(v[0], v[2], v[3]);
    });
    const top = outline.map(([x, z]) => b.vertex(FERRY.p + x, 2.1, at + z, 0, 1, 0, x, z));
    for (let i = 1; i < top.length - 1; i++) b.triangle(top[0]!, top[i + 1]!, top[i]!);
  });
  paint(PAINT.cabin, () => {
    b.box([FERRY.p, 2.1, at], [6.6, 3, 15]);
    b.box([FERRY.p, 5.1, at], [4.4, 2.4, 6.5]);
  });

  const g = b.build();
  g.setAttribute("aPaint", new BufferAttribute(new Float32Array(paints), 1));
  return g;
}

const STRUCTURE = /* glsl */ `
  vec3 base = vec3(0.3);
  vec3 lit = vec3(0.0);
  float y = max(vWorld.y, 0.0);
  if (vPaint < 0.5) {
    if (vN.y > 0.5) {
      // Lanes, the median with its lamps, and a line of light along both edges.
      float x = abs(vUv.x);
      base = vec3(0.105, 0.115, 0.155);
      float dash = smoothstep(0.0, 0.3, 0.32 - abs(fract(vUv.y / 8.0) - 0.5));
      base = mix(base, vec3(0.62), 0.7 * dash * band(x - 5.6, 0.09, px));
      base = mix(base, vec3(0.25, 0.26, 0.32), max(1.0 - smoothstep(2.0 - px, 2.0, x), smoothstep(11.5 - px, 11.5, x)));
      float a = (fract(vUv.y / LAMPS + 0.5) - 0.5) * LAMPS;
      lit = LAMP * (0.8 * exp(-(a * a + x * x) / 110.0) + 0.18);
      color = ${glslColor("#ffb066")} * band(x - 12.6, 0.22, px);
    } else {
      base = vec3(0.24, 0.25, 0.32);
      color = ${glslColor("#ff8a5c")} * 0.35;
    }
  } else if (vPaint < 1.5) {
    // Washed with light from its foot, like a monument.
    base = vec3(0.62, 0.62, 0.68);
    lit = mix(${glslColor("#ffb066")}, ${glslColor("#ff5d45")}, smoothstep(8.0, 60.0, y)) * (0.25 + 0.9 * exp(-y / 26.0)) * (0.7 + 0.3 * abs(vN.x));
  } else if (vPaint < 2.5) {
    base = vec3(0.24, 0.18, 0.15) * (0.85 + 0.3 * step(0.5, fract(toCity(vWorld.xz).y / 1.2)));
    lit = LAMP * 0.42 * step(0.5, vN.y);
  } else if (vPaint < 3.5) {
    base = vec3(0.55, 0.60, 0.72);
    lit = ${glslColor("#ffb066")} * 0.35 * exp(-y / 14.0);
  } else if (vPaint < 4.5) {
    base = vN.y > 0.5 ? vec3(0.36, 0.40, 0.50) : mix(vec3(0.05, 0.08, 0.18), vec3(0.62, 0.66, 0.75), step(0.42, vUv.y));
    lit = LAMP * 0.2;
  } else {
    base = vec3(0.60, 0.64, 0.74);
    lit = LAMP * 0.12;
    if (abs(vN.y) < 0.5) {
      float windows = band(fract(vUv.y / 3.0) * 3.0 - 1.7, 0.6, px) * band((fract(vUv.x / 1.6) - 0.5) * 1.6, 0.62, px);
      color = vec3(1.0, 0.74, 0.46) * 0.85 * windows;
    }
  }
  color += base * (SKYLIGHT * (0.7 + 0.7 * vN.y) + lit);`;

/** Lines of light as flat drawings: the cables of the bridge and the wheel. */
const LIGHTS = /* glsl */ `
  float px = max(length(vec2(dFdx(vAt.x), dFdy(vAt.x))), length(vec2(dFdx(vAt.y), dFdy(vAt.y))));
  vec3 sun = ${glslColor("#ffc27a")};
  vec3 coral = ${glslColor("#ff5d45")};
  vec3 color = vec3(0.0);
  float alpha = 0.0;
  if (vKind < 0.5) {
    // The cables open like the rays of the sun behind the pylon.
    vec2 p = vec2(abs(vAt.x), vAt.y);
    for (int i = 1; i <= ${CABLES.count}; i++) {
      float reach = float(i) * ${CABLES.step.toFixed(1)};
      float t = 0.5 + reach / ${HARBOR.width.toFixed(1)};
      vec2 foot = vec2(reach, ${BRIDGE.rise.toFixed(1)} * 4.0 * t * (1.0 - t) + 0.2);
      vec2 head = vec2(0.0, ${(CABLES.top - CABLES.count * CABLES.spread).toFixed(1)} + float(i) * ${CABLES.spread.toFixed(1)});
      vec2 d = head - foot;
      float along = clamp(dot(p - foot, d) / dot(d, d), 0.0, 1.0);
      float line = band(length(p - foot - d * along), 0.13, px);
      color += mix(coral, sun, along) * line * 0.9;
    }
    color = min(color, vec3(1.2));
  } else {
    float turn = uTraffic * 0.045;
    float r = length(vAt);
    float a = atan(vAt.y, vAt.x) - turn;
    float n = ${(2 * WHEEL.cabins).toFixed(1)};
    float spoke = (fract(a / 6.2831853 * n + 0.5) - 0.5) * 6.2831853 / n * r;
    float reach = r / ${WHEEL.radius.toFixed(1)};
    float inside = 1.0 - smoothstep(1.0, 1.0 + px * 0.05, reach);
    float rays = band(spoke, 0.10, px) * inside * step(2.4, r);
    float rims = max(band(r - ${WHEEL.radius.toFixed(1)}, 0.32, px), 0.7 * band(r - ${(WHEEL.radius * 0.84).toFixed(2)}, 0.14, px));
    // Light runs from the hub to the rim, as from a rising sun.
    float pulse = 0.65 + 0.35 * sin(r * 0.55 - uTraffic * 1.6);
    vec3 glow = mix(sun, coral, smoothstep(0.1, 0.95, reach));
    color = glow * (rays * 0.75 * pulse + rims * 1.15) + sun * (1.0 - smoothstep(2.2 - px, 2.2 + px, r));
    color += glow * 0.035 * inside * uGlow;
    // The cabins hang upright from the rim.
    float k = floor(a / 6.2831853 * ${WHEEL.cabins.toFixed(1)} + 0.5) * 6.2831853 / ${WHEEL.cabins.toFixed(1)} + turn;
    vec2 c = vAt - ${(WHEEL.radius + 0.4).toFixed(1)} * vec2(cos(k), sin(k)) + vec2(0.0, 1.1);
    vec2 k2 = max(abs(c) - vec2(0.55, 0.45), 0.0);
    float cabin = 1.0 - smoothstep(0.55 - 0.5 * px, 0.55 + 0.5 * px, length(k2));
    vec3 shell = mod(k * ${(WHEEL.cabins / 2 / Math.PI).toFixed(5)} - turn * ${(WHEEL.cabins / 2 / Math.PI).toFixed(5)} + 0.5, 2.0) < 1.0 ? coral : ${glslColor("#bfe0e8")};
    color = mix(color, mix(shell * 0.6, sun, 0.8 * box(c - vec2(0.0, 0.12), vec2(0.7, 0.32), px)), cabin);
    alpha = max(cabin, 0.5 * max(rays, rims));
  }`;

/** The bridge, the wheel, the piers and the ferry. */
export function createLandmarks(
  part: Part,
  city: City,
  shape: BowlShape,
  shared: SharedUniforms,
): void {
  if (!city.harbor) return;
  const { near, far } = city.harbor;
  const chunk = cityGlsl(city.frame, shape.parapet.outer);
  const solid = new Mesh(
    part.own(structures(city.harbor)),
    part.own(
      new ShaderMaterial({
        uniforms: { ...shared },
        vertexShader: /* glsl */ `
${COMMON_VERTEX}
${FERRY_GLSL}
attribute float aPaint;
varying vec3 vWorld;
varying vec2 vUv;
flat varying vec3 vN;
flat varying float vPaint;
void main() {
  vec3 p = position;
  if (aPaint > 3.5) p.z -= ferry().x * ${(HARBOR.width - 2 * FERRY.berth).toFixed(1)};
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  vN = mat3(modelMatrix) * normal;
  vUv = uv;
  vPaint = aPaint;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`,
        fragmentShader: /* glsl */ `
${COMMON}
${chunk}
const float LAMPS = ${LAMP_SPACING.toFixed(1)};
varying vec3 vWorld;
varying vec2 vUv;
flat varying vec3 vN;
flat varying float vPaint;
void main() {
  vec3 foot = fwidth(vWorld);
  float px = max(foot.x, max(foot.y, foot.z));
  vec3 color = vec3(0.0);
  ${STRUCTURE}
  gl_FragColor = vec4(intoNight(color, vWorld.xz), 1.0);
  ${OUTPUT}
}
`,
      }),
    ),
  );
  stand(solid, city.frame);
  part.addObject(solid);

  const g = part.own(new BufferGeometry());
  const reach = CABLES.count * CABLES.step + 3;
  const z = [-(near + far) / 2, -(near + WHEEL.out)] as const;
  const rim = WHEEL.radius + 3.5;
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  const at: number[] = [];
  const local: number[] = [];
  const kind: number[] = [];
  for (const [x, y] of corners) {
    const height = y < 0 ? 0 : CABLES.top + 2;
    at.push(BRIDGE.p, height, z[0] + x * reach);
    local.push(x * reach, height);
    kind.push(0);
  }
  for (const [x, y] of corners) {
    at.push(WHEEL.p + x * rim, WHEEL.hub + y * rim, z[1]);
    local.push(x * rim, y * rim);
    kind.push(1);
  }
  g.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute("aAt", new BufferAttribute(new Float32Array(local), 2));
  g.setAttribute("aKind", new BufferAttribute(new Float32Array(kind), 1));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const lights = new Mesh(
    g,
    part.own(
      new ShaderMaterial({
        uniforms: { ...shared },
        transparent: true,
        depthWrite: false,
        premultipliedAlpha: true,
        side: DoubleSide,
        vertexShader: /* glsl */ `
attribute vec2 aAt;
attribute float aKind;
varying vec2 vAt;
varying vec2 vPlace;
flat varying float vKind;
void main() {
  vAt = aAt;
  vKind = aKind;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vPlace = world.xz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`,
        fragmentShader: /* glsl */ `
${COMMON}
${chunk}
varying vec2 vAt;
varying vec2 vPlace;
flat varying float vKind;
void main() {
  ${LIGHTS}
  float show = (1.0 - smoothstep(520.0, 780.0, length(vPlace))) * outside();
  gl_FragColor = vec4(color * show, alpha * show);
  ${OUTPUT}
}
`,
      }),
    ),
  );
  stand(lights, city.frame);
  lights.renderOrder = 6;
  part.addObject(lights);
}

/** Lamps on the bridge and the piers, and the light on top of the pylon. */
export function landmarkLamps(city: City): Lamp[] {
  if (!city.harbor) return [];
  const { near } = city.harbor;
  const out: Lamp[] = [];
  const add = (p: number, q: number, y: number, power: number, warm: boolean) =>
    out.push({ ...worldPoint(city.frame, p, q), y, power, warm });
  for (let q = LAMP_SPACING; q < HARBOR.width; q += LAMP_SPACING) {
    if (Math.abs(q - HARBOR.width / 2) < 4) continue;
    add(BRIDGE.p, near + q, arch(q / HARBOR.width) + 8, 0.55, true);
  }
  add(BRIDGE.p, near + HARBOR.width / 2, arch(0.5) + CABLES.top + 3.5, 0.9, true);
  for (const p of PIERS.at) for (const q of [14, 30, 46]) add(p, near + q, 2, 0.35, true);
  for (const x of [-15, 15]) add(WHEEL.p + x, near + 26, 3, 0.5, true);
  return out;
}

/** Sailing boats and yachts on both sides of the piers, and a few on their way. */
export function mooredBoats(city: City, rnd: () => number): Mover[] {
  if (!city.harbor) return [];
  const { near } = city.harbor;
  const out: Mover[] = [];
  const add = (p: number, q: number, way: 1 | -1, speed: number, seed: number) => {
    const d = worldPoint(city.frame, way, 0);
    // A mover fades at the ends of its way: a moored one lies in the middle of it.
    const length = speed > 0 ? 900 : 60;
    const from = speed > 0 ? rnd() * length : length / 2;
    const start = worldPoint(city.frame, p - (way * length) / 2, q);
    out.push({ kind: BOAT, x: start.x, z: start.z, dx: d.x, dz: d.z, from, speed, length, seed });
  };
  for (const p of PIERS.at) {
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < PIERS.boats; i++) {
        if (rnd() < 0.12) continue;
        add(p + side * 8.3, near + 8 + i * PIERS.step, side, 0, rnd());
      }
    }
  }
  for (const [q, way] of [
    [84, 1],
    [118, -1],
    [150, 1],
    [190, -1],
  ] as const) {
    add(0, near + q, way, 2 + rnd(), rnd());
  }
  return out;
}
