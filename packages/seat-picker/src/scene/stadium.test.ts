import { auroraPark, generateVenue, type VenueConfig } from "@seatly/venue-core";
import { InstancedBufferGeometry, Mesh, PerspectiveCamera, type ShaderMaterial } from "three";
import { describe, expect, it } from "vitest";
import { buildSeatStates, nearestSeats } from "./seats";
import { CITY_RUN, paceAfter, Stadium, TICKER_RUN, type Pace } from "./stadium";

/** A small bowl with none of the optional data. */
const plain: VenueConfig = {
  id: "plain",
  name: "Plain Ground",
  sport: "football",
  pitch: { length: 60, width: 40 },
  cornerRadius: 12,
  sectionGap: 0.4,
  tiers: [
    {
      id: "only",
      startOffset: 3,
      rowCount: 4,
      rowDepth: 0.8,
      rowRise: 0.4,
      baseHeight: 0.6,
      seatWidth: 0.5,
    },
  ],
  zones: [{ id: "z", name: "Zone", basePriceCents: 1000 }],
  sections: [0, 1, 2, 3].map((i) => ({
    id: `s${i}`,
    name: `Section ${i}`,
    tierId: "only",
    kind: "regular" as const,
    zoneId: "z",
    span: { from: i / 4, to: (i + 1) / 4 },
  })),
};
const low = plain.tiers[0]!;
const upper = { ...low, id: "upper", startOffset: 8, baseHeight: 7 };
const both: VenueConfig = {
  ...plain,
  tiers: [upper, low],
  sections: [
    ...plain.sections,
    ...plain.sections.map((s) => ({ ...s, id: `u${s.id}`, tierId: "upper" })),
  ],
};

const variants: Array<[name: string, config: VenueConfig]> = [
  ["one ring and no presentation", plain],
  ["two rings and no presentation", both],
  // The upper ring starts over the last rows of the lower one.
  ["an overhanging ring", { ...both, tiers: [{ ...upper, startOffset: 4.2 }, low] }],
  // The upper ring starts right at the back of the lower one, a step higher.
  ["rings without a space between them", { ...both, tiers: [{ ...upper, baseHeight: 3 }, low] }],
  ["sections in reverse", { ...auroraPark, sections: [...auroraPark.sections].reverse() }],
  ["a basketball court", { ...both, sport: "basketball" }],
];

const build = (config: VenueConfig) => {
  const venue = generateVenue(config);
  const stadium = new Stadium(venue, new Uint8Array(venue.seatCount).fill(1));
  return { venue, stadium };
};

describe("Stadium", () => {
  it.each(variants)("builds a venue with %s", (_, config) => {
    const { stadium } = build(config);
    let triangles = 0;
    stadium.group.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const g = o.geometry;
      for (const [name, a] of Object.entries(g.attributes)) {
        const values = (a as { array: ArrayLike<number> }).array;
        for (let i = 0; i < values.length; i++) {
          if (!Number.isFinite(values[i])) throw new Error(`${name} has ${values[i]}`);
        }
      }
      if (!(g instanceof InstancedBufferGeometry)) triangles += g.getIndex()!.count / 3;
      // A number that is not finite in a shader would paint the mesh black.
      const { fragmentShader, vertexShader } = o.material as Record<string, string>;
      expect(`${fragmentShader}${vertexShader}`).not.toMatch(/NaN|Infinity|undefined/);
    });
    expect(triangles).toBeGreaterThan(1000);
    stadium.dispose();
  });

  it("does not stay awake for ribbon text that is not there", () => {
    const camera = new PerspectiveCamera();
    camera.position.set(0, 3, 0);
    const running = (config: VenueConfig) => {
      const { stadium } = build(config);
      stadium.touch();
      return stadium.update(camera, 0.016, true);
    };
    expect(running(plain)).toBe("rest");
    // Without hospitality boxes the text runs on the highest ring.
    expect(running(both)).toBe("full");
  });
});

