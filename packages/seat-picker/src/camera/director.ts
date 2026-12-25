import type { Venue } from "@seatly/venue-core";
import type { View } from "../interaction/store";
import type { BowlShape } from "../scene/shape";
import { clamp, DEG, forwardOf, lerp, nearestAngle, type CameraPose, type Vec3 } from "./pose";
import {
  OVERVIEW_LIMITS,
  overviewPose,
  SEAT_FOV,
  SEAT_LIMITS,
  seatPose,
  SECTION_ZOOM,
  sectionPose,
} from "./views";

/** Flight time without a turn, and the extra time for half a turn, seconds. */
const FLIGHT_BASE = 1.15;
const FLIGHT_TURN = 0.45;
/** Seconds for a drag to settle to about a third of the remaining distance. */
const DAMPING = 0.09;
/** Above 1, a descending camera flattens its view late. */
const STEEP = 1.7;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (6 * x - 15) + 10);
};

type Params = { a: number; b: number; c: number };
const START: Record<View["kind"], Params> = {
  overview: { a: 0, b: 0, c: 1 },
  section: { a: 0, b: 0, c: 1 },
  seat: { a: 0, b: 0, c: SEAT_FOV },
};

type Flight = {
  from: CameraPose;
  to: View;
  t: number;
  duration: number;
  kind: "toSeat" | "fromSeat" | "cruise";
};

const sameView = (a: View, b: View): boolean =>
  a.kind === b.kind &&
  (a.kind === "overview" || (b.kind !== "overview" && a.sectionIndex === b.sectionIndex)) &&
  (a.kind !== "seat" || (b.kind === "seat" && a.seatIndex === b.seatIndex));

/**
 * Owns the camera. A view (overview, section or seat) has three adjustable parameters that drags
 * and zooms move with damping; changing the view flies from the current pose to the new one.
 * Pure math, no three.js: the scene copies `pose` to the camera on each frame.
 */
export class CameraDirector {
  pose: CameraPose;
  private view: View = { kind: "overview" };
  private goal: Params = { ...START.overview };
  private now: Params = { ...START.overview };
  /** The overview is restored as the user left it. */
  private overviewParams: Params = { ...START.overview };
  private flight: Flight | null = null;
  /** Views to pass after the current flight; the last one is always `view`. */
  private ahead: View[] = [];

  constructor(
    private readonly venue: Venue,
    private readonly shape: BowlShape,
    private aspect: number,
  ) {
    this.pose = this.poseOf(this.view, this.now);
  }

  get flying(): boolean {
    return this.flight !== null;
  }

  /** 0 at the ends of a flight, 1 in the middle; drives the motion blur. */
  get speed(): number {
    return this.flight ? Math.sin(Math.PI * clamp(this.flight.t, 0, 1)) : 0;
  }

  setAspect(aspect: number): void {
    this.aspect = aspect;
    if (!this.flight) this.pose = this.poseOf(this.view, this.now);
  }

  /** Starts a flight to `view`, or cuts to it when `animate` is false. */
  setView(view: View, animate: boolean): void {
    const previous = this.view;
    if (previous.kind === "overview") this.overviewParams = { ...this.goal };
    const route = animate ? this.route(previous, view) : [];
    this.view = view;
    this.goal = this.startOf(view);
    this.now = { ...this.goal };
    if (!animate) {
      this.flight = null;
      this.ahead = [];
      this.pose = this.poseOf(view, this.now);
      return;
    }
    // A flight that already goes the right way is finished, not started again.
    if (this.flight && sameView(this.flight.to, route[0]!)) route.shift();
    else this.flight = null;
    this.ahead = route;
    if (!this.flight) this.depart(previous);
  }

  /**
   * Seats are only reached from the front of their own section, and left the same way: the
   * straight line between a seat and any other place may cross the stand or the roof.
   */
  private route(previous: View, view: View): View[] {
    const leg = this.flight;
    const inFront = (sectionIndex: number): View => ({ kind: "section", sectionIndex });
    // Close to the seats of this section, sitting or on the way in or out.
    let near: number | null = null;
    if (!leg && previous.kind === "seat") near = previous.sectionIndex;
    if (leg && leg.kind !== "cruise" && leg.to.kind !== "overview") near = leg.to.sectionIndex;
    const own = view.kind === "overview" ? null : view.sectionIndex;
    const out: View[] = [];
    if (near !== null && (near !== own || (view.kind === "seat" && !leg))) out.push(inFront(near));
    if (view.kind === "seat" && near !== own) {
      const there = !leg && previous.kind === "section" && previous.sectionIndex === own;
      if (!there) out.push(inFront(view.sectionIndex));
    }
    out.push(view);
    return out;
  }

  /** Starts the next leg of the route. */
  private depart(previous: View): void {
    const to = this.ahead.shift();
    if (!to) return;
    const from = this.pose;
    const end = this.poseOf(to, this.startOf(to));
    const turn = Math.abs(nearestAngle(end.yaw, from.yaw) - from.yaw) / Math.PI;
    this.flight = {
      from,
      to,
      t: 0,
      duration: FLIGHT_BASE + FLIGHT_TURN * turn,
      kind: to.kind === "seat" ? "toSeat" : previous.kind === "seat" ? "fromSeat" : "cruise",
    };
  }

  private startOf(view: View): Params {
    return { ...(view.kind === "overview" ? this.overviewParams : START[view.kind]) };
  }

  /** Pointer drag in pixels. Ignored in flight. */
  drag(dx: number, dy: number, height: number): void {
    if (this.flight) return;
    const px = 1 / Math.max(height, 1);
    const g = this.goal;
    if (this.view.kind === "overview") {
      g.a -= dx * px * 2.4;
      g.b += dy * px * 1.6;
    } else if (this.view.kind === "section") {
      g.a = clamp(g.a - dx * px * 3 * g.c, -1, 1);
      g.b = clamp(g.b + dy * px * 3 * g.c, -1, 1);
    } else {
      // The picture follows the finger at any zoom level.
      g.a += dx * px * g.c * DEG;
      g.b += dy * px * g.c * DEG;
    }
    this.limit();
  }

