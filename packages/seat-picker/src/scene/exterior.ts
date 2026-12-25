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

/** Horizontal light bands of the facade: height as a fraction of the wall. */
const FACADE_BANDS = [0.2, 0.42, 0.64];
const PLAZA_WIDTH = 46;
const CITY_RADIUS = 820;
/** Lamp post rings of the plaza: distance from the facade and spacing, meters. */
const LAMP_RINGS = [
  { distance: 10, spacing: 15 },
  { distance: 31, spacing: 21 },
];
/** Fades scenery into the night, by distance from the stadium. DESIGN.md --bg-night. */
const NIGHT = "#0b0f1a";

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
  const offsetAt = (y: number) => parapet.outer - lean * (1 - y / parapet.y);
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
  float h = vWorld.y / ${parapet.y.toFixed(3)};
  float fin = abs(fract(vUv.x / 3.1) - 0.5) * 2.0;
  float slat = smoothstep(0.62, 0.8, fin);
  float bay = floor(vUv.x / 3.1 + 0.5);
  // Lit foyers behind the fins of the lower floors.
  float floors = 0.0;
  ${FACADE_BANDS.map((b, i) => {
    const from = i === 0 ? 0 : FACADE_BANDS[i - 1]!;
    return `if (h > ${(from + 0.03).toFixed(3)} && h < ${(b - 0.015).toFixed(3)}) {
    float t = (h - ${from.toFixed(3)}) / ${(b - from).toFixed(3)};
    floors = ${(1 - i * 0.3).toFixed(2)} * (0.35 + 0.75 * t) * (0.45 + 0.75 * hash21(vec2(bay, ${i.toFixed(1)})));
  }`;
  }).join("\n  ")}
  vec3 shell = ${glslColor("#141217")} * (0.7 + 0.5 * (1.0 - h));
  color = shell + ${glslColor("#d9905f")} * floors * (1.0 - slat * 0.85) * 0.6;
  color += ${glslColor("#c07a66")} * 0.10 * exp(-max(vWorld.y, 0.0) * 0.12);`,
    }),
  );
  // Ledges that carry the light bands: they give the wall its layered silhouette.
  const ledges = new MeshBuilder();
  for (const b of FACADE_BANDS) {
    const y = b * parapet.y;
    const o = offsetAt(y);
    ledges.sweep(shape.outline, samples, [
      [o - 0.1, y + 0.6],
      [o + 1.3, y + 0.6],
      [o + 1.3, y - 0.3],
      [o - 0.1, y - 0.3],
    ]);
  }
  part.add(
    ledges.build(),
    sceneMaterial({
      shared,
      haze: false,
      fragment: /* glsl */ `
  float edge = step(abs(vNormal.y), 0.5);
  color = mix(${glslColor("#221c20")}, ${glslColor("#ffe2c6")} * 2.8, edge);
  if (vNormal.y < -0.5) color = ${glslColor("#e39a68")} * 0.5;`,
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
  float cloud = noise2(vWorld.xz * 0.035) * 0.65 + noise2(vWorld.xz * 0.11 + 4.0) * 0.35;
  // Large dark patches, as if low cloud drifted over the square.
  vec3 stone = ${glslColor("#8a6b80")} * mix(0.22, 1.12, smoothstep(0.28, 0.66, cloud));
  float joints = smoothstep(0.93, 1.0, abs(fract(o / 5.2) - 0.5) * 2.0);
  joints *= 1.0 - smoothstep(0.1, 0.4, fwidth(o / 5.2));
  // Light spilling from the facade, then from the lamps.
  float spill = exp(-max(t, 0.0) * 5.0);
  color = stone * (0.30 + 0.34 * pools) * (1.0 - 0.25 * joints);
  color += ${glslColor("#e0906e")} * (0.42 * spill * (0.35 + 0.65 * cloud) + 0.10 * pools * pools);
  // Contact shadow at the foot of the wall.
  color *= 0.45 + 0.55 * smoothstep(-2.4, 1.6, o - ${shape.parapet.outer.toFixed(3)});
  // The square melts into the dark ring road.
  float rim = smoothstep(0.80, 1.0, t + 0.16 * (cloud - 0.5));
  color = mix(color, ${glslColor("#0d0d16")}, rim);
  color = dither(color);`,
      // Below the pitch plane's own height range there is nothing to fight with.
    }),
  );

  // Lamp posts: thin poles and a glowing head.
  const poles = new MeshBuilder();
  const heads: number[] = [];
  for (const r of rings) {
    for (let i = 0; i < r.count; i++) {
      const p = shape.outline.point(
        shape.outline.paramAtArc((i / r.count) * r.perimeter, r.offset),
        r.offset,
      );
      poles.bar([p.x, 0, p.z], [p.x, 6.4, p.z], 0.16);
      heads.push(p.x, 6.6, p.z, 1);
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
    heads.push(p.x, 7, p.z, 0.45);
  }
  part.add(
    poles.build(),
    sceneMaterial({
      shared,
      haze: false,
      fragment: /* glsl */ `color = ${glslColor("#54434a")} * (0.2 + 0.5 * vWorld.y / 6.4);`,
    }),
  );
  part.addObject(sparks(part, shared, heads));
}