describe("the city outside", () => {
  const { stadium } = build(auroraPark);
  const above = new PerspectiveCamera();
  above.position.set(-180, 312, -232);
  const seated = new PerspectiveCamera();
  seated.position.set(0, 3, 0);
  let ground: Mesh | undefined;
  stadium.group.traverse((o) => {
    if (o instanceof Mesh && "aRect" in o.geometry.attributes) ground = o;
  });
  const clock = () => (ground!.material as ShaderMaterial).uniforms.uTraffic!.value as number;
  /** Runs the scene for some seconds; returns how soon it wants to be drawn again. */
  const run = (seconds: number, animate = true) => {
    let pace: Pace = "rest";
    for (let t = 0; t < seconds; t += 0.05) pace = stadium.update(above, 0.05, animate);
    return pace;
  };

  it("moves for a while after an interaction, then rests", () => {
    stadium.touch();
    const start = clock();
    // Small and far away: it needs no more frames than a common display shows.
    expect(run(CITY_RUN)).toBe("calm");
    expect(clock() - start).toBeCloseTo(CITY_RUN, 0);
    expect(run(4)).toBe("rest");
    const rested = clock();
    expect(run(2)).toBe("rest");
    expect(clock()).toBe(rested);
  });

  it("stands still for people who prefer less motion", () => {
    stadium.touch();
    const start = clock();
    expect(run(1, false)).toBe("rest");
    expect(clock()).toBe(start);
  });

  it("is not drawn from inside the bowl, where nobody can see it", () => {
    stadium.update(seated, 0.05, true);
    expect(ground!.parent!.visible).toBe(false);
    stadium.update(above, 0.05, true);
    expect(ground!.parent!.visible).toBe(true);
  });
});

describe("paceAfter", () => {
  it("runs for a while after an interaction, then eases to a stop", () => {
    expect(paceAfter(0, TICKER_RUN)).toBe(1);
    expect(paceAfter(TICKER_RUN, TICKER_RUN)).toBe(1);
    const easing = paceAfter(TICKER_RUN + 0.7, TICKER_RUN);
    expect(easing).toBeGreaterThan(0);
    expect(easing).toBeLessThan(1);
    expect(paceAfter(TICKER_RUN + 5, TICKER_RUN)).toBe(0);
    expect(paceAfter(Infinity, CITY_RUN)).toBe(0);
  });
});

describe("buildSeatStates", () => {
  const venue = generateVenue(plain);

  it("marks free and chosen seats, and never a taken one as chosen", () => {
    const availability = new Uint8Array(venue.seatCount).fill(1);
    availability[3] = 0;
    const s = buildSeatStates(venue, availability, [2, 3]);
    expect([...s.subarray(4 * 2, 4 * 2 + 4)]).toEqual([255, 0, 0, 128]);
    expect([...s.subarray(4 * 3, 4 * 3 + 4)]).toEqual([0, 0, 0, 0]);
    expect([...s.subarray(4 * 5, 4 * 5 + 4)]).toEqual([255, 0, 0, 0]);
  });
});

describe("nearestSeats", () => {
  it("returns the closest seats of the same ring, the seat itself first", () => {
    const venue = generateVenue(both);
    const seat = venue.sections[0]!.seatStart + 4;
    const near = nearestSeats(venue, seat, 20);
    expect(near).toHaveLength(20);
    expect(near[0]).toBe(seat);
    const p = venue.seats.positions;
    const distance = (i: number) =>
      Math.hypot(
        p[3 * i]! - p[3 * seat]!,
        p[3 * i + 1]! - p[3 * seat + 1]!,
        p[3 * i + 2]! - p[3 * seat + 2]!,
      );
    for (let i = 1; i < near.length; i++) {
      expect(distance(near[i]!)).toBeGreaterThanOrEqual(distance(near[i - 1]!) - 1e-6);
      expect(venue.sections[venue.seats.sectionIndex[near[i]!]!]!.tierId).toBe("only");
    }
  });
});
