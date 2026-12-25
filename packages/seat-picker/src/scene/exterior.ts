import {
  AdditiveBlending,
  BackSide,
  CircleGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
} from "three";
import { COMMON, COMMON_VERTEX, glslColor, OUTPUT, type SharedUniforms } from "./glsl";
import { sceneMaterial } from "./materials";
import { Part } from "./part";
import { outlineSamples, type BowlShape } from "./shape";
import { MeshBuilder } from "./sweep";

/** Spacing of the facade fins, meters. */
const FIN = 2.4;
const PLAZA_WIDTH = 52;
const CITY_RADIUS = 820;
/** Lamp post rings of the plaza: distance from the facade and spacing, meters. */
const LAMP_RINGS = [
  { distance: 10, spacing: 15 },
  { distance: 35, spacing: 21 },
];
/** Fades scenery into the night, by distance from the stadium. Bluer than the page behind it. */
const NIGHT = "#0c1430";
/** Turn of the street grid. */
const CITY_YAW = 0.42;
/** Distance from the square to the quay, and from the quay to the far bank, meters. */
export const HARBOR = { margin: 34, width: 260 };
/** Promenade lamps along both banks: average spacing and distance from the water, meters. */
const BANK_LAMPS = { spacing: 24, setback: 3, phase: 57 };

/** Straight quay along the street grid: `x * dx + z * dz` grows toward the water. */
export type Quay = { dx: number; dz: number; distance: number };

/** The street direction closest to the side of the bowl that faces the water. */
export function getQuay(shape: BowlShape): Quay | null {
  const side = shape.config.presentation?.harbor?.centerU;
  if (side === undefined) return null;
  const n = shape.outline.normal(side);
  const [s, c] = [Math.sin(CITY_YAW), Math.cos(CITY_YAW)];
  const axes = [
    { dx: c, dz: -s },
    { dx: s, dz: c },
    { dx: -c, dz: s },
    { dx: -s, dz: -c },
  ];
  const { dx, dz } = axes.reduce((a, b) =>
    b.dx * n.x + b.dz * n.z > a.dx * n.x + a.dz * n.z ? b : a,
  );
  const r = shape.cornerRadius;
  // How far the square reaches in that direction.
  const reach =
    Math.abs(dx) * (shape.halfLength - r) +
    Math.abs(dz) * (shape.halfWidth - r) +
    r +
    shape.parapet.outer +
    PLAZA_WIDTH;
  return { dx, dz, distance: reach + HARBOR.margin };
}

/** A light source outside. `power` 1 is a street lamp of the square. */
export type Lamp = { x: number; y: number; z: number; power: number; warm?: boolean };

/**
 * Lamps of the two banks. Lamp `i` stands somewhere in slot `i` along its bank, by plain sines
 * that the water shader repeats, so every reflection has its lamp.
 */
export function harborLamps(shape: BowlShape): Lamp[] {
  const quay = getQuay(shape);
  if (!quay) return [];
  const { dx, dz, distance } = quay;
  const { spacing, setback, phase } = BANK_LAMPS;
  const out: Lamp[] = [];
  const n = Math.floor(CITY_RADIUS / spacing);
  for (const far of [false, true]) {
    const reach = distance + (far ? HARBOR.width + setback : -setback);
    for (let slot = -n; slot < n; slot++) {
      const id = slot + (far ? phase : 0);
      const along = (slot + 0.5 + 0.26 * Math.sin(id * 2.4)) * spacing;
      const x = dx * reach - dz * along;
      const z = dz * reach + dx * along;
      const fade = 1 - Math.hypot(x, z) / (CITY_RADIUS * 0.95);
      if (fade <= 0) continue;
      const power = (0.55 + 0.4 * Math.sin(id * 4.1 + 1)) * Math.min(1, fade * 3);
      out.push({ x, y: 2, z, power, warm: Math.sin(id * 1.7) > 0.35 });
    }
  }
  return out;
}

