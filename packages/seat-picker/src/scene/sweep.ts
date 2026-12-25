import type { Outline } from "@seatly/venue-core";
import { BufferAttribute, BufferGeometry } from "three";

/** Cross-section point: meters outward from the outline, and height. */
export type ProfilePoint = readonly [offset: number, y: number];

export type Point = readonly [x: number, y: number, z: number];

/** Accumulates triangles with position, normal and uv, and builds one indexed geometry. */
export class MeshBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private uvs: number[] = [];
  private index: number[] = [];

  get triangleCount(): number {
    return this.index.length / 3;
  }

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u = 0, v = 0) {
    this.positions.push(x, y, z);
    this.normals.push(nx, ny, nz);
    this.uvs.push(u, v);
    return this.positions.length / 3 - 1;
  }

  triangle(a: number, b: number, c: number): void {
    this.index.push(a, b, c);
  }

  /** Quad over existing vertices, copied so it gets its own flat normal: a hard edge. */
  hardQuad(a: number, b: number, c: number, d: number): void {
    const at = (i: number) => this.positions.slice(3 * i, 3 * i + 3) as [number, number, number];
    const [p, q, r] = [at(a), at(b), at(d)];
    const e = [q[0] - p[0], q[1] - p[1], q[2] - p[2]] as const;
    const f = [r[0] - p[0], r[1] - p[1], r[2] - p[2]] as const;
    const n = [
      e[1] * f[2] - e[2] * f[1],
      e[2] * f[0] - e[0] * f[2],
      e[0] * f[1] - e[1] * f[0],
    ] as const;
    const l = Math.hypot(...n) || 1;
    const copy = (i: number) =>
      this.vertex(...at(i), n[0] / l, n[1] / l, n[2] / l, this.uvs[2 * i]!, this.uvs[2 * i + 1]!);
    const [i, j, k, m] = [copy(a), copy(b), copy(c), copy(d)];
    this.index.push(i, j, k, i, k, m);
  }

  /** Flat quad through four corners in order, turned so that its front looks `toward` a direction. */
  quad(
    corners: readonly [Point, Point, Point, Point],
    uvs: ReadonlyArray<readonly [number, number]>,
    toward: Point,
  ): this {
    const [p, q, , s] = corners;
    const e = [q[0] - p[0], q[1] - p[1], q[2] - p[2]] as const;
    const f = [s[0] - p[0], s[1] - p[1], s[2] - p[2]] as const;
    const n = [
      e[1] * f[2] - e[2] * f[1],
      e[2] * f[0] - e[0] * f[2],
      e[0] * f[1] - e[1] * f[0],
    ] as const;
    const away = n[0] * toward[0] + n[1] * toward[1] + n[2] * toward[2] < 0;
    const l = (Math.hypot(...n) || 1) * (away ? -1 : 1);
    const [a, b, c, d] = corners.map((v, i) =>
      this.vertex(...v, n[0] / l, n[1] / l, n[2] / l, uvs[i]![0], uvs[i]![1]),
    ) as [number, number, number, number];
    if (away) this.index.push(a, c, b, a, d, c);
    else this.index.push(a, b, c, a, c, d);
    return this;
  }

  /**
   * Sweeps a profile along the outline over `samples` of the perimeter parameter. Seen from the
   * inside, the front faces are the ones the profile leaves on its left: walk inner to outer for
   * floors, upward for walls facing the pitch, and the reverse for ceilings and outer walls.
   * uv.x is the arc length (meters) at `arcOffset`, or at each segment's own offset; uv.y is the
   * distance along the profile (meters).
   */
  sweep(
    outline: Outline,
    samples: readonly number[],
    profile: readonly ProfilePoint[],
    arcOffset?: number,
  ): this {
    let v = 0;
    for (let k = 0; k < profile.length - 1; k++) {
      const [oa, ya] = profile[k]!;
      const [ob, yb] = profile[k + 1]!;
      const length = Math.hypot(ob - oa, yb - ya);
      if (length === 0) continue;
      const out = -(yb - ya) / length;
      const up = (ob - oa) / length;
      const middle = (oa + ob) / 2;
      let previous: [number, number] | null = null;
      for (const u of samples) {
        const a = outline.point(u, oa);
        const b = outline.point(u, ob);
        const n = outline.normal(u);
        const arc = outline.arcLength(0, u, arcOffset ?? middle);
        const i = this.vertex(a.x, ya, a.z, n.x * out, up, n.z * out, arc, v);
        const j = this.vertex(b.x, yb, b.z, n.x * out, up, n.z * out, arc, v + length);
        if (previous) {
          const [pi, pj] = previous;
          this.index.push(pi, i, pj, i, j, pj);
        }
        previous = [i, j];
      }
      v += length;
    }
    return this;
  }

  /**
   * Box with outward faces. `axes` are the unit x and z directions of its base and `center` the
   * middle of the bottom face. uv spans each face in meters.
   */
  box(
    center: readonly [number, number, number],
    size: readonly [number, number, number],
    yaw = 0,
  ): this {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const [w, h, d] = size;
    const at = (x: number, y: number, z: number): [number, number, number] => [
      center[0] + x * c + z * s,
      center[1] + y,
      center[2] - x * s + z * c,
    ];
    const face = (corners: Array<[number, number, number]>, n: [number, number, number]) => {
      const nx = n[0] * c + n[2] * s;
      const nz = -n[0] * s + n[2] * c;
      const fw = Math.hypot(...corners[1]!.map((v, i) => v - corners[0]![i]!));
      const fh = Math.hypot(...corners[3]!.map((v, i) => v - corners[0]![i]!));
      const uv = [
        [0, 0],
        [fw, 0],
        [fw, fh],
        [0, fh],
      ];
      const ids = corners.map((p, i) =>
        this.vertex(...at(...p), nx, n[1], nz, uv[i]![0], uv[i]![1]),
      );
      this.index.push(ids[0]!, ids[1]!, ids[2]!, ids[0]!, ids[2]!, ids[3]!);
    };
    const x = w / 2;
    const z = d / 2;
    face(
      [
        [-x, 0, z],
        [x, 0, z],
        [x, h, z],
        [-x, h, z],
      ],
      [0, 0, 1],
    );
    face(
      [
        [x, 0, -z],
        [-x, 0, -z],
        [-x, h, -z],
        [x, h, -z],
      ],
      [0, 0, -1],
    );
    face(
      [
        [x, 0, z],
        [x, 0, -z],
        [x, h, -z],
        [x, h, z],
      ],
      [1, 0, 0],
    );
    face(
      [
        [-x, 0, -z],
        [-x, 0, z],
        [-x, h, z],
        [-x, h, -z],
      ],
      [-1, 0, 0],
    );
    face(
      [
        [-x, h, z],
        [x, h, z],
        [x, h, -z],
        [-x, h, -z],
      ],
      [0, 1, 0],
    );
    face(
      [
        [-x, 0, -z],
        [x, 0, -z],
        [x, 0, z],
        [-x, 0, z],
      ],
      [0, -1, 0],
    );
    return this;
  }

  /** Square bar between two points. */
  bar(
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    thickness: number,
  ): this {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const length = Math.hypot(...d);
    if (length === 0) return this;
    const f = [d[0] / length, d[1] / length, d[2] / length] as const;
    const helper = Math.abs(f[1]) > 0.9 ? ([1, 0, 0] as const) : ([0, 1, 0] as const);
    const cross = (
      p: readonly [number, number, number],
      q: readonly [number, number, number],
    ): [number, number, number] => [
      p[1] * q[2] - p[2] * q[1],
      p[2] * q[0] - p[0] * q[2],
      p[0] * q[1] - p[1] * q[0],
    ];
    const r = cross(helper, f);
    const rl = Math.hypot(...r);
    const right = [r[0] / rl, r[1] / rl, r[2] / rl] as const;
    const up = cross(f, right);
    const h = thickness / 2;
    const sides = [
      [right, up],
      [up, right.map((v) => -v) as [number, number, number]],
      [
        right.map((v) => -v) as [number, number, number],
        up.map((v) => -v) as [number, number, number],
      ],
      [up.map((v) => -v) as [number, number, number], right],
    ] as const;
    for (const [n, t] of sides) {
      const corner = (p: readonly [number, number, number], side: number, v: number, u: number) =>
        this.vertex(
          p[0] + (n[0] + t[0] * side) * h,
          p[1] + (n[1] + t[1] * side) * h,
          p[2] + (n[2] + t[2] * side) * h,
          n[0],
          n[1],
          n[2],
          u,
          v,
        );
      const i0 = corner(a, -1, 0, 0);
      const i1 = corner(a, 1, thickness, 0);
      const i2 = corner(b, 1, thickness, length);
      const i3 = corner(b, -1, 0, length);
      this.index.push(i0, i1, i2, i0, i2, i3);
    }
    return this;
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.positions), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(this.normals), 3));
    g.setAttribute("uv", new BufferAttribute(new Float32Array(this.uvs), 2));
    const Index = this.positions.length / 3 > 65535 ? Uint32Array : Uint16Array;
    g.setIndex(new BufferAttribute(new Index(this.index), 1));
    return g;
  }
}
