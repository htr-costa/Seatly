"use client";

import type { Venue } from "@seatly/venue-core";
import { useLayoutEffect, useMemo, useRef } from "react";
import { InstancedBufferAttribute, Matrix4, Quaternion, Vector3, type InstancedMesh } from "three";
import { buildSeatColors, srgbBufferToLinear } from "./seat-colors";

export interface SeatFieldProps {
  venue: Venue;
  availability: Uint8Array;
  /** Selected seat indices; replace the set (do not mutate) to update. */
  selected?: ReadonlySet<number>;
}

/** Low box: 0.45 m wide, 0.4 m tall, 0.45 m deep. */
const SEAT_SIZE: [number, number, number] = [0.45, 0.4, 0.45];
const SELECTED_SCALE = 1.15;
/** Unavailable seats are squatter: a shape cue besides the gray color. */
const UNAVAILABLE_SCALE_Y = 0.6;
const EMPTY_SELECTED: ReadonlySet<number> = new Set();

const matrix = new Matrix4();
const scaleVec = new Vector3();
const posVec = new Vector3();
const quat = new Quaternion();
const yAxis = new Vector3(0, 1, 0);

/** Writes seat `i`'s instance matrix into `out`; the seat base stays on the floor. */
function writeSeatMatrix(
  out: Float32Array,
  venue: Venue,
  i: number,
  unavailable: boolean,
  selected: boolean,
) {
  const { positions, yaw } = venue.seats;
  const sx = selected ? SELECTED_SCALE : 1;
  const sy = unavailable ? UNAVAILABLE_SCALE_Y : sx;
  quat.setFromAxisAngle(yAxis, yaw[i]!);
  posVec.set(
    positions[i * 3]!,
    positions[i * 3 + 1]! + (SEAT_SIZE[1] * sy) / 2,
    positions[i * 3 + 2]!,
  );
  scaleVec.set(sx, sy, sx);
  matrix.compose(posVec, quat, scaleVec).toArray(out, i * 16);
}

/**
 * All seats in a single InstancedMesh. Matrices are rebuilt when the venue or
 * availability changes; a selection change only patches the affected seats.
 * `availability` and `selected` must be replaced with new values (not mutated
 * in place) to trigger an update.
 */
export function SeatField({ venue, availability, selected = EMPTY_SELECTED }: SeatFieldProps) {
  const meshRef = useRef<InstancedMesh>(null);
  const appliedSelected = useRef<ReadonlySet<number>>(EMPTY_SELECTED);

  const matrices = useMemo(() => {
    const out = new Float32Array(venue.seatCount * 16);
    for (let i = 0; i < venue.seatCount; i++) {
      writeSeatMatrix(out, venue, i, availability[i] === 0, false);
    }
    return out;
  }, [venue, availability]);

  // The palette is sRGB; instanceColor expects linear working-space values.
  const colors = useMemo(
    () =>
      srgbBufferToLinear(
        buildSeatColors(availability, venue.seatCount, undefined, {
          selected,
          accessible: venue.seats.accessible,
        }),
      ),
    [availability, venue.seatCount, venue.seats.accessible, selected],
  );

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    (mesh.instanceMatrix.array as Float32Array).set(matrices);
    mesh.instanceMatrix.needsUpdate = true;
    appliedSelected.current = EMPTY_SELECTED;
  }, [matrices]);

  // Patch only the seats whose selection changed; the full buffer is not rebuilt.
  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const array = mesh.instanceMatrix.array as Float32Array;
    for (const i of appliedSelected.current) {
      if (!selected.has(i) && i < venue.seatCount) {
        writeSeatMatrix(array, venue, i, availability[i] === 0, false);
      }
    }
    for (const i of selected) {
      // Unavailable wins over selected: keep the squat shape.
      if (i < venue.seatCount && availability[i] !== 0) {
        writeSeatMatrix(array, venue, i, false, true);
      }
    }
    appliedSelected.current = selected;
    mesh.instanceMatrix.needsUpdate = true;
  }, [matrices, selected, venue, availability]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    if (!mesh.instanceColor || mesh.instanceColor.count !== venue.seatCount) {
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(colors.length), 3);
    }
    (mesh.instanceColor.array as Float32Array).set(colors);
    mesh.instanceColor.needsUpdate = true;
  }, [colors, venue.seatCount]);

  return (
    // Culling is off: the default bounding sphere is the single box at the origin,
    // which would wrongly hide the whole stadium.
    <instancedMesh
      key={venue.seatCount}
      ref={meshRef}
      args={[undefined, undefined, venue.seatCount]}
      frustumCulled={false}
    >
      <boxGeometry args={SEAT_SIZE} />
      <meshStandardMaterial roughness={0.8} metalness={0} />
    </instancedMesh>
  );
}
