"use client";

import { Line } from "@react-three/drei";
import { getSectionPolygon, type Venue } from "@seatly/venue-core";
import { useMemo } from "react";

export interface SectionOutlineProps {
  venue: Venue;
  sectionIndex: number;
}

/** DESIGN.md token --accent-floodlight. */
const OUTLINE_COLOR = "#FFC857";
const LIFT = 0.05;

/** Closed accent line around the hovered section, drawn over the scene. */
export function SectionOutline({ venue, sectionIndex }: SectionOutlineProps) {
  const points = useMemo(() => {
    const polygon = getSectionPolygon(venue, sectionIndex);
    const pts = polygon.map((p) => [p.x, p.y + LIFT, p.z] as [number, number, number]);
    if (pts.length > 0) pts.push(pts[0]!);
    return pts;
  }, [venue, sectionIndex]);
  return (
    <Line
      points={points}
      color={OUTLINE_COLOR}
      lineWidth={3}
      depthTest={false}
      transparent
      renderOrder={10}
    />
  );
}
