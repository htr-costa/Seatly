import { BufferGeometry } from "three";
import { MeshBuilder } from "./sweep";

export type SeatDetail = "far" | "mid" | "near";

const HALF_WIDTH = 0.235;

/**
 * Side profile of the molded shell in the seat's frame (z toward the pitch, y up from the
 * floor), from the front lip of the pan to the top of the backrest.
 */
const PROFILE: ReadonlyArray<readonly [z: number, y: number]> = [
  [0.222, 0.375],
  [0.205, 0.415],
  [0.12, 0.425],
  [-0.02, 0.405],
  [-0.13, 0.405],
  [-0.2, 0.45],
  [-0.235, 0.56],
  [-0.255, 0.7],
  [-0.285, 0.82],
  [-0.305, 0.86],
];

/** Subset of PROFILE used at mid distance. */
const PROFILE_MID = [1, 4, 5, 9].map((i) => PROFILE[i]!);

function shell(
  b: MeshBuilder,
  profile: typeof PROFILE,
  across: number,
  thickness: number,
  curve: number,
): void {
  const normals = profile.map((_, i) => {
    const p = profile[Math.max(0, i - 1)]!;
    const q = profile[Math.min(profile.length - 1, i + 1)]!;
    const dz = q[0] - p[0];
    const dy = q[1] - p[1];
    const l = Math.hypot(dz, dy);
    // Left of the direction of travel: up on the pan, toward the pitch on the backrest.
    return [dy / l, -dz / l] as const;
  });
  const top = profile[profile.length - 1]![1];
  const grid = (side: 1 | -1): number[][] =>
    profile.map(([z, y], i) => {
      const [nz, ny] = normals[i]!;
      const back = Math.max(0, (y - 0.45) / (top - 0.45));
      return Array.from({ length: across + 1 }, (_, k) => {
        const t = (k / across) * 2 - 1;
        // The sides wrap forward around the back and up around the pan; the top corners round.
        const wrap = curve * t * t;
        const narrow = 1 - 0.1 * Math.max(0, back - 0.6) * Math.abs(t);
        const x = t * HALF_WIDTH * narrow;
        const sink = back > 0.8 ? 0.05 * (back - 0.8) * 5 * t * t * t * t : 0;
        const offset = side === 1 ? 0 : -thickness;
        const nx = -2 * curve * t * side * 1.6;
        const l = Math.hypot(nx, 1);
        return b.vertex(
          x,
          y + ny * (wrap + offset) - sink,
          z + nz * (wrap + offset),
          nx / l,
          (ny * side) / l,
          (nz * side) / l,
          t,
          y,
        );
      });
    });
  const front = grid(1);
  const rear = grid(-1);
  for (let i = 0; i < profile.length - 1; i++) {
    for (let k = 0; k < across; k++) {
      const [a, c, d, e] = [
        front[i]![k]!,
        front[i]![k + 1]!,
        front[i + 1]![k]!,
        front[i + 1]![k + 1]!,
      ];
      b.triangle(a, c, d);
      b.triangle(c, e, d);
      const [f, g, h, j] = [rear[i]![k]!, rear[i]![k + 1]!, rear[i + 1]![k]!, rear[i + 1]![k + 1]!];
      b.triangle(f, h, g);
      b.triangle(g, h, j);
    }
  }
  // Close the rim, which is what catches the light on a molded seat.
  const last = profile.length - 1;
  for (let i = 0; i < last; i++) {
    b.hardQuad(front[i]![0]!, front[i + 1]![0]!, rear[i + 1]![0]!, rear[i]![0]!);
    b.hardQuad(
      front[i]![across]!,
      rear[i]![across]!,
      rear[i + 1]![across]!,
      front[i + 1]![across]!,
    );
  }
  for (let k = 0; k < across; k++) {
    b.hardQuad(front[last]![k]!, front[last]![k + 1]!, rear[last]![k + 1]!, rear[last]![k]!);
    b.hardQuad(front[0]![k]!, rear[0]![k]!, rear[0]![k + 1]!, front[0]![k + 1]!);
  }
}

/**
 * One chair, in three levels of detail with the same silhouette: a folded card of 4 triangles
 * for whole stands, a closed shell for the section in focus, and a molded one with its bracket
 * for the seats around the viewer.
 */
export function buildSeatGeometry(detail: SeatDetail): BufferGeometry {
  const b = new MeshBuilder();
  if (detail === "far") {
    // As wide as the seat pitch: a row reads as one band instead of shimmering dots.
    const w = 0.25;
    const quad = (z0: number, y0: number, z1: number, y1: number, nz: number, ny: number) => {
      const i = b.vertex(-w, y0, z0, 0, ny, nz, -1, y0);
      const j = b.vertex(w, y0, z0, 0, ny, nz, 1, y0);
      const k = b.vertex(-w, y1, z1, 0, ny, nz, -1, y1);
      const l = b.vertex(w, y1, z1, 0, ny, nz, 1, y1);
      b.triangle(i, j, k);
      b.triangle(j, l, k);
    };
    quad(0.23, 0.41, -0.19, 0.42, 0, 1);
    quad(-0.2, 0.38, -0.3, 0.86, 0.97, 0.2);
    return b.build();
  }
  if (detail === "mid") {
    shell(b, PROFILE_MID, 2, 0.035, 0.03);
    return b.build();
  }
  shell(b, PROFILE, 6, 0.022, 0.045);
  // Bracket: a beam under the pan bolted to the riser behind.
  b.box([0, 0.3, -0.06], [0.05, 0.07, 0.34]);
  b.box([0, 0, -0.2], [0.06, 0.34, 0.05]);
  return b.build();
}
