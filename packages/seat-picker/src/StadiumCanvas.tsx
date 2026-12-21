"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import type { Venue } from "@seatly/venue-core";
import { useMemo } from "react";
import { getCameraLimits } from "./camera";
import { getQualitySettings, type QualityPreset } from "./quality";
import { SeatField } from "./SeatField";
import { getStadiumExtent } from "./structure/geometry";
import { StadiumScene } from "./StadiumScene";

export interface StadiumCanvasProps {
  venue: Venue;
  availability: Uint8Array;
  quality?: QualityPreset;
}

export function StadiumCanvas({ venue, availability, quality = "high" }: StadiumCanvasProps) {
  const { config } = venue;
  const settings = useMemo(
    () => getQualitySettings(quality, typeof window === "undefined" ? 1 : window.devicePixelRatio),
    [quality],
  );
  const limits = useMemo(() => getCameraLimits(config), [config]);
  const far = limits.maxDistance + getStadiumExtent(config).radius;
  return (
    <Canvas
      dpr={settings.dpr}
      shadows={settings.shadows}
      camera={{ position: limits.initialPosition, fov: 45, near: 1, far }}
    >
      <StadiumScene config={config} quality={settings} />
      <SeatField venue={venue} availability={availability} />
      <OrbitControls
        makeDefault
        target={limits.target}
        enablePan={false}
        enableDamping
        maxPolarAngle={limits.maxPolarAngle}
        minDistance={limits.minDistance}
        maxDistance={limits.maxDistance}
      />
    </Canvas>
  );
}