/** Small glowing points that keep a minimum size on screen. */
function sparks(part: Part, shared: SharedUniforms, places: number[]): Mesh {
  const quad = part.own(new PlaneGeometry(2, 2));
  const g = part.own(new InstancedBufferGeometry());
  g.setAttribute("position", quad.getAttribute("position"));
  g.setIndex(quad.getIndex());
  g.setAttribute("aSpark", new InstancedBufferAttribute(new Float32Array(places), 4));
  g.instanceCount = places.length / 4;
  const material = part.own(
    new ShaderMaterial({
      uniforms: { ...shared },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
${COMMON_VERTEX}
attribute vec4 aSpark;
varying vec2 vQuad;
varying float vPower;
void main() {
  vec4 view = viewMatrix * vec4(aSpark.xyz, 1.0);
  float size = max(1.6, -view.z * 0.0052);
  vQuad = position.xy;
  vPower = aSpark.w;
  view.xy += position.xy * size;
  gl_Position = projectionMatrix * view;
}
`,
      fragmentShader: /* glsl */ `
varying vec2 vQuad;
varying float vPower;
void main() {
  float d = length(vQuad);
  float core = smoothstep(0.36, 0.12, d) * 1.6;
  float halo = pow(max(0.0, 1.0 - d), 2.5) * 0.35;
  gl_FragColor = vec4(vec3(1.0, 0.84, 0.70) * (core + halo) * vPower, 1.0);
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

/** Blocks on a rotated street grid around the plaza. Pure data, deterministic. */
export function layoutCity(shape: BowlShape): Building[] {
  const rnd = random(20270320);
  const out: Building[] = [];
  const clear = shape.parapet.outer + PLAZA_WIDTH + 20;
  const yaw = 0.42;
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

function city(part: Part, shape: BowlShape, shared: SharedUniforms): void {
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
  float s = sin(0.42);
  float c = cos(0.42);
  vec2 g = vec2(vWorld.x * c - vWorld.z * s, vWorld.x * s + vWorld.z * c) / 48.0;
  vec2 d = abs(fract(g) - 0.5);
  float street = smoothstep(0.40, 0.47, max(d.x, d.y));
  // Service roads that follow the building.
  float ring = bowlOffset(vWorld.xz) - ${(shape.parapet.outer + PLAZA_WIDTH).toFixed(2)};
  float lanes = smoothstep(0.42, 0.49, abs(fract(ring / 5.0) - 0.5)) * step(1.0, ring) * step(ring, 18.0);
  street = mix(street, lanes, step(ring, 20.0));
  float glow = street * (0.4 + 0.6 * noise2(vWorld.xz * 0.02));
  ${fade}
  color = ${glslColor("#0a0b14")} + ${glslColor("#6a4a58")} * glow * 0.16;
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
  vec2 grid = roofTop ? vLocal.xz / 3.6 : wall / vec2(2.7, 3.0);
  vec2 cell = floor(grid);
  vec2 inCell = abs(fract(grid) - 0.5);
  float px = max(fwidth(grid.x), fwidth(grid.y));
  // Soft edges and a modest peak: hard, bright dots would crawl and pulse while the camera turns.
  float shape = smoothstep(0.24 + px * 0.95, 0.24 - px * 0.95, mix(length(inCell), max(inCell.x, inCell.y), 0.6));
  float r = hash21(cell + id * 7.31 + face.xz * 13.0);
  float busy = hash11(id * 1.7);
  float chance = roofTop ? 0.12 : 0.17 + 0.32 * busy * busy;
  float on = step(1.0 - chance, r);
  vec3 tint = mix(vec3(1.0, 0.76, 0.58), vec3(0.72, 0.80, 1.0), step(0.30, hash21(cell.yx + id)));
  float light = on * shape * (0.7 + 1.5 * hash21(cell * 3.1 + id));
  // Windows smaller than a pixel melt into an even glimmer instead of sparkling.
  light = mix(light, chance * 0.3, smoothstep(0.35, 0.9, px));
  ${fade}
  vec3 color = ${glslColor("#12121c")} * (roofTop ? 0.9 : 0.6);
  color += ${glslColor("#7a5060")} * 0.05 * exp(-max(vWorld.y, 0.0) * 0.15);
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
  vec3 zenith = ${glslColor("#141a52")};
  vec3 middle = ${glslColor("#38479c")};
  vec3 low = ${glslColor("#8f8aa6")};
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

/** Everything outside the bowl: facade, lit plaza, city and sky. */
export function createExterior(shape: BowlShape, shared: SharedUniforms): Part {
  const part = new Part();
  sky(part, shared);
  city(part, shape, shared);
  plaza(part, shape, shared);
  facade(part, shape, shared);
  return part;
}
