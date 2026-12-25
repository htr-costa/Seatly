import { getSunCenter } from "@seatly/venue-core";
import { DoubleSide } from "three";
import { glslColor, type SharedUniforms } from "./glsl";
import { sceneMaterial } from "./materials";
import { Part } from "./part";
import { outlineSamples, type BowlShape } from "./shape";
import { boardsTexture } from "./signs";
import { MeshBuilder } from "./sweep";

/** Mowing bands along the length of a football pitch. */
const BANDS = 18;
/** Width of a mown arc around the sun in the stand, meters. */
const ARC = 5.6;
const GOAL = { width: 7.32, height: 2.44, depth: 2 };
const BOARD_HEIGHT = 1;

/** FIFA markings as distances to their center lines, meters. Reads `p`, sets `line`. */
const FOOTBALL_LINES = /* glsl */ `
  vec2 q = vec2(uBowl.x - abs(p.x), abs(p.y));
  float line = abs(box(p, uBowl.xy));
  float inside = step(box(p, uBowl.xy), 0.0);
  line = min(line, abs(p.x));
  line = min(line, abs(length(p) - 9.15));
  line = min(line, length(p) - 0.15);
  float inPenalty = max(q.x - 16.5, q.y - 20.16);
  line = min(line, abs(inPenalty));
  line = min(line, abs(max(q.x - 5.5, q.y - 9.16)));
  line = min(line, length(q - vec2(11.0, 0.0)) - 0.15);
  line = min(line, mix(1e3, abs(length(q - vec2(11.0, 0.0)) - 9.15), step(0.0, q.x - 16.5)));
  line = min(line, abs(length(vec2(q.x, uBowl.y - q.y)) - 1.0));
  line = mix(1e3, line, max(inside, step(box(p, uBowl.xy), 0.2)));
`;

function grass(part: Part, shape: BowlShape, shared: SharedUniforms): void {
  // A fan that ends just behind the front wall of the stands, whatever the corners are like.
  const edge = shape.rings[0]!.front + 0.5;
  const g = new MeshBuilder();
  const center = g.vertex(0, 0, 0, 0, 1, 0);
  const rim = outlineSamples(shape.config, 16).map((u) => {
    const p = shape.outline.point(u, edge);
    return g.vertex(p.x, 0, p.z, 0, 1, 0);
  });
  for (let i = 1; i < rim.length; i++) g.triangle(center, rim[i]!, rim[i - 1]!);
  const football = shape.config.sport === "football";
  const sun = getSunCenter(shape.config, shape.outline);
  // The mower follows the sun in the stand: its rings run on over the grass.
  const band = sun
    ? `distance(p, vec2(${sun.x.toFixed(2)}, ${sun.z.toFixed(2)})) / ${ARC.toFixed(1)}`
    : `p.x / (2.0 * uBowl.x) * ${BANDS.toFixed(1)}`;
  part.add(
    g.build(),
    sceneMaterial({
      shared,
      header: /* glsl */ `
float box(vec2 p, vec2 b) {
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}`,
      fragment: /* glsl */ `
  vec2 p = vWorld.xz;
  float px = max(length(fwidth(p)) * 0.7, 1e-4);
  float o = bowlOffset(p);
  // Mowing bands: soft edges, alternating lean of the grass.
  float band = ${band};
  float s = sin(band * 3.14159);
  float stripe = smoothstep(-1.0, 1.0, s / max(fwidth(band) * 4.0, 0.12));
  float wear = noise2(p * 0.09) * 0.6 + noise2(p * 0.45 + 9.0) * 0.4;
  float blades = noise2(p * 7.0) * 0.55 + noise2(p * vec2(23.0, 17.0)) * 0.45;
  blades = mix(blades, 0.5, smoothstep(0.05, 0.35, px));
  vec3 grassColor = mix(${glslColor("#25633a")}, ${glslColor("#42813f")}, stripe);
  grassColor *= (0.86 + 0.24 * wear) * (0.8 + 0.4 * blades);
  ${
    football
      ? `${FOOTBALL_LINES}
  // A line never gets thinner than a pixel: it fades instead of breaking up.
  float w = 0.07;
  float ink = (1.0 - smoothstep(w, w + px, line)) * min(1.0, 2.2 * w / px + 0.25);
  grassColor = mix(grassColor, vec3(0.88, 0.94, 0.92), ink * 0.78);`
      : ""
  }
  // Uneven light of four corners of lamps, and a darker run-off.
  float r = length(p / (uBowl.xy + 14.0));
  float light = mix(1.18, 0.78, smoothstep(0.15, 1.05, r));
  grassColor *= mix(1.0, 0.55, smoothstep(0.2, 3.4, o));
  vec3 track = ${glslColor("#232b40")} * (0.8 + 0.3 * noise2(p * 3.0));
  grassColor = mix(grassColor, track, smoothstep(${(shape.boardOffset - 0.1).toFixed(2)}, ${(shape.boardOffset + 0.1).toFixed(2)}, o));
  color = grassColor * stadiumLight(vWorld, vec3(0.0, 1.0, 0.0), 1.0) * light * mix(0.86, 0.9, uInside);`,
    }),
  );
}

