import { rowHeight, rowOffset, type Venue } from "@seatly/venue-core";
import type { Vec3 } from "../camera/pose";
import { outlineSamples, type BowlShape } from "../scene/shape";
import type { PickResult } from "./pick-result";

/** The visible chair as a box in the seat's frame: x across, y up from the floor, z to the pitch. */
export const SEAT_BOX = { halfWidth: 0.24, bottom: 0.1, top: 0.88, back: -0.3, front: 0.24 };
/** A touch this close to a seat center (meters, across the ray) still hits it. */
const TOUCH_SLOP = 0.45;
/** Section surfaces float at mid-seat height, so a click on any part of a chair hits them. */
const SURFACE_LIFT = 0.45;

export type Ray = { origin: Vec3; dir: Vec3 };

/** Id of triangles that only block the view. */
const BLOCKER = -1;

/**
 * Picking by ray against the same parameters that generate the venue. It runs on the CPU in
 * microseconds: no off-screen render and no `readPixels`, which stalls the GPU pipeline. It also
 * works without WebGL, so tests can check every seat.
 */
export class VenuePicker {
  /** 9 floats per triangle. */
  private readonly triangles: Float32Array;
  /** Section index per triangle, or BLOCKER. */
  private readonly owners: Int32Array;

  constructor(
    private readonly venue: Venue,
    shape: BowlShape,
  ) {
    const positions: number[] = [];
    const owners: number[] = [];
    const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, owner: number) => {
      positions.push(...a, ...b, ...c, ...b, ...d, ...c);
      owners.push(owner, owner);
    };
    const { outline } = shape;
    const strip = (
      samples: number[],
      profile: Array<[offset: number, y: number]>,
      owner: number,
    ) => {
      const at = (u: number, [offset, y]: [number, number]): Vec3 => {
        const p = outline.point(u, offset);
        return [p.x, y, p.z];
      };
      for (let s = 0; s < samples.length - 1; s++) {
        for (let k = 0; k < profile.length - 1; k++) {
          const [u0, u1] = [samples[s]!, samples[s + 1]!];
          const [p, q] = [profile[k]!, profile[k + 1]!];
          quad(at(u0, p), at(u1, p), at(u0, q), at(u1, q), owner);
        }
      }
    };

    const around = outlineSamples(shape.config, 12);
    venue.sections.forEach((section, index) => {
      const { span } = venue.config.sections[index]!;
      const tier = venue.config.tiers.find((t) => t.id === section.tierId)!;
      const first = section.rows[0]!.index;
      const last = section.rows.at(-1)!.index;
      const half = tier.rowDepth / 2;
      const inside = around.filter((u) => u > span.from && u < span.to);
      strip(
        [span.from, ...inside, span.to],
        [
          [rowOffset(tier, first) - half, rowHeight(tier, first) + SURFACE_LIFT],
          [rowOffset(tier, last) + half, rowHeight(tier, last) + SURFACE_LIFT],
        ],
        index,
      );
    });

