"use client";

import type { Venue } from "@seatly/venue-core";
import { useLayoutEffect, useRef } from "react";
import { BackSide, Matrix4, Quaternion, Vector3, type InstancedMesh } from "three";
import { MAX_SELECTED_SEATS } from "./interaction/store";

export interface SelectionOutlineProps {
  venue: Venue;
  selected: readonly number[];
}

/** Seat box (see SeatField) scaled by the selected scale, then outlined ~1.3x. */
const SEAT_SIZE: [number, number, number] = [0.45, 0.4, 0.45];
const OUTLINE_SCALE = 1.3;
/** DESIGN.md token --seat-outline. */
const OUTLINE_COLOR = "#E6F0FF";

const matrix = new Matrix4();
const pos = new Vector3();
const scale = new Vector3(OUTLINE_SCALE, OUTLINE_SCALE, OUTLINE_SCALE);
const quat = new Quaternion();
const yAxis = new Vector3(0, 1, 0);

/**
 * Inverted-hull outline for selected seats: a second InstancedMesh with a
 * back-faced, slightly larger box in the `--seat-outline` color. The state is
 * thus not conveyed by color alone.
 */
export function SelectionOutline({ venue, selected }: SelectionOutlineProps) {
  const meshRef = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const { positions, yaw } = venue.seats;
    const count = Math.min(selected.length, MAX_SELECTED_SEATS);
    for (let n = 0; n < count; n++) {
      const i = selected[n]!;
      quat.setFromAxisAngle(yAxis, yaw[i]!);
      pos.set(
        positions[i * 3]!,
        positions[i * 3 + 1]! + (SEAT_SIZE[1] * OUTLINE_SCALE) / 2,
        positions[i * 3 + 2]!,
      );
      matrix.compose(pos, quat, scale).toArray(mesh.instanceMatrix.array, n * 16);
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  }, [venue, selected]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, MAX_SELECTED_SEATS]}
      frustumCulled={false}
    >
      <boxGeometry args={SEAT_SIZE} />
      <meshBasicMaterial color={OUTLINE_COLOR} side={BackSide} toneMapped={false} />
    </instancedMesh>
  );
}
