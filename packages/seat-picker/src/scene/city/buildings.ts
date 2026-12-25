import { ShaderMaterial } from "three";
import { COMMON, COMMON_VERTEX, OUTPUT, type SharedUniforms } from "../glsl";
import type { Part } from "../part";
import type { BowlShape } from "../shape";
import { cityGlsl, GROUND_Y, LAMP_SPACING } from "./glsl";
import { instances } from "./instances";
import { FRONT, USES, type City, type Use } from "./plan";

type Corner = readonly [x: number, y: number, z: number];

/**
 * A house of size 1 with the ridge along x: y is 0 at the ground, 1 at the eaves and 2 at the
 * ridge, and the shader stretches the parts. Faces: 0 and 1 the gable ends at -x and +x, 2 and 3
 * the long walls at -z and +z, 4 and 5 the roof over them. The bottom is open: nobody sees it.
 */
export function houseShape(): { position: number[]; face: number[]; index: number[] } {
  const position: number[] = [];
  const face: number[] = [];
  const index: number[] = [];
  const polygon = (id: number, corners: readonly Corner[]) => {
    const first = face.length;
    for (const c of corners) {
      position.push(...c);
      face.push(id);
    }
    for (let i = 2; i < corners.length; i++) index.push(first, first + i - 1, first + i);
  };
  const h = 0.5;
  polygon(0, [
    [-h, 0, -h],
    [-h, 0, h],
    [-h, 1, h],
    [-h, 2, 0],
    [-h, 1, -h],
  ]);
  polygon(1, [
    [h, 0, h],
    [h, 0, -h],
    [h, 1, -h],
    [h, 2, 0],
    [h, 1, h],
  ]);
  polygon(2, [
    [h, 0, -h],
    [-h, 0, -h],
    [-h, 1, -h],
    [h, 1, -h],
  ]);
  polygon(3, [
    [-h, 0, h],
    [h, 0, h],
    [h, 1, h],
    [-h, 1, h],
  ]);
  polygon(4, [
    [h, 1, -h],
    [-h, 1, -h],
    [-h, 2, 0],
    [h, 2, 0],
  ]);
  polygon(5, [
    [-h, 1, h],
    [h, 1, h],
    [h, 2, 0],
    [-h, 2, 0],
  ]);
  return { position, face, index };
}

const is = (use: Use) => `vLook.y == ${USES.indexOf(use).toFixed(1)}`;

