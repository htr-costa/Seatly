import type { EventInfo, Venue } from "@seatly/venue-core";
import { Group, type PerspectiveCamera } from "three";
import { clamp } from "../camera/pose";
import { createBuilding } from "./building";
import { createCity } from "./city";
import { createExterior } from "./exterior";
import { createField } from "./field";
import { createSharedUniforms, type SharedUniforms } from "./glsl";
import type { Part } from "./part";
import { createRoof } from "./roof";
import { SeatField, type SeatDetailSettings } from "./seats";
import { getBowlShape, type BowlShape } from "./shape";
import { createStands } from "./stands";

/** Ribbon speed, m/s. */
const TICKER_SPEED = 2.4;
/** Seconds the ribbon and the city keep moving after the last interaction. */
export const TICKER_RUN = 6;
export const CITY_RUN = 20;
/** Then they ease to a stop within this time. */
const STOP = 2;

/** Glow strength without the composer, where sums of bright layers would clip to white. */
const DIRECT_GLOW = 0.3;

const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * How soon the scene wants to be drawn again: not at all, soon because only the city lives, or
 * with the next frame of the display.
 */
export type Pace = "rest" | "calm" | "full";

/** Speed (0 to 1) of something that runs for `run` seconds after the last interaction. */
export function paceAfter(sinceInteraction: number, run: number): number {
  return 1 - smoothstep(run, run + STOP, sinceInteraction);
}

/** The whole scene as plain three.js objects; React only hosts it. */
export class Stadium {
  readonly group = new Group();
  readonly shape: BowlShape;
  readonly seats: SeatField;
  private readonly shared: SharedUniforms;
  private readonly parts: Part[];
  private readonly city: Part;
  private readonly building: Part;
  private sinceInteraction = Infinity;

  constructor(venue: Venue, availability: Uint8Array, event?: EventInfo) {
    this.shape = getBowlShape(venue.config);
    this.shared = createSharedUniforms(this.shape);
    this.seats = new SeatField(venue, this.shared, availability);
    this.city = createCity(this.shape, this.shared);
    this.building = createBuilding(this.shape, this.shared);
    this.parts = [
      createExterior(this.shape, this.shared),
      this.city,
      this.building,
      createField(this.shape, this.shared),
      createStands(venue, this.shape, this.shared),
      createRoof(this.shape, this.shared, event),
    ];
    this.group.matrixAutoUpdate = false;
    for (const p of this.parts) this.group.add(p.group);
    this.group.add(this.seats.group);
  }

  setDetail(detail: SeatDetailSettings & { effects: boolean }): void {
    this.seats.setDetail(detail);
    this.shared.uGlow.value = detail.effects ? 1 : DIRECT_GLOW;
  }

  /** Any input keeps the ribbon text and the city moving for a while longer. */
  touch(): void {
    this.sinceInteraction = 0;
  }

  /**
   * Advances the scene for this camera. Returns whether something is still changing on its own;
   * when it rests, the caller may stop drawing.
   */
  update(camera: PerspectiveCamera, dt: number, animate: boolean): Pace {
    const { roof, parapet } = this.shape;
    const y = camera.position.y;
    this.shared.uEye.value.copy(camera.position);
    this.shared.uInside.value = 1 - smoothstep(roof.outerY - 2, parapet.y + 55, y);
    this.shared.uRoof.value = 1 - smoothstep(roof.innerY - 1, roof.innerY + 34, y);
    // Under the roof line nothing of the city and of the outside of the building can be seen.
    this.city.group.visible = this.building.group.visible = this.shared.uInside.value < 1;
    const fading = this.seats.update(camera.position, dt);
    this.sinceInteraction += dt;
    const speed = (seen: boolean, run: number) =>
      animate && seen ? paceAfter(this.sinceInteraction, run) : 0;
    // From above the text is a few pixels tall: not worth keeping the GPU awake for.
    const readable = this.shape.textRing !== null && this.shared.uInside.value > 0.5;
    const ticker = speed(readable, TICKER_RUN);
    const traffic = speed(this.city.group.visible, CITY_RUN);
    this.shared.uTicker.value += ticker * TICKER_SPEED * dt;
    this.shared.uTraffic.value += traffic * dt;
    if (fading || ticker > 0) return "full";
    return traffic > 0 ? "calm" : "rest";
  }

  dispose(): void {
    for (const p of this.parts) p.dispose();
    this.seats.dispose();
  }
}