/** Deterministic pseudo-random numbers, so the city is the same on every visit. */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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
  // The square melts into the dark ring road.
  float rim = smoothstep(0.90, 0.98, t);
  color = mix(color, ${glslColor("#0b1126")}, rim);
  color = dither(color);`,
    }),
  );

  // Lamp posts: thin poles and a glowing head.
  const poles = new MeshBuilder();
  const heads: Lamp[] = harborLamps(shape);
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
  // Street lamps of the ring road, smaller and cooler.
  const road = shape.parapet.outer + PLAZA_WIDTH + 13;
  const perimeter = shape.outline.perimeter(road);
  const roadLamps = Math.round(perimeter / 17);
  for (let i = 0; i < roadLamps; i++) {
    const p = shape.outline.point(
      shape.outline.paramAtArc((i / roadLamps) * perimeter, road),
      road,
    );
    heads.push({ x: p.x, y: 7, z: p.z, power: 0.45 });
  }
  part.add(
    poles.build(),
    sceneMaterial({
      shared,
      haze: false,
      fragment: /* glsl */ `color = ${glslColor("#46547c")} * (0.2 + 0.5 * vWorld.y / 6.4);`,
    }),
  );
  part.addObject(sparks(part, shared, heads));
}

/** Small glowing points that keep a minimum size on screen. */
function sparks(part: Part, shared: SharedUniforms, lamps: readonly Lamp[]): Mesh {
  const quad = part.own(new PlaneGeometry(2, 2));
  const g = part.own(new InstancedBufferGeometry());
  g.setAttribute("position", quad.getAttribute("position"));
  g.setIndex(quad.getIndex());
  const places = lamps.flatMap((l) => [l.x, l.y, l.z, l.power]);
  g.setAttribute("aSpark", new InstancedBufferAttribute(new Float32Array(places), 4));
  const warm = lamps.map((l) => (l.warm ? 1 : 0));
  g.setAttribute("aWarm", new InstancedBufferAttribute(new Float32Array(warm), 1));
  g.instanceCount = lamps.length;
  const material = part.own(
    new ShaderMaterial({
      uniforms: { ...shared },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
${COMMON_VERTEX}
attribute vec4 aSpark;
attribute float aWarm;
varying vec2 vQuad;
varying vec3 vLight;
void main() {
  vec4 view = viewMatrix * vec4(aSpark.xyz, 1.0);
  float size = max(1.6, -view.z * 0.0052);
  vQuad = position.xy;
  vLight = mix(vec3(0.86, 0.94, 1.0), vec3(1.0, 0.74, 0.48), aWarm) * aSpark.w;
  view.xy += position.xy * size;
  gl_Position = projectionMatrix * view;
}
`,
      fragmentShader: /* glsl */ `
varying vec2 vQuad;
varying vec3 vLight;
void main() {
  float d = length(vQuad);
  float core = (1.0 - smoothstep(0.12, 0.36, d)) * 1.6;
  float halo = pow(max(0.0, 1.0 - d), 2.5) * 0.35;
  gl_FragColor = vec4(vLight * (core + halo), 1.0);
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

export type Building = { x: number; z: number; yaw: number; w: number; d: number; h: number };

/** Blocks on a rotated street grid around the plaza and the harbor. Pure data, deterministic. */
export function layoutCity(shape: BowlShape): Building[] {
  const rnd = random(20270320);
  const out: Building[] = [];
  const clear = shape.parapet.outer + PLAZA_WIDTH + 20;
  const quay = getQuay(shape);
  const yaw = CITY_YAW;
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const block = 36;
  const street = 12;
  const pitch = block + street;
  const n = Math.ceil(CITY_RADIUS / pitch);
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      const park = rnd() < 0.05;
      const lots = rnd() < 0.55 ? 2 : 3;
      for (let a = 0; a < lots; a++) {
        for (let b = 0; b < lots; b++) {
          // Consume the same numbers for skipped lots, so the layout is stable.
          const [r1, r2, r3, r4] = [rnd(), rnd(), rnd(), rnd()];
          const lot = block / lots;
          const lx = i * pitch + (a + 0.5) * lot - block / 2;
          const lz = j * pitch + (b + 0.5) * lot - block / 2;
          const x = lx * c + lz * s;
          const z = lz * c - lx * s;
          const distance = Math.hypot(x, z);
          if (park || r4 < 0.08 || distance > CITY_RADIUS) continue;
          const o = Math.hypot(
            Math.max(Math.abs(x) - shape.halfLength, 0),
            Math.max(Math.abs(z) - shape.halfWidth, 0),
          );
          if (o < clear + lot * 0.7) continue;
          const sea = quay ? x * quay.dx + z * quay.dz - quay.distance : -Infinity;
          if (sea > -lot * 0.7 && sea < HARBOR.width + lot * 0.7) continue;
          const tall = r3 > 0.95 ? 20 : 0;
          out.push({
            x,
            z,
            yaw,
            w: lot * (0.7 + 0.25 * r1),
            d: lot * (0.7 + 0.25 * r2),
            h: 5 + 13 * r3 * r3 + tall * r1,
          });
        }
      }
    }
  }
  return out;
}

/**
 * Dark water with the lamps of the banks in it. Everything is fixed to the ground: the waves lie
 * still, and a reflection starts under its lamp and points at the eye, so while the camera turns
 * it only swings around that lamp.
 */
const water = (q: Quay) => /* glsl */ `
  vec2 seaward = vec2(${q.dx.toFixed(5)}, ${q.dz.toFixed(5)});
  vec2 bankwise = vec2(-seaward.y, seaward.x);
  float sea = dot(vWorld.xz, seaward) - ${q.distance.toFixed(2)};
  float shore = fwidth(sea);
  float water = smoothstep(-shore, shore, sea) * (1.0 - smoothstep(-shore, shore, sea - ${HARBOR.width.toFixed(1)}));
  // Small waves along the banks, melted into their average where they are thinner than a pixel.
  vec2 ripple = vec2(dot(vWorld.xz, bankwise) * 0.11, sea * 0.4);
  float fine = smoothstep(0.25, 0.8, max(fwidth(ripple.x), fwidth(ripple.y)));
  if (water > 0.0) {
    // Longer waves stay visible from far away and break the reflections there.
    float roll = noise2(ripple * vec2(0.55, 0.3) + 19.0);
    float wave = 0.5 * roll + 0.5 * mix(noise2(ripple), 0.5, fine);
    float swell = noise2(vWorld.xz * 0.021);
    vec3 deep = ${glslColor("#0c1a3e")} * (0.62 + 0.4 * swell + 0.3 * wave);
    // On to the bank behind this point, as seen from the eye: whose light arrives here?
    vec2 ray = vWorld.xz - uEye.xz;
    float reach = max(length(ray), 1.0);
    ray /= reach;
    float facing = dot(ray, seaward);
    float bank = step(0.0, facing);
    float open = max(abs(facing), 0.05);
    float gone = (bank > 0.5 ? ${HARBOR.width.toFixed(1)} - sea : sea) / open;
    float place = dot(vWorld.xz + ray * gone, bankwise) / ${BANK_LAMPS.spacing.toFixed(1)};
    // The farther from the lamp, the wider and fainter the waves spread its light.
    float width = 1.4 + 0.022 * gone;
    float scale = ${BANK_LAMPS.spacing.toFixed(1)} * open * reach / (reach + gone);
    vec3 light = vec3(0.0);
    for (int i = -1; i <= 1; i++) {
      float slot = floor(place) + float(i);
      float id = slot + bank * ${BANK_LAMPS.phase.toFixed(1)};
      float aside = (place - slot - 0.5 - 0.26 * sin(id * 2.4)) * scale + (wave - 0.5) * width * 2.6;
      float power = 0.55 + 0.4 * sin(id * 4.1 + 1.0);
      vec3 tint = mix(${glslColor("#cfe6ff")}, ${glslColor("#ffc68c")}, step(0.35, sin(id * 1.7)));
      light += tint * power * exp(-aside * aside / (width * width));
    }
    // Broken into glints by the crests.
    light *= smoothstep(0.34, 0.66, wave);
    deep += light * 1.25 * exp(-gone / 40.0) * smoothstep(0.08, 0.4, abs(facing));
    // The glow of the promenades over the water next to them.
    deep += ${glslColor("#5a78c4")} * 0.10 * (exp(-sea / 16.0) + exp((sea - ${HARBOR.width.toFixed(1)}) / 16.0));
    color = mix(color, deep, water);
  }
  // The stone edge of the quay.
  color += ${glslColor("#8fa3cf")} * 0.35 * (1.0 - smoothstep(0.8, 1.6 + shore, abs(sea + 1.0)));`;

function city(part: Part, shape: BowlShape, shared: SharedUniforms): void {
  const quay = getQuay(shape);
  const ground = new CircleGeometry(CITY_RADIUS * 2.4, 48);
  ground.rotateX(-Math.PI / 2);
  ground.translate(0, -0.25, 0);
  const fade = /* glsl */ `
  float far = smoothstep(${(CITY_RADIUS * 0.42).toFixed(1)}, ${(CITY_RADIUS * 0.98).toFixed(1)}, length(vWorld.xz));`;
  part.add(
    ground,
    sceneMaterial({
      shared,
      haze: false,
      fragment: /* glsl */ `
  // Streets of the same rotated grid as the buildings, faintly lit.
  float s = sin(${CITY_YAW});
  float c = cos(${CITY_YAW});
  vec2 g = vec2(vWorld.x * c - vWorld.z * s, vWorld.x * s + vWorld.z * c) / 48.0;
  vec2 d = abs(fract(g) - 0.5);
  float street = smoothstep(0.40, 0.47, max(d.x, d.y));
  // Service roads that follow the building.
  float ring = bowlOffset(vWorld.xz) - ${(shape.parapet.outer + PLAZA_WIDTH).toFixed(2)};
  float lanes = smoothstep(0.42, 0.49, abs(fract(ring / 5.0) - 0.5)) * step(1.0, ring) * step(ring, 18.0);
  street = mix(street, lanes, step(ring, 20.0));
  float glow = street * (0.4 + 0.6 * noise2(vWorld.xz * 0.02));
  ${fade}
  color = ${glslColor("#0a1022")} + ${glslColor("#4a5f94")} * glow * 0.16;
  ${quay ? water(quay) : ""}
  color = mix(color, ${glslColor(NIGHT)} * 0.55, far);
  color = dither(color);`,
    }),
  );

  const buildings = layoutCity(shape);
  const unit = part.own(new MeshBuilder().box([0, 0, 0], [1, 1, 1]).build());
  const g = part.own(new InstancedBufferGeometry());
  g.setAttribute("position", unit.getAttribute("position"));
  g.setAttribute("normal", unit.getAttribute("normal"));
  g.setIndex(unit.getIndex());
  const place = new Float32Array(buildings.length * 4);
  const size = new Float32Array(buildings.length * 3);
  buildings.forEach((b, i) => {
    place.set([b.x, b.z, b.yaw, i], 4 * i);
    size.set([b.w, b.h, b.d], 3 * i);
  });
  g.setAttribute("aPlace", new InstancedBufferAttribute(place, 4));
  g.setAttribute("aSize", new InstancedBufferAttribute(size, 3));
  g.instanceCount = buildings.length;
  const material = part.own(
    new ShaderMaterial({
      uniforms: { ...shared },
      vertexShader: /* glsl */ `
