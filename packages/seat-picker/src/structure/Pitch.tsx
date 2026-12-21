"use client";

import type { VenueConfig } from "@seatly/venue-core";
import { useMemo } from "react";
import { DoubleSide } from "three";
import { buildPitchLines } from "./geometry";

// A pitch green that stays dark at night, and a warm white for markings (--text-primary).
const PITCH_GREEN = "#1F7A4D";
const LINE_WHITE = "#F2EEE6";

export function Pitch({ config }: { config: VenueConfig }) {
  const { length, width } = config.pitch;
  const lines = useMemo(() => buildPitchLines(config), [config]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[length, width]} />
        <meshStandardMaterial color={PITCH_GREEN} />
      </mesh>
      <mesh geometry={lines}>
        <meshBasicMaterial
          color={LINE_WHITE}
          side={DoubleSide}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
    </group>
  );
}
