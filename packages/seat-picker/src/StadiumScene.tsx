"use client";

import type { VenueConfig } from "@seatly/venue-core";
import { NightLighting } from "./NightLighting";
import type { QualitySettings } from "./quality";
import { Floodlights } from "./structure/Floodlights";
import { Pitch } from "./structure/Pitch";
import { StadiumStructure } from "./structure/StadiumStructure";

export interface StadiumSceneProps {
  config: VenueConfig;
  quality: QualitySettings;
}

/** Static stadium content (lighting, pitch, structure, floodlights); no seats, no controls. */
export function StadiumScene({ config, quality }: StadiumSceneProps) {
  return (
    <>
      <NightLighting config={config} quality={quality} />
      <Pitch config={config} />
      <StadiumStructure config={config} />
      <Floodlights config={config} />
    </>
  );
}