const VERTEX = /* glsl */ `
attribute float aFace;
attribute vec4 aFoot;
attribute vec4 aBody;
attribute vec3 aStyle;
varying vec3 vWorld;
varying vec3 vAt;
flat varying vec3 vN;
flat varying vec4 vFace;
flat varying vec4 vLook;
flat varying vec4 vSize;
void main() {
  bool alongP = aStyle.z > 0.5;
  // Length along the ridge and depth across it.
  vec2 size = alongP ? aFoot.zw : aFoot.wz;
  float ridge = aBody.z;
  vec3 local = vec3(position.x * size.x, min(position.y, 1.0) * aBody.y + max(position.y - 1.0, 0.0) * ridge, position.z * size.y);
  vec3 n = aFace < 0.5 ? vec3(-1, 0, 0) : aFace < 1.5 ? vec3(1, 0, 0)
    : aFace < 2.5 ? vec3(0, 0, -1) : aFace < 3.5 ? vec3(0, 0, 1)
    : normalize(vec3(0.0, 0.5 * size.y, aFace < 4.5 ? -ridge : ridge));
  // The ridge runs along q, or turned by a quarter along p.
  vec2 c = aFoot.xy + (alongP ? vec2(local.x, -local.z) : vec2(local.z, local.x));
  vec2 nc = alongP ? vec2(n.x, -n.z) : vec2(n.z, n.x);
  vec2 w = toWorld(c);
  vec2 nw = toWorld(nc);
  vN = vec3(nw.x, n.y, nw.y);
  vWorld = vec3(w.x, ${GROUND_Y.toFixed(2)} + aBody.x + local.y, w.y);
  float side = nc.x < -0.5 ? ${FRONT.p0.toFixed(1)} : nc.x > 0.5 ? ${FRONT.p1.toFixed(1)} : nc.y < -0.5 ? ${FRONT.q0.toFixed(1)} : ${FRONT.q1.toFixed(1)};
  float front = step(0.5, mod(floor(aStyle.y / side), 2.0));
  bool roof = aFace > 3.5;
  bool end = aFace < 1.5;
  vAt = roof ? local : vec3(end ? local.z : local.x, local.y, abs(nc.x) > 0.5 ? c.y : c.x);
  vFace = vec4(roof ? (ridge > 0.0 ? 2.0 : 1.0) : 0.0, end ? size.y : size.x, front, nc.y);
  vLook = vec4(aBody.w, aStyle.x, aBody.x, 0.0);
  vSize = vec4(size, aBody.y, ridge);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vAt;
flat varying vec3 vN;
flat varying vec4 vFace;
flat varying vec4 vLook;
flat varying vec4 vSize;

vec3 plaster(float r) {
  if (r < 0.28) return vec3(0.40, 0.34, 0.28);
  if (r < 0.52) return vec3(0.30, 0.32, 0.40);
  if (r < 0.68) return vec3(0.34, 0.24, 0.215);
  if (r < 0.86) return vec3(0.44, 0.42, 0.42);
  return vec3(0.20, 0.25, 0.36);
}
vec3 tiles(float r) {
  if (r < 0.40) return vec3(0.30, 0.135, 0.13);
  if (r < 0.62) return vec3(0.25, 0.17, 0.19);
  if (r < 0.84) return vec3(0.15, 0.185, 0.28);
  return vec3(0.11, 0.21, 0.22);
}

/**
 * Rows of windows on a wall: dark glass, and light behind some of it. Where they are smaller than
 * a pixel they melt into an even glimmer.
 */
void windows(inout vec3 color, vec2 at, vec2 wall, float px, vec2 bay, vec2 pane, float chance, vec3 warm, vec3 cool) {
  vec2 count = max(floor(wall / bay), 1.0);
  vec2 size = wall / count;
  vec2 g = vec2(at.x + 0.5 * wall.x, at.y) / size;
  vec2 cell = floor(g);
  if (cell.y < 0.0 || cell.y >= count.y) return;
  float melt = smoothstep(0.35, 1.0, px / size.x);
  float seed = vLook.x * 57.0 + vFace.w * 3.0;
  float r = hash21(cell + seed);
  // Rooms of one home light up together.
  float home = hash21(vec2(floor(cell.x * 0.5), cell.y) + seed * 0.7);
  float on = step(1.0 - chance, 0.55 * r + 0.45 * home);
  float glass = box((fract(g) - 0.5) * size, pane, px) * (1.0 - melt);
  color *= 1.0 - 0.45 * glass;
  color += vec3(0.010, 0.016, 0.034) * glass;
  vec3 tint = mix(warm, cool, step(0.86, fract(r * 7.0)));
  color += tint * on * glass * (0.35 + 0.65 * fract(r * 23.0));
  color += warm * melt * 2.2 * chance * chance * pane.x * pane.y / (size.x * size.y);
}
`;

