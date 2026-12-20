"use client";

import type { VenueConfig } from "@seatly/venue-core";
import { useMemo } from "react";
import { DoubleSide } from "three";
import { buildBowlShellGeometry, buildRoofGeometry } from "./geometry";

// DESIGN.md night palette: --surface-2 for concrete, --surface-1 for the roof.
const CONCRETE = "#1B2335";
const ROOF = "#121826";

/** Concrete bowl under each tier plus the roof ring. Geometry is built once per config. */
export function StadiumStructure({ config }: { config: VenueConfig }) {
  const shells = useMemo(
    () => config.tiers.map((t) => ({ id: t.id, geometry: buildBowlShellGeometry(config, t.id) })),
    [config],
  );
  const roof = useMemo(() => buildRoofGeometry(config), [config]);
  return (
    <group>
      {shells.map((s) => (
        <mesh key={s.id} geometry={s.geometry}>
          <meshStandardMaterial color={CONCRETE} roughness={0.95} side={DoubleSide} />
        </mesh>
      ))}
      <mesh geometry={roof}>
        <meshStandardMaterial color={ROOF} roughness={0.7} metalness={0.2} side={DoubleSide} />
      </mesh>
    </group>
  );
}
