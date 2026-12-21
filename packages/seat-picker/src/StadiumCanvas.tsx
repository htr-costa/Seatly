"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import type { Venue } from "@seatly/venue-core";
import { useMemo } from "react";
import { SeatField } from "./SeatField";
import { Floodlights } from "./structure/Floodlights";
import { Pitch } from "./structure/Pitch";
import { StadiumStructure } from "./structure/StadiumStructure";

export interface StadiumCanvasProps {
  venue: Venue;
  availability: Uint8Array;
  quality?: "high" | "medium" | "low";
}

// DESIGN.md token: --bg-night.
const BG_NIGHT = "#0B0F1A";

// Temporary framing: reach of the stands from the origin; replaced by getCameraLimits later.
function stadiumRadius(venue: Venue): number {
  const { length, width } = venue.config.pitch;
  const p = venue.seats.positions;
  let reach = Math.max(length, width) / 2;
  for (let i = 0; i < venue.seatCount; i++) {
    reach = Math.max(reach, Math.abs(p[i * 3]!), Math.abs(p[i * 3 + 2]!));
  }
  return reach;
}

export function StadiumCanvas({ venue, availability, quality = "high" }: StadiumCanvasProps) {
  const reach = useMemo(() => stadiumRadius(venue), [venue]);
  const dpr = quality === "low" ? 1 : 2;
  return (
    <Canvas
      dpr={[1, dpr]}
      camera={{ position: [0, reach * 1.1, reach * 1.5], fov: 45, near: 1, far: reach * 10 }}
    >
      <color attach="background" args={[BG_NIGHT]} />
      {/* Temporary fill; the night lighting task replaces it. */}
      <hemisphereLight args={["#A9B1C3", "#1B2335", 0.6]} />
      <ambientLight intensity={0.8} />
      <directionalLight position={[40, 80, 30]} intensity={1.2} />
      <Pitch config={venue.config} />
      <StadiumStructure config={venue.config} />
      <Floodlights config={venue.config} />
      <SeatField venue={venue} availability={availability} />
      <OrbitControls
        enablePan={false}
        maxPolarAngle={Math.PI / 2 - 0.05}
        minDistance={30}
        maxDistance={reach * 4}
      />
    </Canvas>
  );
}