    for (const ring of shape.rings) {
      // Front wall and the floor under the seats, so nothing is picked through the stand.
      strip(
        around,
        [
          [ring.front, ring.fasciaBottom],
          [ring.front, ring.bottom - 0.1],
          [ring.back, ring.top - 0.1],
        ],
        BLOCKER,
      );
      if (ring.gap) {
        strip(
          around,
          [
            [ring.gap.front, ring.gap.ceiling],
            [ring.gap.back, ring.gap.ceiling],
            [ring.gap.back, ring.gap.floor],
          ],
          BLOCKER,
        );
      }
    }
    strip(
      around,
      [
        [shape.rings.at(-1)!.back, shape.rings.at(-1)!.top - 0.1],
        [shape.parapet.inner, shape.rings.at(-1)!.top - 0.1],
        [shape.parapet.inner, shape.parapet.y],
        [shape.parapet.outer, shape.parapet.y],
        [shape.parapet.outer, 0],
      ],
      BLOCKER,
    );
    this.triangles = new Float32Array(positions);
    this.owners = new Int32Array(owners);
  }

  /** Nearest surface along the ray; `owner` is a section index or -1 for a wall. */
  surface(ray: Ray): { distance: number; owner: number } | null {
    const { origin: o, dir: d } = ray;
    const v = this.triangles;
    let best = Infinity;
    let owner = BLOCKER;
    // Möller-Trumbore, both sides.
    for (let t = 0; t < this.owners.length; t++) {
      const i = t * 9;
      const ax = v[i]!;
      const ay = v[i + 1]!;
      const az = v[i + 2]!;
      const e1x = v[i + 3]! - ax;
      const e1y = v[i + 4]! - ay;
      const e1z = v[i + 5]! - az;
      const e2x = v[i + 6]! - ax;
      const e2y = v[i + 7]! - ay;
      const e2z = v[i + 8]! - az;
      const px = d[1] * e2z - d[2] * e2y;
      const py = d[2] * e2x - d[0] * e2z;
      const pz = d[0] * e2y - d[1] * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-9) continue;
      const tx = o[0] - ax;
      const ty = o[1] - ay;
      const tz = o[2] - az;
      const a = (tx * px + ty * py + tz * pz) / det;
      if (a < 0 || a > 1) continue;
      const qx = ty * e1z - tz * e1y;
      const qy = tz * e1x - tx * e1z;
      const qz = tx * e1y - ty * e1x;
      const b = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
      if (b < 0 || a + b > 1) continue;
      const distance = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (distance > 1e-4 && distance < best) {
        best = distance;
        owner = this.owners[t]!;
      }
    }
    return Number.isFinite(best) ? { distance: best, owner } : null;
  }

  /** Section under the ray, or `null` for walls and empty space. */
  section(ray: Ray): PickResult {
    const hit = this.surface(ray);
    return hit && hit.owner !== BLOCKER ? { kind: "section", index: hit.owner } : null;
  }

  /**
   * Seat of `sectionIndex` under the ray: the nearest chair it crosses, so a chair in front hides
   * the ones behind. `touch` accepts a near miss. Otherwise the section under the ray, which is
   * `sectionIndex` itself for an aisle or a gap between chairs.
   */
  seat(ray: Ray, sectionIndex: number, touch = false): PickResult {
    const hit = this.surface(ray);
    const blocked = hit && hit.owner === BLOCKER ? hit.distance : Infinity;
    const seat = this.nearestSeat(ray, sectionIndex, touch);
    if (seat && seat.distance < blocked + 0.6) return { kind: "seat", index: seat.index };
    return hit && hit.owner !== BLOCKER ? { kind: "section", index: hit.owner } : null;
  }

  private nearestSeat(
    ray: Ray,
    sectionIndex: number,
    touch: boolean,
  ): { index: number; distance: number } | null {
    const { positions, yaw } = this.venue.seats;
    const { origin: o, dir: d } = ray;
    const section = this.venue.sections[sectionIndex]!;
    let index = -1;
    let best = Infinity;
    let near = -1;
    let nearMiss = TOUCH_SLOP;
    let nearDistance = 0;
    for (let i = section.seatStart; i < section.seatStart + section.seatCount; i++) {
      const rx = o[0] - positions[3 * i]!;
      const ry = o[1] - positions[3 * i + 1]!;
      const rz = o[2] - positions[3 * i + 2]!;
      const s = Math.sin(yaw[i]!);
      const c = Math.cos(yaw[i]!);
      // Into the seat's frame: x across (c, 0, -s), z toward the pitch (s, 0, c).
      const ox = rx * c - rz * s;
      const oz = rx * s + rz * c;
      const dx = d[0] * c - d[2] * s;
      const dz = d[0] * s + d[2] * c;
      const distance = hitBox(ox, ry, oz, dx, d[1], dz);
      if (distance < best) {
        best = distance;
        index = i;
      }
      if (touch) {
        // Distance from the ray to the middle of the chair.
        const cy = ry - 0.5;
        const along = -(rx * d[0] + cy * d[1] + rz * d[2]);
        const miss = Math.hypot(rx + d[0] * along, cy + d[1] * along, rz + d[2] * along);
        if (along > 0 && miss < nearMiss) {
          nearMiss = miss;
          near = i;
          nearDistance = along;
        }
      }
    }
    if (index >= 0) return { index, distance: best };
    return near >= 0 ? { index: near, distance: nearDistance } : null;
  }
}

/** Slab test against SEAT_BOX; Infinity on a miss. */
function hitBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number {
  let near = 0;
  let far = Infinity;
  const slab = (o: number, d: number, min: number, max: number): boolean => {
    if (Math.abs(d) < 1e-12) return o >= min && o <= max;
    const a = (min - o) / d;
    const b = (max - o) / d;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    return near <= far;
  };
  return slab(ox, dx, -SEAT_BOX.halfWidth, SEAT_BOX.halfWidth) &&
    slab(oy, dy, SEAT_BOX.bottom, SEAT_BOX.top) &&
    slab(oz, dz, SEAT_BOX.back, SEAT_BOX.front)
    ? near
    : Infinity;
}