const WALL = /* glsl */ `
  float len = vFace.y;
  float front = vFace.z;
  // At its edge multisampling reads positions beyond the wall, on a steep one far beyond.
  float a = clamp(vAt.x, -0.5 * len, 0.5 * len);
  float y = clamp(vAt.y, 0.0, vSize.z + vSize.w);
  vec3 wall = plaster(seed) * (0.9 + 0.2 * hash11(seed * 71.0));
  // Street lamps wash the lower floors, brighter where a lamp hangs.
  float lamp = 0.72 + 0.28 * cos(vAt.z / LAMPS * 6.28318);
  float height = y + vLook.z;
  float wash = front * exp(-height / 6.0) * lamp + (1.0 - front) * 0.05 * exp(-height / 8.0);
  float dawn = 0.05 * max(vFace.w, 0.0);
  color = wall * (SKYLIGHT * (0.55 + 0.45 * smoothstep(0.0, 14.0, height)) + LAMP * wash * 0.85
    + facadeGlow(vWorld, vN) + vec3(0.9, 0.5, 0.46) * dawn);
  // A thin light line under the roof draws the houses apart.
  color += wall * SKYLIGHT * 1.6 * band(y - vSize.z + 0.25, 0.25, px);
  vec3 warm = vec3(1.0, 0.66, 0.36);
  vec3 cool = vec3(0.62, 0.80, 1.0);
  if (${is("homes")}) {
    float ground = vLook.z == 0.0 && front > 0.5 ? 3.4 : 0.4;
    windows(color, vec2(a, y - ground), vec2(len, vSize.z - ground - 0.6), px, vec2(2.9, 3.2), vec2(0.56, 0.80), front > 0.5 ? 0.38 : 0.28, warm * 0.8, cool * 0.7);
  } else if (${is("flats")}) {
    // Balconies: a pale edge on every floor in front of wide windows.
    float floors = max(floor((vSize.z - 1.2) / 3.2), 1.0);
    float storey = (vSize.z - 1.2) / floors;
    float inFloor = fract((y - 0.6) / storey) * storey;
    color *= 1.0 - 0.35 * band(inFloor - 1.9, 0.9, px);
    color += wall * (SKYLIGHT * 1.3 + LAMP * wash * 0.4) * band(inFloor - 0.3, 0.32, px) * step(0.6, y);
    windows(color, vec2(a, y - 0.6), vec2(len, vSize.z - 1.2), px, vec2(3.3, 3.2), vec2(0.95, 0.72), 0.36, warm * 0.75, cool * 0.7);
  } else if (${is("offices")}) {
    windows(color, vec2(a, y - 0.8), vec2(len, vSize.z - 1.2), px, vec2(3.4, 3.6), vec2(1.45, 1.05), 0.45, vec3(0.8, 0.62, 0.44), cool * 0.8);
  } else if (${is("works")}) {
    windows(color, vec2(a, y), vec2(len, 5.0), px, vec2(9.0, 5.0), vec2(2.4, 1.9), 0.5, warm * 0.7, cool * 0.7);
  } else if (${is("church")}) {
    color += wall * vec3(1.0, 0.72, 0.42) * 0.9 * exp(-height / 16.0);
    windows(color, vec2(a, y - 2.0), vec2(len, 6.0), px, vec2(3.8, 6.0), vec2(0.55, 2.0), 1.0, warm, warm);
  } else {
    windows(color, vec2(a, y), vec2(len, vSize.z), px, vec2(1.8, vSize.z), vec2(0.72, vSize.z * 0.4), 1.0, warm, warm);
  }
  if (front > 0.5 && vLook.z == 0.0 && (${is("homes")} || ${is("offices")})) {
    // Shop windows at street level.
    float n = max(floor(len / 5.2), 1.0);
    float shop = (a / len + 0.5) * n;
    float r = hash21(vec2(floor(shop), seed * 91.0) + vFace.w * 5.0);
    float glass = box(vec2((fract(shop) - 0.5) * len / n, y - 1.75), vec2(len / n * 0.41, 1.15), px);
    vec3 sign = r < 0.80 ? vec3(1.0, 0.74, 0.45) : r < 0.92 ? vec3(0.55, 0.88, 1.0) : vec3(1.0, 0.42, 0.32);
    color = mix(color, vec3(0.02, 0.03, 0.06), 0.5 * glass);
    color += sign * glass * step(0.48, r) * (0.40 + 0.40 * fract(r * 9.0));
  }`;

const FLAT_ROOF = /* glsl */ `
  vec2 h = 0.5 * vSize.xy;
  vec2 k = vAt.xz;
  float edge = min(h.x - abs(k.x), h.y - abs(k.y));
  float kind = hash11(seed * 13.0);
  vec3 roof = kind < 0.42 ? vec3(0.19, 0.225, 0.33) : kind < 0.66 ? vec3(0.27, 0.265, 0.31) : kind < 0.86 ? vec3(0.25, 0.20, 0.20) : vec3(0.11, 0.21, 0.15);
  roof *= 0.85 + 0.3 * hash11(seed * 29.0);
  // The parapet catches the sky and shades the roof behind it.
  float deep = smoothstep(0.35, 0.5, edge) * (1.0 - smoothstep(0.6, 1.9, edge));
  roof *= 1.0 - 0.42 * deep * step(px, 1.2);
  roof = mix(roof, vec3(0.50, 0.54, 0.66), 0.8 * (1.0 - smoothstep(0.42 - px * 0.5, 0.42 + px * 0.5, edge)));
  // Stair heads and machines, with a little shade.
  if (vSize.x > 9.0 && vSize.y > 7.0) {
    vec2 spot = (vec2(hash11(seed * 3.0), hash11(seed * 5.0)) - 0.5) * (vSize.xy - 6.5);
    vec2 unit = 0.9 + 1.0 * vec2(hash11(seed * 7.0), hash11(seed * 11.0));
    roof *= 1.0 - 0.45 * box(k - spot - 0.7, unit, px);
    roof = mix(roof, vec3(0.42, 0.45, 0.56), box(k - spot, unit, px));
    vec2 vent = (vec2(hash11(seed * 17.0), hash11(seed * 19.0)) - 0.5) * (vSize.xy - 5.0);
    roof = mix(roof, vec3(0.13, 0.15, 0.23), box(k - vent, vec2(1.6, 0.7), px));
  }
  color = roof * (SKYLIGHT * 1.5 + facadeGlow(vWorld, vN) * 0.7);
  float extra = hash11(seed * 37.0);
  if (vLook.z == 0.0 && extra > 0.84 && vSize.y > 9.0 && ${is("homes")}) {
    // Now and then a roof terrace under strings of small lamps, or a pool on a pale deck.
    vec2 t = k - vec2((hash11(seed * 41.0) - 0.5) * (vSize.x - 11.0), 0.0);
    float deck = box(t, vec2(4.2, 3.1), px);
    if (extra > 0.955) {
      color = mix(color, vec3(0.36, 0.33, 0.31) * (SKYLIGHT * 1.5 + LAMP * 0.16), deck);
      float water = box(t, vec2(2.7, 1.35), px);
      color = mix(color, vec3(0.06, 0.40, 0.52) * (0.75 + 0.35 * noise2(t * 2.2)), water);
    } else {
      vec2 bulbs = (fract(t / vec2(1.7, 2.0)) - 0.5) * vec2(1.7, 2.0);
      color = mix(color, vec3(0.30, 0.20, 0.14) * (SKYLIGHT + LAMP * 0.75), deck);
      color += LAMP * 0.75 * deck * box(bulbs, vec2(0.16), px);
    }
  }
  if (${is("offices")}) color += vec3(0.62, 0.80, 1.0) * 0.5 * band(edge - 0.2, 0.2, px) * step(20.0, vSize.z);`;

