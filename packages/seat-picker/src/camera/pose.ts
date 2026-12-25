export type Vec3 = readonly [x: number, y: number, z: number];

/** Yaw 0 looks at +z, a quarter turn looks at +x; pitch is positive upward. Radians. */
export type CameraPose = {
  position: Vec3;
  yaw: number;
  pitch: number;
  /** Vertical field of view, degrees. */
  fov: number;
  near: number;
  /** Distance to what the view is about, meters; flights turn around that point. */
  focus: number;
};

export const DEG = Math.PI / 180;

export const clamp = (x: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, x));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Unit view direction of a pose. */
export function forwardOf(pose: Pick<CameraPose, "yaw" | "pitch">): Vec3 {
  const c = Math.cos(pose.pitch);
  return [Math.sin(pose.yaw) * c, Math.sin(pose.pitch), Math.cos(pose.yaw) * c];
}

/** Yaw and pitch that look from one point to another. */
export function lookAngles(from: Vec3, to: Vec3): { yaw: number; pitch: number } {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  return { yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}

/** Equivalent of `angle` that is at most half a turn away from `reference`. */
export function nearestAngle(angle: number, reference: number): number {
  const turn = 2 * Math.PI;
  return angle + Math.round((reference - angle) / turn) * turn;
}

/** Pixel position of a world point, or `null` behind the camera. Origin at the top left. */
export function projectToScreen(
  pose: CameraPose,
  point: Vec3,
  width: number,
  height: number,
): { x: number; y: number; depth: number } | null {
  const f = forwardOf(pose);
  const right: Vec3 = [-Math.cos(pose.yaw), 0, Math.sin(pose.yaw)];
  const up: Vec3 = [
    right[1] * f[2] - right[2] * f[1],
    right[2] * f[0] - right[0] * f[2],
    right[0] * f[1] - right[1] * f[0],
  ];
  const d: Vec3 = [
    point[0] - pose.position[0],
    point[1] - pose.position[1],
    point[2] - pose.position[2],
  ];
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const depth = dot(d, f);
  if (depth <= 0) return null;
  const t = Math.tan((pose.fov * DEG) / 2);
  return {
    x: (0.5 + dot(d, right) / (2 * depth * t * (width / height))) * width,
    y: (0.5 - dot(d, up) / (2 * depth * t)) * height,
    depth,
  };
}

/** World ray through a pixel; `dir` is a unit vector. */
export function screenRay(
  pose: CameraPose,
  x: number,
  y: number,
  width: number,
  height: number,
): { origin: Vec3; dir: Vec3 } {
  const f = forwardOf(pose);
  const right: Vec3 = [-Math.cos(pose.yaw), 0, Math.sin(pose.yaw)];
  const up: Vec3 = [
    right[1] * f[2] - right[2] * f[1],
    right[2] * f[0] - right[0] * f[2],
    right[0] * f[1] - right[1] * f[0],
  ];
  const t = Math.tan((pose.fov * DEG) / 2);
  const nx = (2 * (x / width) - 1) * t * (width / height);
  const ny = (1 - 2 * (y / height)) * t;
  const d = [0, 1, 2].map((i) => f[i]! + right[i]! * nx + up[i]! * ny) as [number, number, number];
  const length = Math.hypot(...d);
  return { origin: pose.position, dir: [d[0] / length, d[1] / length, d[2] / length] };
}
