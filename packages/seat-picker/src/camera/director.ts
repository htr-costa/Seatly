import type { Venue } from "@seatly/venue-core";
import type { View } from "../interaction/store";
import type { BowlShape } from "../scene/shape";
import { clamp, DEG, lerp, nearestAngle, type CameraPose } from "./pose";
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
/** Extra height in the middle of a flight, as a fraction of its horizontal length. */
const LIFT = 0.05;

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
  t: number;
  duration: number;
  kind: "toSeat" | "fromSeat" | "cruise";
};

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

  constructor(
    private readonly venue: Venue,
    private readonly shape: BowlShape,
    private aspect: number,
  ) {
    this.pose = this.poseOf(this.now);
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
    if (!this.flight) this.pose = this.poseOf(this.now);
  }

  /** Starts a flight to `view`, or cuts to it when `animate` is false. */
  setView(view: View, animate: boolean): void {
    const from = this.pose;
    const previous = this.view;
    if (previous.kind === "overview") this.overviewParams = { ...this.goal };
    this.view = view;
    this.goal = { ...(view.kind === "overview" ? this.overviewParams : START[view.kind]) };
    this.now = { ...this.goal };
    const to = this.poseOf(this.now);
    if (!animate) {
      this.flight = null;
      this.pose = to;
      return;
    }
    const turn = Math.abs(nearestAngle(to.yaw, from.yaw) - from.yaw) / Math.PI;
    this.flight = {
      from,
      t: 0,
      duration: FLIGHT_BASE + FLIGHT_TURN * turn,
      kind: view.kind === "seat" ? "toSeat" : previous.kind === "seat" ? "fromSeat" : "cruise",
    };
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
      this.pose = this.flightPose(f, this.poseOf(this.now));
      if (f.t >= 1) this.flight = null;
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
    if (moving) this.pose = this.poseOf(this.now);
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

  private poseOf(p: Params): CameraPose {
    if (this.view.kind === "overview") {
      return overviewPose(this.shape, this.aspect, { azimuth: p.a, elevation: p.b, zoom: p.c });
    }
    if (this.view.kind === "section") {
      const pan = { x: p.a, y: p.b, zoom: p.c };
      return sectionPose(this.venue, this.shape, this.view.sectionIndex, this.aspect, pan);
    }
    return seatPose(this.venue, this.view.seatIndex, { yaw: p.a, pitch: p.b, fov: p.c });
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
    const distance = Math.hypot(to.position[0] - a.position[0], to.position[2] - a.position[2]);
    const lift = f.kind === "cruise" ? Math.sin(Math.PI * e) * distance * LIFT : 0;
    return {
      position: [
        lerp(a.position[0], to.position[0], e),
        lerp(a.position[1], to.position[1], e) + lift,
        lerp(a.position[2], to.position[2], e),
      ],
      yaw: lerp(a.yaw, nearestAngle(to.yaw, a.yaw), turn),
      pitch: lerp(a.pitch, to.pitch, turn),
      fov: lerp(a.fov, to.fov, e),
      // The nearest geometry decides: a flight that ends in a seat passes close to other seats.
      near: f.t >= 1 ? to.near : Math.min(a.near, to.near),
    };
  }
}
