import { getSectionFocus, type Venue } from "@seatly/venue-core";
import { outlineSamples, type BowlShape } from "../scene/shape";
import { clamp, DEG, forwardOf, lerp, lookAngles, type CameraPose, type Vec3 } from "./pose";

/** User adjustments on top of a view's starting pose. All zeros (zoom 1) is the start. */
export type OverviewOrbit = { azimuth: number; elevation: number; zoom: number };
export type SectionPan = { x: number; y: number; zoom: number };
export type SeatLook = { yaw: number; pitch: number; fov: number };

export const OVERVIEW_FOV = 32;
export const SECTION_FOV = 40;
export const SEAT_FOV = 60;

const OVERVIEW_ELEVATION = 47 * DEG;
/** The sun is at the top of a wide screen, and the name on the near wall can be read. */
const OVERVIEW_AZIMUTH_WIDE = 28 * DEG;
/** On a tall screen the pitch points up the screen, which fills it best. */
const OVERVIEW_AZIMUTH_TALL = 66 * DEG;

export const OVERVIEW_LIMITS = {
  elevation: [24 * DEG, 82 * DEG],
  zoom: [0.62, 1.25],
} as const;
export const SECTION_ZOOM = [0.3, 1.35] as const;
/** How far below the middle of the section the camera aims, as a share of the view height. */
const SECTION_DROP = 0.07;
export const SEAT_LIMITS = {
  yaw: 125 * DEG,
  pitch: [-55 * DEG, 48 * DEG],
  fov: [28, 72],
} as const;

/** Eye height of a seated person above the floor of the row, meters. */
export const EYE_HEIGHT = 1.2;

/** 0 on wide canvases, 1 on phone-like portrait ones. */
const tallness = (aspect: number) => clamp((1.15 - aspect) / 0.5, 0, 1);

/** Points the overview must keep on screen: the roof line and the foot of the building. */
export function overviewAnchors(shape: BowlShape): Vec3[] {
  const out: Vec3[] = [];
  for (const u of outlineSamples(shape.config, 4)) {
    const top = shape.outline.point(u, shape.parapet.outer);
    const foot = shape.outline.point(u, shape.parapet.outer + 9);
    out.push([top.x, shape.parapet.y, top.z], [foot.x, 0, foot.z]);
  }
  return out;
}

/** The whole stadium from above, on a diagonal. The distance fits it to the canvas. */
export function overviewPose(shape: BowlShape, aspect: number, orbit: OverviewOrbit): CameraPose {
  const tall = tallness(aspect);
  const yaw = lerp(OVERVIEW_AZIMUTH_WIDE, OVERVIEW_AZIMUTH_TALL, tall) + orbit.azimuth;
  const elevation = clamp(
    OVERVIEW_ELEVATION + orbit.elevation,
    OVERVIEW_LIMITS.elevation[0],
    OVERVIEW_LIMITS.elevation[1],
  );
  const pitch = -elevation;
  const f = forwardOf({ yaw, pitch });
  const right: Vec3 = [-Math.cos(yaw), 0, Math.sin(yaw)];
  const up: Vec3 = [right[1] * f[2] - right[2] * f[1], right[2] * f[0] - right[0] * f[2], 0];
  const upZ = right[0] * f[1] - right[1] * f[0];
  // Aim in front of the building, so it stands above the ticket at the bottom of the screen.
  const near = lerp(0.31, 0.42, tall) * shape.halfLength;
  const target: Vec3 = [-Math.sin(yaw) * near, shape.parapet.y * 0.32, -Math.cos(yaw) * near];
  const tan = Math.tan((OVERVIEW_FOV * DEG) / 2);
  // Room for the ticket on wide screens; phones need the width.
  const fitX = tan * aspect * 0.95;
  const fitY = tan * lerp(0.84, 0.8, tall);
  let distance = 0;
  // The distance follows the orbit, so the whole building fits from every side.
  for (const p of overviewAnchors(shape)) {
    const d: Vec3 = [p[0] - target[0], p[1] - target[1], p[2] - target[2]];
    const x = Math.abs(d[0] * right[0] + d[2] * right[2]);
    const y = Math.abs(d[0] * up[0] + d[1] * up[1] + d[2] * upZ);
    const z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
    distance = Math.max(distance, x / fitX - z, y / fitY - z);
  }
  distance *= orbit.zoom;
  return {
    position: [
      target[0] - f[0] * distance,
      target[1] - f[1] * distance,
      target[2] - f[2] * distance,
    ],
    yaw,
    pitch,
    fov: OVERVIEW_FOV,
    near: 4,
    focus: distance,
  };
}

