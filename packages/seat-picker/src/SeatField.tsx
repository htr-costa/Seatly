"use client";

import type { Venue } from "@seatly/venue-core";
import { useLayoutEffect, useMemo, useRef } from "react";
import { InstancedBufferAttribute, Matrix4, type InstancedMesh } from "three";
import { buildSeatColors, srgbBufferToLinear } from "./seat-colors";

export interface SeatFieldProps {
  venue: Venue;
  availability: Uint8Array;
}

/** Low box: 0.45 m wide, 0.4 m tall, 0.45 m deep. */
const SEAT_SIZE: [number, number, number] = [0.45, 0.4, 0.45];

/**
 * All seats in a single InstancedMesh; matrices are built once per venue.
 * `availability` must be replaced with a new array (not mutated in place) to
 * trigger a color update.
 */
export function SeatField({ venue, availability }: SeatFieldProps) {
  const meshRef = useRef<InstancedMesh>(null);

  const matrices = useMemo(() => {
    const { positions, yaw } = venue.seats;
    const out = new Float32Array(venue.seatCount * 16);
    const m = new Matrix4();
    for (let i = 0; i < venue.seatCount; i++) {
      m.makeRotationY(yaw[i]!);
      m.setPosition(
        positions[i * 3]!,
        positions[i * 3 + 1]! + SEAT_SIZE[1] / 2,
        positions[i * 3 + 2]!,
      );
      m.toArray(out, i * 16);
    }
    return out;
  }, [venue]);

  // The palette is sRGB; instanceColor expects linear working-space values.
  const colors = useMemo(
    () => srgbBufferToLinear(buildSeatColors(availability, venue.seatCount)),
    [availability, venue.seatCount],
  );

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    (mesh.instanceMatrix.array as Float32Array).set(matrices);
    mesh.instanceMatrix.needsUpdate = true;
  }, [matrices]);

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
