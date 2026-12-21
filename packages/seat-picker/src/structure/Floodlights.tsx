"use client";

import type { VenueConfig } from "@seatly/venue-core";
import { useMemo } from "react";
import { getFloodlightPositions } from "./geometry";

const STEEL = "#2A3550"; // --border
const LAMP = "#FFC857"; // --accent-floodlight
const PYLON_WIDTH = 1.2;
const PANEL: [number, number, number] = [9, 5, 0.6];

/** Four pylons with an emissive lamp panel facing the pitch. The matching spotlights live in NightLighting. */
export function Floodlights({ config }: { config: VenueConfig }) {
  const positions = useMemo(() => getFloodlightPositions(config), [config]);
  return (
    <group>
      {positions.map(([x, y, z]) => (
        <group key={`${x},${z}`}>
          <mesh position={[x, y / 2, z]}>
            <boxGeometry args={[PYLON_WIDTH, y, PYLON_WIDTH]} />
            <meshStandardMaterial color={STEEL} roughness={0.6} metalness={0.4} />
          </mesh>
          <mesh position={[x, y, z]} rotation={[0, Math.atan2(-x, -z), 0]}>
            <boxGeometry args={PANEL} />
            <meshStandardMaterial
              color={LAMP}
              emissive={LAMP}
              emissiveIntensity={4}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
