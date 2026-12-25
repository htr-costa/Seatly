import { auroraPark, generateVenue } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import type { View } from "../interaction/store";
import { VenuePicker } from "../picking/raycast";
import { getBowlShape, offsetAt } from "../scene/shape";
import { CameraDirector } from "./director";
import { forwardOf, lookAngles, nearestAngle, projectToScreen, screenRay, type Vec3 } from "./pose";
import {
  EYE_HEIGHT,
  overviewAnchors,
  overviewPose,
  seatPose,
  sectionFrame,
  sectionPose,
} from "./views";

const venue = generateVenue(auroraPark);
const shape = getBowlShape(auroraPark);
const at = (id: string) => venue.sections.findIndex((s) => s.id === id);
const seat = (id: string) => venue.seatIndexById.get(id)!;
const overview: View = { kind: "overview" };
const section = (id: string): View => ({ kind: "section", sectionIndex: at(id) });
const sit = (id: string): View => ({
  kind: "seat",
  sectionIndex: venue.seats.sectionIndex[seat(id)]!,
  seatIndex: seat(id),
});

const SIZES = [
  [1920, 1080],
  [1366, 768],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [360, 800],
] as const;

describe("projection", () => {
  it("round-trips a screen point through a ray", () => {
    const pose = overviewPose(shape, 1.6, { azimuth: 0.3, elevation: 0.1, zoom: 1 });
    const { origin, dir } = screenRay(pose, 500, 200, 1600, 1000);
    const far: Vec3 = [origin[0] + dir[0] * 90, origin[1] + dir[1] * 90, origin[2] + dir[2] * 90];
    const p = projectToScreen(pose, far, 1600, 1000)!;
    expect(p.x).toBeCloseTo(500, 3);
    expect(p.y).toBeCloseTo(200, 3);
  });

  it("returns null behind the camera", () => {
    const pose = seatPose(venue, seat("318-R25-S8"), { yaw: 0, pitch: 0, fov: 60 });
    const f = forwardOf(pose);
    const behind: Vec3 = [
      pose.position[0] - f[0],
      pose.position[1] - f[1],
      pose.position[2] - f[2],
    ];
    expect(projectToScreen(pose, behind, 100, 100)).toBeNull();
  });

  it("picks the short way around", () => {
    expect(nearestAngle(3, -3)).toBeCloseTo(3 - 2 * Math.PI);
    expect(nearestAngle(0.2, 0.1)).toBeCloseTo(0.2);
  });
});

describe("overviewPose", () => {
  it.each(SIZES)("fits the whole building in a %i x %i canvas", (w, h) => {
    const pose = overviewPose(shape, w / h, { azimuth: 0, elevation: 0, zoom: 1 });
    let widest = 0;
    for (const p of overviewAnchors(shape)) {
      const s = projectToScreen(pose, p, w, h)!;
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(w);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThanOrEqual(h);
      widest = Math.max(widest, Math.abs(s.x - w / 2) / (w / 2), Math.abs(s.y - h / 2) / (h / 2));
    }
    // And uses the space it has.
    expect(widest).toBeGreaterThan(0.75);
  });

  it("shows the name side at the upper right of a wide screen", () => {
    const pose = overviewPose(shape, 16 / 9, { azimuth: 0, elevation: 0, zoom: 1 });
    const p = projectToScreen(pose, [0, 28, 72], 1600, 900)!;
    expect(p.x).toBeGreaterThan(800);
    expect(p.y).toBeLessThan(450);
  });
});

describe("sectionPose", () => {
  it.each(SIZES)("frames every section on a %i x %i canvas", (w, h) => {
    venue.sections.forEach((s, index) => {
      const pose = sectionPose(venue, shape, index, w / h, { x: 0, y: 0, zoom: 1 });
      for (const row of [s.rows[0]!, s.rows.at(-1)!]) {
        for (const i of [row.seatStart, row.seatStart + row.seatCount - 1]) {
          const p = projectToScreen(
            pose,
            [...venue.seats.positions.slice(3 * i, 3 * i + 3)] as unknown as Vec3,
            w,
            h,
          );
          expect(p, s.id).not.toBeNull();
          expect(p!.x, s.id).toBeGreaterThan(0);
          expect(p!.x, s.id).toBeLessThan(w);
          expect(p!.y, s.id).toBeGreaterThan(0);
          expect(p!.y, s.id).toBeLessThan(h);
        }
      }
    });
  });

  it("shows a section of a few rows with the rest of its stand, and itself up close", () => {
    const pan = (zoom: number) => ({ x: 0, y: 0, zoom });
    const pose = (id: string, zoom: number) => sectionPose(venue, shape, at(id), 16 / 9, pan(zoom));
    expect(pose("A1", 1).position[1]).toBeCloseTo(pose("105", 1).position[1], 0);
    const { center } = sectionFrame(venue, at("A1"));
    const p = projectToScreen(pose("A1", 0.3), [center.x, center.y, center.z], 1600, 900)!;
    expect(Math.abs(p.y - 450)).toBeLessThan(120);
  });
  it("stays inside the bowl, below the roof", () => {
    venue.sections.forEach((s, index) => {
      const pose = sectionPose(venue, shape, index, 16 / 9, { x: 0, y: 0, zoom: 1 });
      expect(pose.position[1], s.id).toBeLessThan(shape.roof.outerY);
      expect(pose.position[1], s.id).toBeGreaterThan(3);
    });
  });
});

