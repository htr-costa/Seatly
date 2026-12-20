import type { Vec2 } from "./types";

export type Outline = {
  /** Length of the closed curve parallel to the outline, `offset` meters outward. */
  perimeter(offset: number): number;
  /** Point on the curve `offset` meters outward at parameter `u` in [0, 1]. */
  point(u: number, offset: number): Vec2;
  /** Unit outward normal at parameter `u`. Independent of the offset. */
  normal(u: number): Vec2;
  /** Arc length of the curve at `offset` between parameters `u0` and `u1`. */
  arcLength(u0: number, u1: number, offset: number): number;
  /** Inverse of the cumulative arc length from `u = 0` at `offset`. */
  paramAtArc(s: number, offset: number): number;
};

type Piece = {
  kind: "straight" | "corner";
  /** Offset-0 arc length of the piece. */
  length: number;
  /** Parameter range, proportional to offset-0 arc length. */
  u0: number;
  u1: number;
  /** Straight: start point at offset 0 and unit direction. Corner: arc center and start angle. */
  origin: Vec2;
  dir: Vec2;
  startAngle: number;
  normalAtStart: Vec2;
};

const HALF_PI = Math.PI / 2;

function clamp01(u: number): number {
  return Math.min(1, Math.max(0, u));
}

export function createOutline(params: {
  length: number;
  width: number;
  cornerRadius: number;
}): Outline {
  const { length, width, cornerRadius: r } = params;
  if (!(r > 0)) {
    throw new RangeError(`cornerRadius must be greater than 0 (got ${r})`);
  }
  if (!(length > 0) || !(width > 0) || 2 * r > Math.min(length, width)) {
    throw new RangeError(
      `cornerRadius ${r} exceeds half the smaller side of a ${length} x ${width} outline`,
    );
  }
  const hx = length / 2;
  const hz = width / 2;
  const sx = length - 2 * r; // straight length along x
  const sz = width - 2 * r; // straight length along z

  type Spec = { kind: "straight" | "corner"; len: number; origin: Vec2; dir: Vec2; angle: number };
  const straight = (len: number, origin: Vec2, dir: Vec2): Spec => ({
    kind: "straight",
    len,
    origin,
    dir,
    angle: 0,
  });
  const corner = (center: Vec2, angle: number): Spec => ({
    kind: "corner",
    len: r * HALF_PI,
    origin: center,
    dir: { x: 0, z: 0 },
    angle,
  });
  // Counter-clockwise from the east midpoint (+x), seen from above.
  const specs: Spec[] = [
    straight(sz / 2, { x: hx, z: 0 }, { x: 0, z: 1 }),
    corner({ x: hx - r, z: hz - r }, 0),
    straight(sx, { x: hx - r, z: hz }, { x: -1, z: 0 }),
    corner({ x: -hx + r, z: hz - r }, HALF_PI),
    straight(sz, { x: -hx, z: hz - r }, { x: 0, z: -1 }),
    corner({ x: -hx + r, z: -hz + r }, Math.PI),
    straight(sx, { x: -hx + r, z: -hz }, { x: 1, z: 0 }),
    corner({ x: hx - r, z: -hz + r }, Math.PI + HALF_PI),
    straight(sz / 2, { x: hx, z: -hz + r }, { x: 0, z: 1 }),
  ];

  const total = specs.reduce((sum, p) => sum + p.len, 0);
  const pieces: Piece[] = [];
  let acc = 0;
  for (const spec of specs) {
    const u0 = acc / total;
    acc += spec.len;
    const u1 = acc / total;
    const normalAtStart: Vec2 =
      spec.kind === "corner"
        ? { x: Math.cos(spec.angle), z: Math.sin(spec.angle) }
        : { x: spec.dir.z, z: -spec.dir.x };
    pieces.push({
      kind: spec.kind,
      length: spec.len,
      u0,
      u1,
      origin: spec.origin,
      dir: spec.dir,
      startAngle: spec.angle,
      normalAtStart,
    });
  }
  pieces[pieces.length - 1] = { ...pieces[pieces.length - 1]!, u1: 1 };

  /** Arc length of a whole piece at the given offset. */
  const pieceArc = (p: Piece, offset: number): number =>
    p.kind === "straight" ? p.length : (r + offset) * HALF_PI;

  const perimeter = (offset: number): number =>
    pieces.reduce((sum, p) => sum + pieceArc(p, offset), 0);

  /** Index of the piece containing `u` (zero-width pieces are skipped). */
  const pieceAt = (u: number): Piece => {
    for (const p of pieces) {
      if (u < p.u1 && p.u1 > p.u0) return p;
    }
    return pieces[pieces.length - 1]!;
  };

  const localT = (p: Piece, u: number): number =>
    p.u1 > p.u0 ? Math.min(1, Math.max(0, (u - p.u0) / (p.u1 - p.u0))) : 0;

  const normal = (uRaw: number): Vec2 => {
    const u = clamp01(uRaw);
    const p = pieceAt(u);
    if (p.kind === "straight") return p.normalAtStart;
    const a = p.startAngle + localT(p, u) * HALF_PI;
    return { x: Math.cos(a), z: Math.sin(a) };
  };

  const point = (uRaw: number, offset: number): Vec2 => {
    const u = clamp01(uRaw);
    const p = pieceAt(u);
    const t = localT(p, u);
    if (p.kind === "straight") {
      const along = t * p.length;
      const n = p.normalAtStart;
      return {
        x: p.origin.x + p.dir.x * along + n.x * offset,
        z: p.origin.z + p.dir.z * along + n.z * offset,
      };
    }
    const a = p.startAngle + t * HALF_PI;
    const rr = r + offset;
    return { x: p.origin.x + rr * Math.cos(a), z: p.origin.z + rr * Math.sin(a) };
  };

  /** Cumulative arc length from u = 0 to u at the given offset. */
  const cumulative = (uRaw: number, offset: number): number => {
    const u = clamp01(uRaw);
    let sum = 0;
    for (const p of pieces) {
      if (p.u1 <= u) {
        sum += pieceArc(p, offset);
      } else {
        if (u > p.u0) sum += localT(p, u) * pieceArc(p, offset);
        break;
      }
    }
    return sum;
  };

  const arcLength = (u0: number, u1: number, offset: number): number =>
    cumulative(u1, offset) - cumulative(u0, offset);

  const paramAtArc = (s: number, offset: number): number => {
    const target = Math.min(perimeter(offset), Math.max(0, s));
    let start = 0;
    for (const p of pieces) {
      const arc = pieceArc(p, offset);
      if (arc > 0 && target <= start + arc) {
        return p.u0 + ((target - start) / arc) * (p.u1 - p.u0);
      }
      start += arc;
    }
    return 1;
  };

  return { perimeter, point, normal, arcLength, paramAtArc };
}
