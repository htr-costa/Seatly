"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import type { Venue } from "@seatly/venue-core";

export interface StadiumCanvasProps {
  venue: Venue;
  availability: Uint8Array;
  quality?: "high" | "medium" | "low";
}

// DESIGN.md tokens: --bg-night and a pitch green that stays dark at night.
const BG_NIGHT = "#0B0F1A";
const PITCH_GREEN = "#1F7A4D";

// `availability` is intentionally unused until the seat-instancing task.
export function StadiumCanvas({ venue, quality = "high" }: StadiumCanvasProps) {
  const { length, width } = venue.config.pitch;
  const dpr = quality === "low" ? 1 : 2;
  return (
    <Canvas dpr={[1, dpr]} camera={{ position: [0, 90, 120], fov: 45, near: 1, far: 1000 }}>
      <color attach="background" args={[BG_NIGHT]} />
      <ambientLight intensity={0.8} />
      <directionalLight position={[40, 80, 30]} intensity={1.2} />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[length, width]} />
        <meshStandardMaterial color={PITCH_GREEN} />
      </mesh>
      <OrbitControls
        enablePan={false}
        maxPolarAngle={Math.PI / 2 - 0.05}
        minDistance={30}
        maxDistance={300}
      />
    </Canvas>
  );
}