describe("seatPose", () => {
  it("puts the eyes over the chosen seat, facing the pitch", () => {
    for (const id of ["318-R25-S8", "101-R1-S1", "A1-R2-S3", "215-R7-S2", "305-R1-S1"]) {
      const i = seat(id);
      const pose = seatPose(venue, i, { yaw: 0, pitch: 0, fov: 60 });
      const p = venue.seats.positions;
      expect(
        Math.hypot(pose.position[0] - p[3 * i]!, pose.position[2] - p[3 * i + 2]!),
      ).toBeLessThan(0.1);
      expect(pose.position[1] - p[3 * i + 1]!).toBeCloseTo(EYE_HEIGHT, 5);
      const center = projectToScreen(pose, [0, 0, 0], 1600, 900)!;
      expect(center.x, id).toBeCloseTo(800, 0);
      expect(center.y, id).toBeGreaterThan(450);
      expect(center.y, id).toBeLessThan(900);
    }
  });

  it("limits how far the head turns", () => {
    const i = seat("318-R25-S8");
    const a = seatPose(venue, i, { yaw: 0, pitch: 0, fov: 60 });
    const b = seatPose(venue, i, { yaw: 9, pitch: 9, fov: 5 });
    expect(b.yaw - a.yaw).toBeLessThan(2.3);
    expect(b.pitch).toBeLessThan(1);
    expect(b.fov).toBeGreaterThanOrEqual(28);
  });
});

