"use client";

import type { VenueConfig } from "@seatly/venue-core";
import { useMemo } from "react";
import { DoubleSide } from "three";
import { OCCLUDER_MASK } from "../picking/occluder";
import { buildBowlShellGeometry, buildRoofGeometry } from "./geometry";

// DESIGN.md tokens: --border for concrete, --surface-2 for the roof (lighter so they read on --bg-night).
const CONCRETE = "#2A3550";
const ROOF = "#1B2335";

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
        <mesh key={s.id} geometry={s.geometry} layers-mask={OCCLUDER_MASK}>
          <meshStandardMaterial color={CONCRETE} roughness={0.95} side={DoubleSide} />
        </mesh>
      ))}
      <mesh geometry={roof} layers-mask={OCCLUDER_MASK}>
        <meshStandardMaterial color={ROOF} roughness={0.8} metalness={0} side={DoubleSide} />
      </mesh>
    </group>
  );
}
