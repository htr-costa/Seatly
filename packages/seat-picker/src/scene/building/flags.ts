import { Color, DoubleSide, ShaderMaterial } from "three";
import { COMMON, COMMON_VERTEX, OUTPUT, type SharedUniforms } from "../glsl";
import type { Part } from "../part";
import type { BowlShape } from "../shape";
import { MeshBuilder, type Point } from "../sweep";
import { FLAG_ASIDE, frameAt, type BuildingPlan } from "./plan";
import { flagPlaces, FLAGS } from "./structure";

const FLAG = { width: 2.6, height: 7.5, rows: 6, columns: 3 };
const FALLBACK = ["#ffb066", "#ff5d45", "#8c2c45", "#46557d"];

/** Tall flags beside the way to the main entrance, in the colors of the sunrise. */
export function createFlags(
  part: Part,
  shape: BowlShape,
  plan: BuildingPlan,
  shared: SharedUniforms,
): void {
  if (!plan.main) return;
  const at = frameAt(shape, plan.main.u);
  const n = shape.outline.normal(plan.main.u);
  const out: Point = [n.x, 0, n.z];
  const sunrise = shape.config.presentation?.sunrise;
  const colors = sunrise ? [sunrise.disc, ...sunrise.glow.map((g) => g.color)] : FALLBACK;
  const b = new MeshBuilder();
  const { width, height, rows, columns } = FLAG;
  flagPlaces(shape).forEach(({ side, offset }, i) => {
    const corner = (x: number, y: number): Point =>
      at(side * (FLAG_ASIDE + 0.15 + x * width), offset, FLAGS.pole - 0.3 - (1 - y) * height);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        const [x0, x1] = [c / columns, (c + 1) / columns];
        const [y0, y1] = [r / rows, (r + 1) / rows];
        b.quad(
          [corner(x0, y0), corner(x1, y0), corner(x1, y1), corner(x0, y1)],
          [
            [2 * i + x0, y0],
            [2 * i + x1, y0],
            [2 * i + x1, y1],
            [2 * i + x0, y1],
          ],
          out,
        );
      }
    }
  });
  const material = new ShaderMaterial({
    uniforms: {
      ...shared,
      uColors: { value: Array.from({ length: 4 }, (_, i) => new Color(colors[i % colors.length])) },
    },
    side: DoubleSide,
    vertexShader: /* glsl */ `
${COMMON_VERTEX}
varying vec2 vFlag;
varying float vFold;
void main() {
  float flag = floor(uv.x * 0.5);
  vFlag = vec2(uv.x, uv.y);
  float away = uv.x - 2.0 * flag;
  float swing = away * 3.4 - uTraffic * 2.6 + flag * 1.7 + uv.y * 1.3;
  vFold = cos(swing) * away;
  vec3 p = position + normal * sin(swing) * away * 0.5;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`,
    fragmentShader: /* glsl */ `
${COMMON}
uniform vec3 uColors[4];
varying vec2 vFlag;
varying float vFold;
void main() {
  float flag = floor(vFlag.x * 0.5);
  vec2 p = vec2((vFlag.x - 2.0 * flag - 0.5) * ${width.toFixed(2)}, (vFlag.y - 0.42) * ${height.toFixed(2)});
  int k = int(mod(flag, ${FLAGS.count.toFixed(1)}));
  vec3 cloth = uColors[k > 3 ? 3 : k];
  // The half sun of the house, in the color of the paper.
  float sun = (1.0 - smoothstep(0.78, 0.86, length(p))) * step(0.0, p.y);
  sun = max(sun, step(abs(p.x), 0.82) * step(-0.42, p.y) * step(p.y, -0.24));
  cloth = mix(cloth, ${"vec3(0.70, 0.88, 0.92)"}, sun);
  gl_FragColor = vec4(cloth * (0.74 + 0.22 * vFold), 1.0);
  ${OUTPUT}
}
`,
  });
  part.add(b.build(), material).frustumCulled = false;
}