describe("CameraDirector", () => {
  const create = () => new CameraDirector(venue, shape, 16 / 9);
  const settle = (d: CameraDirector, dt = 1 / 60) => {
    let n = 0;
    while (d.update(dt)) if (++n > 2000) throw new Error("the camera never settles");
    return n * dt;
  };

  it("rests until asked to move, so an idle scene draws nothing", () => {
    const d = create();
    expect(d.update(1 / 60)).toBe(false);
  });

  it("arrives exactly at the pose of the new view", () => {
    const d = create();
    for (const view of [section("318"), sit("318-R25-S8"), section("318"), overview]) {
      d.setView(view, true);
      expect(d.flying).toBe(true);
      const seconds = settle(d);
      expect(seconds).toBeGreaterThan(1);
      expect(seconds).toBeLessThan(1.8);
      const cut = create();
      cut.setView(view, false);
      cut.pose.position.forEach((v, k) => expect(d.pose.position[k]).toBeCloseTo(v, 5));
      expect(Math.sin(d.pose.yaw)).toBeCloseTo(Math.sin(cut.pose.yaw), 5);
      expect(d.pose.pitch).toBeCloseTo(cut.pose.pitch, 5);
    }
  });

  it("moves smoothly: no jump between consecutive frames", () => {
    const d = create();
    for (const view of [section("326"), sit("326-R3-S4"), section("326"), overview]) {
      const start = d.pose;
      d.setView(view, true);
      let previous = start;
      let length = 0;
      const steps: number[] = [];
      for (let moving = true; moving;) {
        moving = d.update(1 / 120);
        const p = d.pose.position;
        const step = Math.hypot(...p.map((v, k) => v - previous.position[k]!));
        steps.push(step);
        length += step;
        expect(Math.abs(d.pose.yaw - previous.yaw)).toBeLessThan(0.08);
        previous = d.pose;
      }
      expect(Math.max(...steps)).toBeLessThan(length * 0.035);
    }
  });

  const picker = new VenuePicker(venue, shape);
  /** Advances one frame and checks that nothing solid lies on the way. */
  const step = (d: CameraDirector, name: string): boolean => {
    const from = d.pose.position;
    const moving = d.update(1 / 60);
    const to = d.pose.position;
    const delta: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const length = Math.hypot(...delta);
    if (length > 1e-6) {
      const dir: Vec3 = [delta[0] / length, delta[1] / length, delta[2] / length];
      const hit = picker.surface({ origin: from, dir });
      expect(!hit || hit.distance > length, `${name} at ${to}`).toBe(true);
      const [x, y, z] = to;
      const o = offsetAt(shape, x, z);
      const inRoof = o > shape.roof.inner && o < shape.parapet.outer;
      const seated = y < shape.roof.outerY && o < shape.roof.outer;
      expect(!inRoof || seated || y > shape.parapet.y, `${name} in the roof at ${to}`).toBe(true);
    }
    return moving;
  };

  it("takes a safe way however a flight is interrupted or skipped", () => {
    // Top and bottom rows all around: the way out differs on the side of the overview camera.
    const seats = venue.sections.flatMap((s, i) =>
      i % 5 === 0 ? [s.tierId === "lower" ? s.rows[0]! : s.rows.at(-1)!] : [],
    );
    for (const row of seats) {
      const id = venue.seatIds[row.seatStart + 1]!;
      const own = section(id.split("-")[0]!);
      const other = section("104");
      const routes: View[][] = [
        [sit(id), overview],
        [own, sit(id), own, overview],
        [own, overview, own],
        [own, sit(id), overview],
        [other, sit(id), other],
        [sit(id), sit("110-R5-S3"), overview],
        [own, other, overview],
      ];
      for (const route of routes) {
        // Seconds between two orders: at once, early, in the middle and late in the flight.
        for (const wait of [0, 0.4, 0.8]) {
          const d = create();
          const name = `${route.map((v) => JSON.stringify(v)).join(" > ")} every ${wait} s`;
          for (const view of route) {
            d.setView(view, true);
            for (let t = 0; t < wait; t += 1 / 60) step(d, name);
          }
          for (let guard = 0; step(d, name); guard++) expect(guard, name).toBeLessThan(600);
          const cut = create();
          for (const view of route) cut.setView(view, false);
          d.pose.position.forEach((v, k) => expect(v, name).toBeCloseTo(cut.pose.position[k]!, 4));
        }
      }
    }
  }, 20_000);

  it("never flies through a stand, wall or parapet", () => {
    const d = create();
    const route: View[] = [];
    for (const id of ["318", "301", "304", "309", "333", "110", "125", "103", "207", "226", "A3"]) {
      const s = venue.sections[at(id)]!;
      route.push(section(id));
      for (const row of [s.rows[0]!, s.rows.at(-1)!]) {
        route.push(sit(venue.seatIds[row.seatStart]!), section(id));
      }
      route.push(overview);
    }
    route.push(section("318"), section("333"), section("104"), section("318"));
    for (const view of route) {
      d.setView(view, true);
      while (step(d, JSON.stringify(view)));
    }
  });

  it("keeps the section in the picture and clears the roof on every way in and out", () => {
    const d = create();
    const { roof, parapet } = shape;
    venue.sections.forEach((s, index) => {
      if (index % 7 !== 0) return;
      const target = sectionFrame(venue, index).center;
      for (const view of [section(s.id), overview]) {
        d.setView(view, true);
        while (d.update(1 / 60)) {
          const [x, y, z] = d.pose.position;
          const p = projectToScreen(d.pose, [target.x, target.y, target.z], 1440, 900);
          expect(p, `${s.id} behind the camera`).not.toBeNull();
          expect(p!.x, s.id).toBeGreaterThan(0);
          expect(p!.x, s.id).toBeLessThan(1440);
          expect(p!.y, s.id).toBeGreaterThan(0);
          expect(p!.y, s.id).toBeLessThan(900);
          const o = offsetAt(shape, x, z);
          const overRoof = o > roof.inner && o < parapet.outer;
          expect(!overRoof || y > parapet.y, `${s.id} at ${x} ${y} ${z}`).toBe(true);
        }
      }
    });
  });

  it("cuts without a flight for reduced motion", () => {
    const d = create();
    d.setView(section("318"), false);
    expect(d.flying).toBe(false);
    expect(d.update(1 / 60)).toBe(false);
  });

  it("drags and zooms with damping, within limits, and ignores input in flight", () => {
    const d = create();
    const start = d.pose;
    d.drag(200, 0, 900);
    settle(d);
    expect(d.pose.yaw).not.toBeCloseTo(start.yaw, 2);
    for (let i = 0; i < 50; i++) d.drag(0, 500, 900);
    settle(d);
    expect(d.pose.position[1]).toBeGreaterThan(shape.parapet.y * 2);
    for (let i = 0; i < 50; i++) d.drag(0, -500, 900);
    for (let i = 0; i < 50; i++) d.zoom(0.8);
    settle(d);
    // The lowest, closest orbit still clears the building.
    expect(d.pose.position[1]).toBeGreaterThan(shape.parapet.y + 5);
    d.setView(section("318"), true);
    d.update(1 / 60);
    d.drag(300, 300, 900);
    settle(d);
    const cut = create();
    cut.setView(section("318"), false);
    expect(d.pose.position[0]).toBeCloseTo(cut.pose.position[0], 5);
  });

  it("restores the overview as the user left it", () => {
    const d = create();
    d.drag(150, 40, 900);
    settle(d);
    const left = d.pose;
    d.setView(section("318"), true);
    settle(d);
    d.setView(overview, true);
    settle(d);
    d.pose.position.forEach((v, k) => expect(v).toBeCloseTo(left.position[k]!, 4));
  });

  it("turns the head with the keyboard only in a seat", () => {
    const d = create();
    d.look(0.5, 0);
    expect(d.update(1 / 60)).toBe(false);
    d.setView(sit("318-R25-S8"), false);
    const yaw = d.pose.yaw;
    d.look(0.3, 0);
    settle(d);
    expect(d.pose.yaw - yaw).toBeCloseTo(0.3, 2);
  });

  it("looks from one point to another", () => {
    const a = lookAngles([0, 0, 0], [1, 1, 0]);
    expect(a.yaw).toBeCloseTo(Math.PI / 2);
    expect(a.pitch).toBeCloseTo(Math.PI / 4);
  });
});