function goals(part: Part, shape: BowlShape, shared: SharedUniforms): void {
  const posts = new MeshBuilder();
  const nets = new MeshBuilder();
  const w = GOAL.width / 2;
  for (const side of [-1, 1]) {
    const x = side * shape.halfLength;
    const back = x + side * GOAL.depth;
    const top = x + side * 0.9;
    const bar = 0.12;
    posts.bar([x, 0, -w], [x, GOAL.height, -w], bar);
    posts.bar([x, 0, w], [x, GOAL.height, w], bar);
    posts.bar([x, GOAL.height, -w - 0.06], [x, GOAL.height, w + 0.06], bar);
    for (const z of [-w, w]) {
      posts.bar([x, GOAL.height, z], [top, GOAL.height, z], 0.05);
      posts.bar([top, GOAL.height, z], [back, 0, z], 0.05);
    }
    posts.bar([back, 0.03, -w], [back, 0.03, w], 0.05);
    const quad = (
      a: [number, number, number],
      b: [number, number, number],
      c: [number, number, number],
      d: [number, number, number],
      u: number,
      v: number,
    ) => {
      const i = nets.vertex(...a, 0, 1, 0, 0, 0);
      const j = nets.vertex(...b, 0, 1, 0, u, 0);
      const k = nets.vertex(...c, 0, 1, 0, u, v);
      const l = nets.vertex(...d, 0, 1, 0, 0, v);
      nets.triangle(i, j, k);
      nets.triangle(i, k, l);
    };
    const h = GOAL.height;
    quad([back, 0, -w], [back, 0, w], [top, h, w], [top, h, -w], 2 * w, 2.7);
    quad([x, h, -w], [x, h, w], [top, h, w], [top, h, -w], 2 * w, 0.9);
    for (const z of [-w, w]) quad([x, 0, z], [back, 0, z], [top, h, z], [x, h, z], 2, h);
  }
  // Corner flags.
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const at = [x * shape.halfLength, z * shape.halfWidth] as const;
      posts.bar([at[0], 0, at[1]], [at[0], 1.5, at[1]], 0.05);
    }
  }
  part.add(
    posts.build(),
    sceneMaterial({
      shared,
      fragment: /* glsl */ `color = vec3(0.62) * stadiumLight(vWorld, vNormal, 1.0);`,
    }),
  );
  part.add(
    nets.build(),
    sceneMaterial({
      shared,
      fragment: /* glsl */ `
  vec2 g = vUv / 0.16;
  vec2 f = fwidth(g);
  vec2 d = abs(fract(g - 0.5) - 0.5) / max(f, 1e-4);
  float mesh = clamp(1.1 - min(d.x, d.y), 0.0, 1.0);
  // Far away the mesh turns into an even veil.
  alpha = mix(mesh * 0.75, 0.16, smoothstep(0.25, 0.8, max(f.x, f.y)));
  color = vec3(0.85, 0.88, 0.9);`,
      params: { transparent: true, depthWrite: false, side: DoubleSide },
    }),
    2,
  );
}

function boards(part: Part, shape: BowlShape, shared: SharedUniforms): void {
  const list = shape.config.presentation?.boards;
  if (!list) return;
  const { texture, meters } = boardsTexture(list);
  part.own(texture);
  const samples = outlineSamples(shape.config, 6, 1);
  const o = shape.boardOffset;
  const loops = Math.max(1, Math.round(shape.outline.perimeter(o) / meters));
  part.add(
    new MeshBuilder()
      .sweep(shape.outline, samples, [
        [o, 0.05],
        [o, BOARD_HEIGHT],
        [o + 0.15, BOARD_HEIGHT],
      ])
      .build(),
    sceneMaterial({
      shared,
      uniforms: { uBoards: { value: texture } },
      header: "uniform sampler2D uBoards;",
      fragment: /* glsl */ `
  float x = vUv.x / ${shape.outline.perimeter(o).toFixed(3)} * ${loops.toFixed(1)};
  vec3 screen = texture2D(uBoards, vec2(x, vUv.y / ${(BOARD_HEIGHT - 0.05).toFixed(3)})).rgb;
  color = vNormal.y > 0.5 || !gl_FrontFacing ? vec3(0.015) : screen * mix(0.75, 1.0, uInside);`,
      params: { side: DoubleSide },
    }),
  );
}

/** Pitch, markings, goals and the advertising boards around it. */
export function createField(shape: BowlShape, shared: SharedUniforms): Part {
  const part = new Part();
  grass(part, shape, shared);
  if (shape.config.sport === "football") goals(part, shape, shared);
  boards(part, shape, shared);
  return part;
}