attribute vec4 aPlace;
attribute vec3 aSize;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vN;
varying float vId;
void main() {
  vLocal = position * aSize;
  vN = normal;
  vId = aPlace.w;
  float s = sin(aPlace.z);
  float c = cos(aPlace.z);
  vWorld = vec3(vLocal.x * c + vLocal.z * s + aPlace.x, vLocal.y, vLocal.z * c - vLocal.x * s + aPlace.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`,
      fragmentShader: /* glsl */ `
${COMMON}
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vN;
varying float vId;
void main() {
  // Interpolation leaves noise in the last bits, which a hash would turn into broken windows.
  float id = floor(vId + 0.5);
  vec3 face = floor(vN + 0.5);
  bool roofTop = vN.y > 0.5;
  // A grid of small windows on the walls; skylights and terrace lamps on the roofs.
  vec2 wall = abs(vN.x) > 0.5 ? vLocal.zy : vLocal.xy;
  vec2 grid = roofTop ? vLocal.xz / 3.6 : wall / vec2(4.6, 3.2);
  vec2 cell = floor(grid);
  vec2 inCell = abs(fract(grid) - 0.5);
  float px = max(fwidth(grid.x), fwidth(grid.y));
  // Soft edges and a modest peak: hard, bright dots would crawl and pulse while the camera turns.
  float shape = 1.0 - smoothstep(0.24 - px * 0.95, 0.24 + px * 0.95, roofTop ? length(inCell) * 1.5 : max(inCell.x * 0.62, inCell.y * 1.25));
  float r = hash21(cell + id * 7.31 + face.xz * 13.0);
  float busy = hash11(id * 1.7);
  float chance = roofTop ? 0.02 : 0.14 + 0.34 * busy * busy;
  float on = step(1.0 - chance, r);
  vec3 tint = mix(vec3(1.0, 0.76, 0.58), vec3(0.72, 0.80, 1.0), step(0.30, hash21(cell.yx + id)));
  float light = on * shape * (0.7 + 1.5 * hash21(cell * 3.1 + id));
  // Windows smaller than a pixel melt into an even glimmer instead of sparkling.
  light = mix(light, chance * 0.3, smoothstep(0.35, 0.9, px));
  ${fade}
  vec3 color = ${glslColor("#141c36")} * (roofTop ? 0.9 : 0.6);
  color += ${glslColor("#4a62a0")} * 0.05 * exp(-max(vWorld.y, 0.0) * 0.15);
  color += tint * light * (roofTop ? 0.8 : 1.0);
  color = mix(color, ${glslColor(NIGHT)} * 0.55, far);
  gl_FragColor = vec4(color, 1.0);
  ${OUTPUT}
}
`,
    }),
  );
  const mesh = new Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  part.addObject(mesh);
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
  vec3 low = ${glslColor("#3f5d9c")};
  vec3 dusk = mix(low, middle, smoothstep(0.0, 0.30, h));
  dusk = mix(dusk, zenith, smoothstep(0.22, 0.75, h));
  float veil = noise2(vWorld.xz / (abs(vWorld.y) + 300.0) * 5.0);
  dusk *= 0.93 + 0.14 * veil;
  vec3 night = ${glslColor(NIGHT)} * 0.55;
  color = mix(night, dusk, uInside);
  color = dither(color);`,
      params: { side: BackSide, depthWrite: false },
    }),
    -10,
  );
  mesh.frustumCulled = false;
}

/** Everything outside the bowl: facade, lit plaza, harbor, city and sky. */
export function createExterior(shape: BowlShape, shared: SharedUniforms): Part {
  const part = new Part();
  sky(part, shared);
  city(part, shape, shared);
  plaza(part, shape, shared);
  facade(part, shape, shared);
  return part;
}
