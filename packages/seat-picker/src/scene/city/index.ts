import { RingGeometry } from "three";
import { glslColor, type SharedUniforms } from "../glsl";
import { sceneMaterial } from "../materials";
import { Part } from "../part";
import type { BowlShape } from "../shape";
import { sparks } from "../sparks";
import { createBuildings } from "./buildings";
import { NIGHT } from "./glsl";
import { createGround } from "./ground";
import { createWater, harborLamps } from "./harbor";
import { createLandmarks, landmarkLamps, mooredBoats } from "./landmarks";
import { CITY_RADIUS, planCity, random } from "./plan";
import { createRing, ringLamps } from "./ring";
import { createTraffic } from "./traffic";
import { createTrees } from "./trees";

export { NIGHT } from "./glsl";
export { CITY_RADIUS, PLAZA_WIDTH } from "./plan";
export { stalls } from "./ring";

/** The city around the square: streets, houses, trees, the harbor and their lights. */
export function createCity(shape: BowlShape, shared: SharedUniforms): Part {
  const part = new Part();
  const city = planCity(shape);
  createBuildings(part, city, shape, shared);
  createTrees(part, city, shape, shared);
  createRing(part, city.frame, shape, shared);
  createGround(part, city, shape, shared);
  createWater(part, city, shape, shared);
  createLandmarks(part, city, shape, shared);
  createTraffic(part, city, shape, shared, mooredBoats(city, random(42)));
  // The dark land behind the last blocks.
  const beyond = new RingGeometry(CITY_RADIUS * 0.84, CITY_RADIUS * 2.4, 48);
  part.add(
    beyond.rotateX(-Math.PI / 2).translate(0, -0.8, 0),
    sceneMaterial({
      shared,
      haze: false,
      fragment: `color = dither(${glslColor(NIGHT)} * 0.55);`,
    }),
    3,
  );
  part.addObject(
    sparks(part, shared, [...harborLamps(shape), ...ringLamps(shape), ...landmarkLamps(city)]),
  );
  return part;
}