  /** Multiplies the distance (or the field of view, in a seat). Ignored in flight. */
  zoom(factor: number): void {
    if (this.flight) return;
    this.goal.c *= factor;
    this.limit();
  }

  /** Turns the head in a seat, radians; used by the arrow keys. */
  look(yaw: number, pitch: number): void {
    if (this.flight || this.view.kind !== "seat") return;
    this.goal.a += yaw;
    this.goal.b += pitch;
    this.limit();
  }

  /** Advances the camera; returns whether it is still moving. */
  update(dt: number): boolean {
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.duration);
      this.pose = this.flightPose(f, this.poseOf(f.to, this.startOf(f.to)));
      if (f.t >= 1) {
        this.flight = null;
        this.depart(f.to);
      }
      return true;
    }
    const k = 1 - Math.exp(-dt / DAMPING);
    let moving = false;
    for (const key of ["a", "b", "c"] as const) {
      const rest = this.goal[key] - this.now[key];
      if (rest === 0) continue;
      // The last step lands exactly on the goal, then the camera rests.
      this.now[key] = Math.abs(rest) < 1e-4 ? this.goal[key] : this.now[key] + rest * k;
      moving = true;
    }
    if (moving) this.pose = this.poseOf(this.view, this.now);
    return moving;
  }

  private limit(): void {
    const g = this.goal;
    if (this.view.kind === "overview") {
      const base = 47 * DEG;
      g.b = clamp(g.b, OVERVIEW_LIMITS.elevation[0] - base, OVERVIEW_LIMITS.elevation[1] - base);
      g.c = clamp(g.c, OVERVIEW_LIMITS.zoom[0], OVERVIEW_LIMITS.zoom[1]);
    } else if (this.view.kind === "section") {
      g.c = clamp(g.c, SECTION_ZOOM[0], SECTION_ZOOM[1]);
    } else {
      g.a = clamp(g.a, -SEAT_LIMITS.yaw, SEAT_LIMITS.yaw);
      g.b = clamp(g.b, SEAT_LIMITS.pitch[0], SEAT_LIMITS.pitch[1]);
      g.c = clamp(g.c, SEAT_LIMITS.fov[0], SEAT_LIMITS.fov[1]);
    }
  }

  private poseOf(view: View, p: Params): CameraPose {
    if (view.kind === "overview") {
      return overviewPose(this.shape, this.aspect, { azimuth: p.a, elevation: p.b, zoom: p.c });
    }
    if (view.kind === "section") {
      const pan = { x: p.a, y: p.b, zoom: p.c };
      return sectionPose(this.venue, this.shape, view.sectionIndex, this.aspect, pan);
    }
    return seatPose(this.venue, view.seatIndex, { yaw: p.a, pitch: p.b, fov: p.c });
  }

  private flightPose(f: Flight, to: CameraPose): CameraPose {
    const e = easeInOut(f.t);
    // Dive facing the seats and turn to the pitch on arrival; leaving is the mirror image.
    const turn =
      f.kind === "toSeat"
        ? smooth((f.t - 0.38) / 0.62)
        : f.kind === "fromSeat"
          ? smooth(f.t / 0.62)
          : e;
    const a = f.from;
    if (f.kind === "cruise") return cruise(a, to, f.t);
    return {
      position: [
        lerp(a.position[0], to.position[0], e),
        lerp(a.position[1], to.position[1], e),
        lerp(a.position[2], to.position[2], e),
      ],
      yaw: lerp(a.yaw, nearestAngle(to.yaw, a.yaw), turn),
      pitch: lerp(a.pitch, to.pitch, turn),
      fov: lerp(a.fov, to.fov, e),
      // The nearest geometry decides: a flight that ends in a seat passes close to other seats.
      near: f.t >= 1 ? to.near : Math.min(a.near, to.near),
      focus: lerp(a.focus, to.focus, e),
    };
  }
}

/** Point a pose looks at, `focus` meters ahead. */
function focusPoint(p: CameraPose): Vec3 {
  const f = forwardOf(p);
  return [
    p.position[0] + f[0] * p.focus,
    p.position[1] + f[1] * p.focus,
    p.position[2] + f[2] * p.focus,
  ];
}

/**
 * Glides from one focus point to another while turning around it, so the subject stays in the
 * picture. The camera keeps its height until it is over the bowl: it never cuts through the roof.
 */
function cruise(a: CameraPose, b: CameraPose, t: number): CameraPose {
  if (t >= 1) return { ...b, yaw: nearestAngle(b.yaw, a.yaw) };
  const e = easeInOut(t);
  const [p, q] = [focusPoint(a), focusPoint(b)];
  const yaw = lerp(a.yaw, nearestAngle(b.yaw, a.yaw), e);
  // The steeper end of the flight rules the middle.
  const down = b.pitch > a.pitch;
  const pitch = lerp(a.pitch, b.pitch, down ? e ** STEEP : 1 - (1 - e) ** STEEP);
  const focus = a.focus * (b.focus / a.focus) ** e;
  const f = forwardOf({ yaw, pitch });
  return {
    position: [
      lerp(p[0], q[0], e) - f[0] * focus,
      lerp(p[1], q[1], e) - f[1] * focus,
      lerp(p[2], q[2], e) - f[2] * focus,
    ],
    yaw,
    pitch,
    fov: lerp(a.fov, b.fov, e),
    near: Math.min(a.near, b.near),
    focus,
  };
}