const GABLE = /* glsl */ `
  float down = abs(vAt.z) / (0.5 * vSize.y);
  vec3 roof = tiles(fract(seed * 5.3)) * (0.88 + 0.24 * hash11(seed * 23.0));
  // Courses of tiles, a pale ridge and a gutter.
  float course = vAt.z / 0.9;
  roof *= mix(0.86 + 0.28 * step(0.5, fract(course)), 1.0, smoothstep(0.3, 0.8, px));
  roof = mix(roof, roof * 1.9 + 0.03, band(vAt.z, 0.28, px));
  roof *= 1.0 - 0.5 * band((1.0 - down) * 0.5 * vSize.y, 0.35, px);
  float dawn = 0.5 + 0.5 * vFace.w;
  color = roof * (SKYLIGHT * (1.15 + 0.6 * dawn) + vec3(0.30, 0.16, 0.15) * dawn * 0.35 + facadeGlow(vWorld, vN));
  if (${is("homes")}) {
    // Dormer windows.
    float n = max(floor(vSize.x / 4.6), 1.0);
    float g = (vAt.x / vSize.x + 0.5) * n;
    float r = hash21(vec2(floor(g), seed * 77.0) + sign(vAt.z));
    float dormer = box(vec2((fract(g) - 0.5) * vSize.x / n, (down - 0.52) * 0.5 * vSize.y), vec2(0.62, 0.55), px);
    color = mix(color, r > 0.66 ? vec3(0.95, 0.58, 0.30) * 0.75 : roof * 0.35 * SKYLIGHT, dormer);
  } else if (${is("hall")}) {
    color += vec3(1.0, 0.66, 0.36) * 0.35;
  }`;

/** Every building of the city in one draw call. */
export function createBuildings(
  part: Part,
  city: City,
  shape: BowlShape,
  shared: SharedUniforms,
): void {
  const chunk = cityGlsl(city.frame, shape.parapet.outer);
  const house = houseShape();
  const { volumes } = city;
  const material = new ShaderMaterial({
    uniforms: { ...shared },
    vertexShader: `${COMMON_VERTEX}${chunk}${VERTEX}`,
    fragmentShader: /* glsl */ `
${COMMON}
${chunk}
const float LAMPS = ${LAMP_SPACING.toFixed(1)};
${FRAGMENT}
void main() {
  float seed = vLook.x;
  vec3 foot = fwidth(vWorld);
  float px = max(foot.x, max(foot.y, foot.z));
  vec3 color;
  if (vFace.x < 0.5) {
    ${WALL}
  } else if (vFace.x < 1.5) {
    ${FLAT_ROOF}
  } else {
    ${GABLE}
  }
  gl_FragColor = vec4(intoNight(color, vWorld.xz), 1.0);
  ${OUTPUT}
}
`,
  });
  instances(
    part,
    { index: house.index, attributes: { position: [3, house.position], aFace: [1, house.face] } },
    {
      count: volumes.length,
      attributes: {
        aFoot: [4, volumes.flatMap((v) => [v.p, v.q, v.w, v.d])],
        aBody: [4, volumes.flatMap((v) => [v.base, v.h, v.ridge, v.seed])],
        aStyle: [
          3,
          volumes.flatMap((v) => [USES.indexOf(v.use), v.fronts, v.along === "p" ? 1 : 0]),
        ],
      },
    },
    material,
  );
}
