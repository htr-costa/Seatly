"use client";

import { CameraControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import type { Venue } from "@seatly/venue-core";
import { useEffect, useMemo, useRef, type ComponentRef } from "react";
import { getCameraLimits } from "./camera";
import { getSectionCamera } from "./camera-focus";
import type { InteractionStore } from "./interaction/store";
import { useInteraction } from "./interaction/use-interaction";

const SMOOTH_TIME = 0.9;

/** Orbit camera that glides to the focused section and back to the overview. */
export function CameraRig({ venue, store }: { venue: Venue; store: InteractionStore }) {
  const limits = useMemo(() => getCameraLimits(venue.config), [venue]);
  const view = useInteraction(store, (s) => s.view);
  const controls = useRef<ComponentRef<typeof CameraControls>>(null);
  const fov = useThree((s) => (s.camera as { fov?: number }).fov ?? 45);
  const sectionIndex = view.kind === "section" ? view.sectionIndex : -1;
  const sectionCamera = useMemo(
    () => (sectionIndex >= 0 ? getSectionCamera(venue, sectionIndex, fov) : null),
    [venue, sectionIndex, fov],
  );
  const first = useRef(true);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const pose = sectionCamera ?? { position: limits.initialPosition, target: limits.target };
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const animate = !first.current && !reduced;
    first.current = false;
    void c.setLookAt(...pose.position, ...pose.target, animate);
  }, [sectionCamera, limits]);

  return (
    <CameraControls
      ref={controls}
      makeDefault
      smoothTime={SMOOTH_TIME}
      draggingSmoothTime={0.12}
      maxPolarAngle={limits.maxPolarAngle}
      minDistance={sectionCamera ? sectionCamera.minDistance : limits.minDistance}
      maxDistance={limits.maxDistance}
    />
  );
}
