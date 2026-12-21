"use client";

import { CameraControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import type { Venue } from "@seatly/venue-core";
import { useEffect, useMemo, useRef, type ComponentRef } from "react";
import { getCameraLimits } from "./camera";
import { MOUSE_BUTTONS, TOUCHES } from "./controls-config";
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
  const aspect = useThree((s) => s.size.width / Math.max(s.size.height, 1));
  const sectionIndex = view.kind === "section" ? view.sectionIndex : -1;
  const sectionCamera = useMemo(
    () => (sectionIndex >= 0 ? getSectionCamera(venue, sectionIndex, fov, aspect) : null),
    [venue, sectionIndex, fov, aspect],
  );
  const first = useRef(true);
  const shownSection = useRef(-2);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const pose = sectionCamera ?? { position: limits.initialPosition, target: limits.target };
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // A pure aspect change while zoomed re-frames instantly instead of re-animating.
    const viewChanged = shownSection.current !== sectionIndex;
    shownSection.current = sectionIndex;
    const animate = !first.current && !reduced && viewChanged;
    first.current = false;
    void c.setLookAt(...pose.position, ...pose.target, animate);
  }, [sectionCamera, sectionIndex, limits]);

  return (
    <CameraControls
      ref={controls}
      makeDefault
      smoothTime={SMOOTH_TIME}
      draggingSmoothTime={0.12}
      mouseButtons={MOUSE_BUTTONS}
      touches={TOUCHES}
      maxPolarAngle={limits.maxPolarAngle}
      minDistance={sectionCamera ? sectionCamera.minDistance : limits.minDistance}
      maxDistance={limits.maxDistance}
    />
  );
}
