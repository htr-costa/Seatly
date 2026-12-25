import type { EventInfo, Venue } from "@seatly/venue-core";
import { Group, type PerspectiveCamera } from "three";
import { clamp } from "../camera/pose";
import { createExterior } from "./exterior";
import { createField } from "./field";
import { createSharedUniforms, type SharedUniforms } from "./glsl";
import type { Part } from "./part";
import { createRoof } from "./roof";
import { SeatField, type SeatDetailSettings } from "./seats";
import { getBowlShape, type BowlShape } from "./shape";
import { createStands } from "./stands";

/** Ribbon speed, m/s, and how long it runs after the last interaction before easing to a stop. */
const TICKER_SPEED = 2.4;
export const TICKER_RUN = 6;
const TICKER_STOP = 1.5;

/** Glow strength without the composer, where sums of bright layers would clip to white. */
const DIRECT_GLOW = 0.3;

const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Ribbon speed (0 to 1) this many seconds after the last interaction. */
export function tickerSpeed(sinceInteraction: number): number {
  return 1 - smoothstep(TICKER_RUN, TICKER_RUN + TICKER_STOP, sinceInteraction);
}

/** The whole scene as plain three.js objects; React only hosts it. */
export class Stadium {
  readonly group = new Group();
  readonly shape: BowlShape;
  readonly seats: SeatField;
  private readonly shared: SharedUniforms;
  private readonly parts: Part[];
  private sinceInteraction = Infinity;

  constructor(venue: Venue, availability: Uint8Array, event?: EventInfo) {
    this.shape = getBowlShape(venue.config);
    this.shared = createSharedUniforms(this.shape);
    this.seats = new SeatField(venue, this.shared, availability);
    this.parts = [
      createExterior(this.shape, this.shared),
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

  /** Any input keeps the ribbon text running for a few more seconds. */
  touch(): void {
    this.sinceInteraction = 0;
  }

  /**
   * Advances the scene for this camera. Returns whether something is still changing on its own;
   * when it is not, the caller may stop drawing.
   */
  update(camera: PerspectiveCamera, dt: number, animate: boolean): boolean {
    const { roof, parapet } = this.shape;
    const y = camera.position.y;
    this.shared.uEye.value.copy(camera.position);
    this.shared.uInside.value = 1 - smoothstep(roof.outerY - 2, parapet.y + 55, y);
    this.shared.uRoof.value = 1 - smoothstep(roof.innerY - 1, roof.innerY + 34, y);
    const fading = this.seats.update(camera.position, dt);
    this.sinceInteraction += dt;
    // From above the text is a few pixels tall: not worth keeping the GPU awake for.
    const readable = this.shape.textRing !== null && this.shared.uInside.value > 0.5;
    const speed = animate && readable ? tickerSpeed(this.sinceInteraction) : 0;
    this.shared.uTicker.value += speed * TICKER_SPEED * dt;
    return fading || speed > 0;
  }

  dispose(): void {
    for (const p of this.parts) p.dispose();
    this.seats.dispose();
  }
}
