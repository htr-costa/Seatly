import type { SharedUniforms } from "../glsl";
import { Part } from "../part";
import type { BowlShape } from "../shape";
import { createFacade } from "./facade";
import { createFlags } from "./flags";
import { planBuilding } from "./plan";
import { createSigns } from "./sign";
import { createStructure } from "./structure";

export { FLAG_ASIDE, planBuilding } from "./plan";

/** The building as seen from the square. Under the roof line nothing of it can be seen. */
export function createBuilding(shape: BowlShape, shared: SharedUniforms): Part {
  const part = new Part();
  const plan = planBuilding(shape);
  createFacade(part, shape, plan, shared);
  createStructure(part, shape, plan, shared);
  createFlags(part, shape, plan, shared);
  createSigns(part, shape, plan, shared);
  return part;
}
