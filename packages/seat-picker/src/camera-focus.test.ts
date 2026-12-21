import { auroraPark, generateVenue, getSectionFocus } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import { getCameraLimits } from "./camera";
import { getSectionCamera } from "./camera-focus";

const venue = generateVenue(auroraPark);
const limits = getCameraLimits(venue.config);
const FOV = 45;

describe("getSectionCamera", () => {
  for (let s = 0; s < venue.sections.length; s++) {
    describe(`section ${s}`, () => {
      const focus = getSectionFocus(venue, s);
      const cam = getSectionCamera(venue, s);
      const d = [
        cam.position[0] - cam.target[0],
        cam.position[1] - cam.target[1],
        cam.position[2] - cam.target[2],
      ];
      const dist = Math.hypot(d[0]!, d[1]!, d[2]!);

      it("targets the section center", () => {
        expect(cam.target[0]).toBeCloseTo(focus.center.x);
        expect(cam.target[1]).toBeCloseTo(focus.center.y);
        expect(cam.target[2]).toBeCloseTo(focus.center.z);
      });

      it("camera sits on the pitch side", () => {
        expect(d[0]! * focus.outward.x + d[2]! * focus.outward.z).toBeLessThan(0);
      });

      it("elevation is above the horizon and under maxPolarAngle", () => {
        const elevation = Math.asin(d[1]! / dist);
        expect(elevation).toBeGreaterThan(0);
        expect(Math.PI / 2 - elevation).toBeLessThanOrEqual(limits.maxPolarAngle);
      });

      it("distance fits the section", () => {
        const min = focus.radius / Math.tan((FOV / 2) * (Math.PI / 180));
        expect(dist).toBeGreaterThanOrEqual(min);
        expect(dist).toBeLessThanOrEqual(min * 2.5);
      });

      it("minDistance < distance", () => {
        expect(cam.minDistance).toBeLessThan(dist);
      });
    });
  }
});

describe("getSectionCamera aspect", () => {
  const distanceOf = (cam: ReturnType<typeof getSectionCamera>) =>
    Math.hypot(
      cam.position[0] - cam.target[0],
      cam.position[1] - cam.target[1],
      cam.position[2] - cam.target[2],
    );

  for (let s = 0; s < venue.sections.length; s++) {
    it(`section ${s}: portrait is farther and fits the horizontal fov`, () => {
      const { radius } = getSectionFocus(venue, s);
      const portrait = distanceOf(getSectionCamera(venue, s, FOV, 9 / 16));
      const wide = distanceOf(getSectionCamera(venue, s, FOV, 16 / 9));
      expect(portrait).toBeGreaterThan(wide);
      const fovH = 2 * Math.atan(Math.tan((FOV / 2) * (Math.PI / 180)) * (9 / 16));
      expect(portrait).toBeGreaterThanOrEqual(radius / Math.tan(fovH / 2));
    });
  }
});
