import { auroraPark, generateVenue } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import { projectToScreen, screenRay, type CameraPose, type Vec3 } from "../camera/pose";
import { overviewPose, sectionPose } from "../camera/views";
import { getBowlShape } from "../scene/shape";
import { VenuePicker } from "./raycast";

const venue = generateVenue(auroraPark);
const shape = getBowlShape(auroraPark);
const picker = new VenuePicker(venue, shape);
const at = (id: string) => venue.sections.findIndex((s) => s.id === id);
const W = 1920;
const H = 1080;

/** The ray a click on the projected point would produce. */
function rayTo(pose: CameraPose, point: Vec3, w = W, h = H) {
  const p = projectToScreen(pose, point, w, h);
  if (!p) throw new Error("point behind the camera");
  return { ...screenRay(pose, p.x, p.y, w, h), x: p.x, y: p.y };
}
const seatPoint = (i: number, lift: number): Vec3 => [
  venue.seats.positions[3 * i]!,
  venue.seats.positions[3 * i + 1]! + lift,
  venue.seats.positions[3 * i + 2]!,
];

describe("VenuePicker seats", () => {
  // The strongest guarantee of the picker: a click on a chair returns that chair.
  it.each(["318", "301", "305", "330", "108", "A1", "125", "210", "103", "230"])(
    "a click on the back of any seat of section %s picks exactly that seat",
    (id) => {
      const index = at(id);
      const pose = sectionPose(venue, shape, index, W / H, { x: 0, y: 0, zoom: 1 });
      const s = venue.sections[index]!;
      for (let i = s.seatStart; i < s.seatStart + s.seatCount; i++) {
        const yaw = venue.seats.yaw[i]!;
        const [x, y, z] = seatPoint(i, 0.8);
        // Top of the backrest, which no chair in front can hide from this side.
        const ray = rayTo(pose, [x - Math.sin(yaw) * 0.25, y, z - Math.cos(yaw) * 0.25]);
        expect(picker.seat(ray, index), venue.seatIds[i]).toEqual({ kind: "seat", index: i });
      }
    },
  );

  it("keeps working after panning and zooming, on a phone", () => {
    const index = at("312");
    const pose = sectionPose(venue, shape, index, 390 / 844, { x: 0.6, y: -0.8, zoom: 0.4 });
    const s = venue.sections[index]!;
    let checked = 0;
    for (let i = s.seatStart; i < s.seatStart + s.seatCount; i += 7) {
      const yaw = venue.seats.yaw[i]!;
      const [x, y, z] = seatPoint(i, 0.8);
      const ray = rayTo(pose, [x - Math.sin(yaw) * 0.25, y, z - Math.cos(yaw) * 0.25], 390, 844);
      if (ray.x < 0 || ray.x > 390 || ray.y < 0 || ray.y > 844) continue;
      checked++;
      expect(picker.seat(ray, index)).toEqual({ kind: "seat", index: i });
    }
    expect(checked).toBeGreaterThan(10);
  });

  it("only a touch forgives a near miss between two chairs", () => {
    const index = at("318");
    const pose = sectionPose(venue, shape, index, W / H, { x: 0, y: 0, zoom: 1 });
    const row = venue.sections[index]!.rows[20]!;
    // A point in the aisle, 0.4 m from the center of the last seat of the row.
    const i = row.seatStart + row.seatCount - 1;
    const yaw = venue.seats.yaw[i]!;
    const [x, y, z] = seatPoint(i, 0.5);
    const inward = [seatPoint(i - 1, 0)[0] - x, seatPoint(i - 1, 0)[2] - z] as const;
    const ray = rayTo(pose, [x - (inward[0] / 0.5) * 0.4, y, z - (inward[1] / 0.5) * 0.4]);
    expect(yaw).toBeDefined();
    // The mouse is told it is still in the section, but on no seat.
    expect(picker.seat(ray, index)).toEqual({ kind: "section", index });
    expect(picker.seat(ray, index, true)).toEqual({ kind: "seat", index: i });
  });

  it("reports another section to switch to, and nothing in the sky", () => {
    const index = at("318");
    const pose = sectionPose(venue, shape, index, W / H, { x: 0, y: 0, zoom: 1 });
    const other = venue.sections[at("317")]!;
    const middle = other.rows[4]!;
    const ray = rayTo(pose, seatPoint(middle.seatStart + 8, 0.5));
    expect(picker.seat(ray, index)).toEqual({ kind: "section", index: at("317") });
    expect(picker.seat({ origin: pose.position, dir: [0, 1, 0] }, index)).toBeNull();
  });
});

describe("VenuePicker sections", () => {
  const pose = overviewPose(shape, W / H, { azimuth: 0, elevation: 0, zoom: 1 });

  it("finds the section under the middle of every section that faces the camera", () => {
    let visible = 0;
    venue.sections.forEach((s, index) => {
      const row = s.rows[Math.floor(s.rows.length / 2)]!;
      const ray = rayTo(pose, seatPoint(row.seatStart + 2, 0.45));
      const hit = picker.section(ray);
      if (hit?.index === index) visible++;
      // Anything else must be nearer, never behind: a stand hiding this one.
      else if (hit) {
        const d = Math.hypot(
          ...seatPoint(row.seatStart + 2, 0.45).map((v, k) => v - pose.position[k]!),
        );
        expect(picker.surface(ray)!.distance).toBeLessThan(d);
      }
    });
    // All but the near side, where the building hides part of the lower rings.
    expect(visible).toBeGreaterThan(venue.sections.length * 0.8);
  });

  it("returns nothing over the pitch, the sky and the outside wall", () => {
    expect(picker.section(rayTo(pose, [0, 0, 0]))).toBeNull();
    expect(picker.section({ origin: [0, 60, 0], dir: [0, 1, 0] })).toBeNull();
    expect(picker.section({ origin: [0, 20, -300], dir: [0, 0, 1] })).toBeNull();
  });

  it("is fast enough to run on every pointer move", () => {
    const ray = rayTo(pose, [0, 25, 70]);
    const start = performance.now();
    for (let n = 0; n < 200; n++) picker.seat(ray, 0);
    expect((performance.now() - start) / 200).toBeLessThan(2);
  });
});