/** Width and slope height of a section, meters, and its frame of reference. */
export function sectionFrame(venue: Venue, sectionIndex: number) {
  const focus = getSectionFocus(venue, sectionIndex);
  const section = venue.sections[sectionIndex]!;
  const { positions } = venue.seats;
  const along = { x: focus.outward.z, z: -focus.outward.x };
  let halfWidth = 0;
  for (let i = section.seatStart; i < section.seatStart + section.seatCount; i++) {
    const dx = positions[3 * i]! - focus.center.x;
    const dz = positions[3 * i + 2]! - focus.center.z;
    halfWidth = Math.max(halfWidth, Math.abs(dx * along.x + dz * along.z));
  }
  const tier = venue.config.tiers.find((t) => t.id === section.tierId)!;
  const halfRows = (section.rows.length - 1) / 2;
  const first = section.rows[0]!.index;
  return {
    ...focus,
    halfWidth,
    halfDepth: halfRows * tier.rowDepth,
    halfRise: halfRows * tier.rowRise,
    /** From the middle of these rows up to the middle of the whole stand. */
    toMiddle: {
      depth: ((tier.rowCount - 1) / 2 - first - halfRows) * tier.rowDepth,
      rise: ((tier.rowCount - 1) / 2 - first - halfRows) * tier.rowRise,
    },
  };
}

/**
 * In front of a section, almost level with it, far enough back to read its neighbors: the sun
 * across the stand, the boxes below and the roof above. Low rings are seen from higher up,
 * because their rows are flatter.
 */
export function sectionPose(
  venue: Venue,
  shape: BowlShape,
  sectionIndex: number,
  aspect: number,
  pan: SectionPan,
): CameraPose {
  const frame = sectionFrame(venue, sectionIndex);
  const top = shape.rings.at(-1)!;
  const height = clamp(frame.center.y / ((top.bottom + top.top) / 2), 0, 1);
  const elevation = lerp(27, 9, height) * DEG;
  const tan = Math.tan((SECTION_FOV * DEG) / 2);
  // The view is as tall as this many meters; portrait screens must still fit the section.
  const tallView = lerp(27, 42, height);
  const distance = Math.max(tallView / 2 / tan, (frame.halfWidth * 1.25) / (tan * aspect));
  const d = distance * pan.zoom;
  const o = frame.outward;
  // Left to right for the viewer is the direction of growing u.
  const right = { x: -o.z, z: o.x };
  const reach = clamp((1.4 - pan.zoom) / 1.1, 0.25, 1);
  const x = clamp(pan.x, -1, 1) * (frame.halfWidth * reach + 2);
  const y = clamp(pan.y, -1, 1) * (reach + 0.1);
  // Aim below the middle: the boxes and the next ring belong in the picture, the sky does not.
  const drop = SECTION_DROP * tallView * clamp(pan.zoom, 0, 1);
  // A section of a few rows is shown with the rest of its stand, until the user zooms in.
  const wide = clamp((pan.zoom - SECTION_ZOOM[0]) / (1 - SECTION_ZOOM[0]), 0, 1);
  const depth = frame.halfDepth * y + frame.toMiddle.depth * wide;
  const target: Vec3 = [
    frame.center.x + right.x * x + o.x * depth,
    frame.center.y - drop + frame.halfRise * y + frame.toMiddle.rise * wide,
    frame.center.z + right.z * x + o.z * depth,
  ];
  const horizontal = d * Math.cos(elevation);
  const position: Vec3 = [
    target[0] - o.x * horizontal,
    target[1] + d * Math.sin(elevation),
    target[2] - o.z * horizontal,
  ];
  return { position, ...lookAngles(position, target), fov: SECTION_FOV, near: 1, focus: d };
}

/** The view of someone sitting in the seat, facing the center of play. */
export function seatPose(venue: Venue, seatIndex: number, look: SeatLook): CameraPose {
  const { positions, yaw } = venue.seats;
  const facing = yaw[seatIndex]!;
  const position: Vec3 = [
    positions[3 * seatIndex]! + Math.sin(facing) * 0.04,
    positions[3 * seatIndex + 1]! + EYE_HEIGHT,
    positions[3 * seatIndex + 2]! + Math.cos(facing) * 0.04,
  ];
  const center = lookAngles(position, [0, 0, 0]);
  return {
    position,
    yaw: center.yaw + clamp(look.yaw, -SEAT_LIMITS.yaw, SEAT_LIMITS.yaw),
    // Look a little above the center spot, so the far stand is in the picture too.
    pitch: clamp(center.pitch * 0.8 + look.pitch, SEAT_LIMITS.pitch[0], SEAT_LIMITS.pitch[1]),
    fov: clamp(look.fov, SEAT_LIMITS.fov[0], SEAT_LIMITS.fov[1]),
    near: 0.08,
    focus: Math.hypot(...position),
  };
}
