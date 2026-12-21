"use client";

import { Bloom, EffectComposer, ToneMapping } from "@react-three/postprocessing";
import type { VenueConfig } from "@seatly/venue-core";
import { ToneMappingMode } from "postprocessing";
import { useMemo } from "react";
import type { QualitySettings } from "./quality";
import { getFloodlightPositions } from "./structure/geometry";
import { composerBackground } from "./tone-map";

// DESIGN.md tokens: --bg-night, a warm white for the spotlights, a cool ambient tint.
export const BG_NIGHT = "#0B0F1A";
const FLOODLIGHT_COLOR = "#FFF1DC";
const AMBIENT_COLOR = "#7C89B0";
const AMBIENT_INTENSITY = 0.3;
const SPOT_INTENSITY = 30000;
const SPOT_ANGLE = 0.75;
const SPOT_PENUMBRA = 0.9;
/** Only the emissive lamp panels (HDR, above 1) exceed this (seats lit by the spotlights can peak above 1) and glow. */
const BLOOM_THRESHOLD = 1.5;
const BLOOM_SMOOTHING = 0.2;

export interface NightLightingProps {
  config: VenueConfig;
  quality: QualitySettings;
}

/** Night background, low ambient fill, four warm floodlights and optional bloom. */
export function NightLighting({ config, quality }: NightLightingProps) {
  const positions = useMemo(() => getFloodlightPositions(config), [config]);
  // The composer tone maps the clear color too; compensate so every preset shows BG_NIGHT.
  const background = useMemo(
    () => (quality.bloom ? composerBackground(BG_NIGHT) : null),
    [quality.bloom],
  );
  return (
    <>
      <color attach="background" args={background ?? [BG_NIGHT]} />
      <ambientLight color={AMBIENT_COLOR} intensity={AMBIENT_INTENSITY} />
      {positions.map(([x, y, z]) => (
        <spotLight
          key={`${x},${z}`}
          position={[x, y, z]}
          color={FLOODLIGHT_COLOR}
          intensity={SPOT_INTENSITY}
          angle={SPOT_ANGLE}
          penumbra={SPOT_PENUMBRA}
          decay={2}
          castShadow={quality.shadows}
        />
      ))}
      {quality.bloom && (
        <EffectComposer multisampling={0}>
          <Bloom
            intensity={quality.bloomIntensity}
            luminanceThreshold={BLOOM_THRESHOLD}
            luminanceSmoothing={BLOOM_SMOOTHING}
            mipmapBlur
          />
          {/* The composer disables the renderer tone mapping, so re-apply ACES last to match `low`. */}
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      )}
    </>
  );
}
