import {
  getOpeningCenter,
  rowHeight,
  rowOffset,
  type TierConfig,
  type Venue,
  type VenueConfig,
} from "@seatly/venue-core";
import { AdditiveBlending, Vector4, type BufferGeometry } from "three";
import { glslColor, type SharedUniforms } from "./glsl";
import { sceneMaterial } from "./materials";
import { Part } from "./part";
import { FASCIA_HEIGHT, outlineSamples, TREAD_DROP, type BowlShape, type Ring } from "./shape";
import { ribbonTexture } from "./signs";
import { TONE, toneUniforms } from "./tone";
import { MeshBuilder, type ProfilePoint } from "./sweep";

const CONCRETE = "#7c8499";
const STAIRS = "#b9c2d6";
/** Painted steel, doors and partitions: the navy of the tickets. */
const NAVY = "#1b2747";
const RAIL_HEIGHT = 0.95;
const DOOR = { width: 1.4, height: 2.1 };
/** Height of the walls around an entrance above the rows beside them. */
const UPSTAND = 0.55;

/** An entrance cut into the rows of a section: a level floor that ends at a lit doorway. */
type Entrance = {
  tier: TierConfig;
  rowFrom: number;
  /** First row above the doorway. */
  rowTo: number;
  /** Perimeter range of the cut and its middle. */
  from: number;
  to: number;
  middle: number;
  /** Offsets of the open end and of the wall with the door. */
  front: number;
  back: number;
  floor: number;
  width: number;
};

/** Stairs fill the aisle between sections except a hand's width; 0 when nobody fits in it. */
export function stairWidth(config: VenueConfig): number {
  const width = Math.min(1.05, config.sectionGap - 0.15);
  return width >= 0.5 ? width : 0;
}

/** Entrances ring by ring, from the lowest up, each ring in the order of the perimeter. */
export function layoutEntrances(venue: Venue, shape: BowlShape): Entrance[] {
  const out: Entrance[] = [];
  for (const { tier } of shape.rings) {
    const half = tier.rowDepth / 2;
    for (const section of venue.config.sections) {
      const o = section.opening;
      if (section.tierId !== tier.id || !o) continue;
      const middle = getOpeningCenter(venue.config, section, shape.outline)!;
      const offset = rowOffset(tier, (o.rowFrom + o.rowTo - 1) / 2);
      const arc = shape.outline.arcLength(0, middle, offset);
      const at = (d: number) => shape.outline.paramAtArc(arc + d, offset);
      out.push({
        tier,
        rowFrom: o.rowFrom,
        rowTo: o.rowTo,
        from: at(-o.width / 2 + 0.1),
        to: at(o.width / 2 - 0.1),
        middle,
        front: rowOffset(tier, o.rowFrom) + half,
        back: rowOffset(tier, o.rowTo - 1) + half,
        floor: rowHeight(tier, o.rowFrom) - TREAD_DROP,
        width: o.width,
      });
    }
  }
  const order = new Map(shape.rings.map((ring, i) => [ring.tier, i]));
  return out.sort((a, b) => order.get(a.tier)! - order.get(b.tier)! || a.from - b.from);
}

/** Front wall, then one tread and one riser per row; `cut` levels the rows of an entrance. */
function terraceProfile(ring: Ring, cut?: Entrance): ProfilePoint[] {
  const { tier } = ring;
  const half = tier.rowDepth / 2;
  const profile: ProfilePoint[] = [[ring.front, ring.fasciaBottom]];
  for (let r = 0; r < tier.rowCount; r++) {
    if (cut && r > cut.rowFrom && r < cut.rowTo) continue;
    const y = rowHeight(tier, r) - TREAD_DROP;
    profile.push([rowOffset(tier, r) - half, y]);
    profile.push([cut && r === cut.rowFrom ? cut.back : rowOffset(tier, r) + half, y]);
  }
  return profile;
}

function terraces(
  part: Part,
  shape: BowlShape,
  shared: SharedUniforms,
  entrances: Entrance[],
): void {
  const samples = outlineSamples(shape.config, 16, 2);
  for (const ring of shape.rings) {
    const { tier } = ring;
    const b = new MeshBuilder();
    const run = (from: number, to: number, cut?: Entrance) => {
      const inside = samples.filter((u) => u > from && u < to);
      b.sweep(shape.outline, [from, ...inside, to], terraceProfile(ring, cut));
    };
    let cursor = 0;
    for (const e of entrances) {
      if (e.tier !== tier) continue;
      run(cursor, e.from);
      run(e.from, e.to, e);
      cursor = e.to;
    }
    run(cursor, 1);
    const material = sceneMaterial({
      shared,
      uniforms: {
        uRing: { value: new Vector4(ring.front, tier.rowDepth, ring.bottom, tier.rowRise) },
        ...toneUniforms(shape, tier.id),
      },
      header: /* glsl */ `uniform vec4 uRing;${TONE}`,
      fragment: /* glsl */ `
  float o = bowlOffset(vWorld.xz) - uRing.x;
  float row = o / uRing.y;
  float inRow = fract(row);
  bool tread = vNormal.y > 0.5;
  // Chairs shade the back of their tread and the riser behind them.
  float ao = tread ? 1.0 - 0.72 * smoothstep(0.12, 0.45, inRow) : 0.42;
  if (vWorld.y < uRing.z - 0.05) ao = 0.8;
  // Rows thinner than a few pixels melt into their average instead of shimmering.
  float blur = smoothstep(0.25, 0.9, fwidth(row));
  ao = mix(ao, 0.5, blur);
  // The floor of an entrance lies deeper than the row it cuts through.
  float pit = tread ? smoothstep(0.15, 0.4, uRing.z + floor(row) * uRing.w - vWorld.y) : 0.0;
  vec3 base = ${glslColor(CONCRETE, 0.8)} * (0.9 + 0.2 * noise2(vWorld.xz * 1.7));
  // From far above, gaps between chairs read as part of the seating color.
  float seating = mix(0.85, 0.25, uInside) * step(uRing.z - 0.05, vWorld.y) * (1.0 - pit);
  base = mix(base, seatTone(vWorld) * 1.5, seating);
  ao = mix(ao, 0.3, pit);
  color = base * stadiumLight(vWorld, vNormal, ao) * mix(0.5, 1.0, ao);
  color = fromAbove(color, vWorld, normalize(vec3(vNormal.x, 1.5, vNormal.z)));
  color += ${glslColor("#ffd9b0")} * pit * 0.10 * uInside;`,
    });
    part.add(b.build(), material);
  }
}

/** Stairs on every section boundary: a half step per row, in pale concrete. */
function stairs(part: Part, venue: Venue, shape: BowlShape, shared: SharedUniforms): void {
  const b = new MeshBuilder();
  const w = stairWidth(venue.config) / 2;
  if (w === 0) return;
  for (const { tier } of shape.rings) {
    const half = tier.rowDepth / 2;
    for (const section of venue.config.sections) {
      if (section.tierId !== tier.id) continue;
      const u = section.span.from;
      const n = shape.outline.normal(u);
      const quad = (o0: number, y0: number, o1: number, y1: number, nOut: number, nUp: number) => {
        const p = shape.outline.point(u, o0);
        const q = shape.outline.point(u, o1);
        // Left edge first when seen from the pitch: right is the direction of growing u.
        const v = (at: { x: number; z: number }, y: number, side: number, across: number) =>
          b.vertex(
            at.x - n.z * w * side,
            y,
            at.z + n.x * w * side,
            n.x * nOut,
            nUp,
            n.z * nOut,
            across,
            y,
          );
        const i = v(p, y0, -1, 0);
        const j = v(p, y0, 1, 1);
        const k = v(q, y1, -1, 0);
        const l = v(q, y1, 1, 1);
        b.triangle(i, j, k);
        b.triangle(j, l, k);
      };
      for (let r = 0; r < tier.rowCount; r++) {
        const o = rowOffset(tier, r);
        const y = rowHeight(tier, r) + 0.01;
        const mid = y + tier.rowRise / 2;
        quad(o - half, y, o, y, 0, 1);
        quad(o - 0.01, y, o - 0.01, mid, -1, 0);
        if (r === tier.rowCount - 1) continue;
        quad(o - 0.01, mid, o + half, mid, 0, 1);
        quad(o + half - 0.02, mid, o + half - 0.02, y + tier.rowRise, -1, 0);
      }
    }
  }
  const material = sceneMaterial({
    shared,
    fragment: /* glsl */ `
  // A painted nosing on every step edge.
  float edge = smoothstep(0.42, 0.5, abs(vUv.x - 0.5));
  vec3 base = ${glslColor(STAIRS)} * (0.86 + 0.14 * noise2(vWorld.xz * 6.0)) * (1.0 - 0.45 * edge);
  float ao = vNormal.y > 0.5 ? 1.0 : 0.7;
  color = base * stadiumLight(vWorld, vNormal, ao) * mix(0.52, 0.72, uInside) * mix(0.62, 1.0, ao);`,
  });
  part.add(b.build(), material);
}

/** Side walls, the wall over the door and the doorway itself. The cut is open to the sky. */
export function entranceGeometry(
  shape: BowlShape,
  all: readonly Entrance[],
): { walls: BufferGeometry; doors: BufferGeometry } {
  const walls = new MeshBuilder();
  const doors = new MeshBuilder();
  for (const e of all) {
    const n = shape.outline.normal(e.middle);
    const { tier } = e;
    const slope = tier.rowRise / tier.rowDepth;
    // Upstand around the cut, following the rake of the rows.
    const topAt = (offset: number) => e.floor + (offset - e.front) * slope + tier.rowRise + UPSTAND;
    const at = (offset: number, lateral: number, y: number) => {
      const p = shape.outline.point(e.middle, offset);
      return walls.vertex(
        p.x - n.z * lateral,
        y,
        p.z + n.x * lateral,
        0,
        1,
        0,
        e.back - offset,
        y - e.floor,
      );
    };
    const w = e.width / 2;
    for (const side of [-1, 1] as const) {
      const [a, b] = [side * (w - 0.2), side * w];
      const corner = (offset: number, lateral: number) => [
        at(offset, lateral, e.floor - 0.05),
        at(offset, lateral, topAt(offset)),
      ];
      const [fa, fb] = [corner(e.front, a), corner(e.front, b)];
      const [ba, bb] = [corner(e.back, a), corner(e.back, b)];
      const quad = (i: number, j: number, k: number, l: number) =>
        side === 1 ? walls.hardQuad(l, k, j, i) : walls.hardQuad(i, j, k, l);
      quad(fa[0]!, ba[0]!, ba[1]!, fa[1]!);
      quad(bb[0]!, fb[0]!, fb[1]!, bb[1]!);
      quad(fb[0]!, fa[0]!, fa[1]!, fb[1]!);
      quad(fa[1]!, ba[1]!, bb[1]!, fb[1]!);
    }
    const yaw = Math.atan2(-n.x, -n.z);
    const place = (offset: number): [number, number] => {
      const p = shape.outline.point(e.middle, offset);
      return [p.x, p.z];
    };
    const [x, z] = place(e.back - 0.05);
    walls.box([x, e.floor, z], [e.width, topAt(e.back) - e.floor, 0.2], yaw);
    const height = Math.min(DOOR.height, topAt(e.back) - e.floor - 0.35);
    const [dx, dz] = place(e.back - 0.17);
    doors.box([dx, e.floor + 0.01, dz], [DOOR.width, height, 0.02], yaw);
  }
  return { walls: walls.build(), doors: doors.build() };
}

function entranceWalls(part: Part, shape: BowlShape, shared: SharedUniforms, all: Entrance[]) {
  if (all.length === 0) return;
  const { walls, doors } = entranceGeometry(shape, all);
  part.add(
    walls,
    sceneMaterial({
      shared,
      fragment: /* glsl */ `
  vec3 base = ${glslColor(NAVY)} * (vNormal.y > 0.5 ? 2.2 : 1.4);
  // Light from the doorway washes the inner faces.
  float wash = exp(-max(vUv.x, 0.0) * 0.8) * exp(-max(vUv.y - 1.6, 0.0) * 1.4);
  color = base * (stadiumLight(vWorld, vNormal, 0.7) * 0.7 + vec3(1.0, 0.72, 0.5) * wash * 0.32 * uInside);`,
    }),
  );
  part.add(
    doors,
    sceneMaterial({
      shared,
      fragment: /* glsl */ `
  float up = clamp(vUv.y / 2.0, 0.0, 1.0);
  color = mix(${glslColor("#ff9a6a")}, ${glslColor("#ffe6c8")}, up) * mix(0.45, 1.0, uInside);`,
    }),
  );
}

/** The space between rings: lit boxes with partitions, or a dim standing concourse. */
function gaps(part: Part, shape: BowlShape, shared: SharedUniforms): void {
  const samples = outlineSamples(shape.config, 16, 2);
  shape.rings.forEach((ring, i) => {
    const { gap } = ring;
    const below = shape.rings[i - 1];
    if (!below) return;
    const walkway: ProfilePoint[] = [
      [below.back, below.top - TREAD_DROP],
      [Math.max(ring.front, below.back), below.top - TREAD_DROP],
    ];
    if (!gap) {
      const g = new MeshBuilder().sweep(shape.outline, samples, walkway);
      if (g.triangleCount === 0) return;
      const fragment = `color = ${glslColor("#2a3350")} * stadiumLight(vWorld, vNormal, 0.6);`;
      part.add(g.build(), sceneMaterial({ shared, fragment }));
      return;
    }
    const hospitality = gap.kind === "hospitality";
    const boxWidth = shape.config.presentation?.hospitality?.boxWidth ?? 4;
    const g = new MeshBuilder()
      .sweep(
        shape.outline,
        samples,
        [
          ...walkway,
          [gap.front, gap.floor],
          [gap.back, gap.floor],
          [gap.back, gap.ceiling],
          [ring.front, gap.ceiling],
        ],
        gap.front,
      )
      .build();
    // One cell per box, measured along the open side, where the partitions are spaced.
    const perimeter = shape.outline.perimeter(gap.front);
    const cells = Math.max(1, Math.round(perimeter / boxWidth));
    const cell = /* glsl */ `
  float cellId = floor(vUv.x * ${(cells / perimeter).toFixed(6)});
  float lit = 0.55 + 0.75 * hash11(cellId + 3.0);
  if (hash11(cellId + 91.0) < 0.12) lit *= 0.25;`;
    part.add(
      g,
      sceneMaterial({
        shared,
        fragment: hospitality
          ? /* glsl */ `
  ${cell}
  float depth = clamp((bowlOffset(vWorld.xz) - ${gap.front.toFixed(3)}) / ${(gap.back - gap.front).toFixed(3)}, 0.0, 1.0);
  float up = clamp((vWorld.y - ${gap.floor.toFixed(3)}) / ${(gap.ceiling - gap.floor).toFixed(3)}, 0.0, 1.0);
  // Lounges behind glass: each one keeps its own lamps, from amber to cool white.
  float mood = hash11(cellId + 47.0);
  vec3 lampColor = mix(${glslColor("#ff9a5c")}, ${glslColor("#ffe2c0")}, smoothstep(0.1, 0.7, mood));
  lampColor = mix(lampColor, ${glslColor("#a9d8ee")}, step(0.86, mood));
  // Guests along the glass, the bar behind them, a line of lamps at the ceiling.
  float guest = hash11(floor(vUv.x / 0.8) + 5.0);
  float body = abs(fract(vUv.x / 0.8) - 0.5) * 0.8;
  float people = step(0.45, guest) * step(body, 0.22) * step(up, 0.50 + 0.10 * guest);
  people *= 1.0 - smoothstep(0.3, 0.8, fwidth(vUv.x / 0.8));
  float counter = 1.0 - smoothstep(0.30, 0.34, up);
  float glow = vNormal.y < -0.5 ? 0.8 : mix(0.8, 0.34, counter) + 0.9 * smoothstep(0.86, 0.92, up);
  glow *= 1.0 - 0.78 * people * step(abs(vNormal.y), 0.5);
  glow *= vNormal.y > 0.5 ? 0.35 : 1.0;
  color = lampColor * lit * glow * mix(0.6, 1.45, uInside) * mix(0.55, 1.0, depth);
  if (vWorld.y < ${(gap.floor - 0.02).toFixed(3)}) color = ${glslColor("#2a3350")} * stadiumLight(vWorld, vNormal, 0.6);`
          : /* glsl */ `
  float dots = smoothstep(0.42, 0.5, abs(fract(vUv.x / 6.0) - 0.5));
  color = ${glslColor("#2f3a5c")} * stadiumLight(vWorld, vNormal, 0.35) * 0.7;
  if (vNormal.y < -0.5) color += vec3(1.0, 0.72, 0.48) * dots * 0.5;`,
      }),
    );
    if (!hospitality) return;
    const walls = new MeshBuilder();
    for (let c = 0; c < cells; c++) {
      const u = shape.outline.paramAtArc((c / cells) * perimeter, gap.front);
      const n = shape.outline.normal(u);
      // Only the back is divided: the front is one long lounge along the glass.
      const depth = (gap.back - gap.front) * 0.45;
      const p = shape.outline.point(u, gap.back - depth / 2);
      walls.box(
        [p.x, gap.floor, p.z],
        [0.14, gap.ceiling - gap.floor, depth],
        Math.atan2(-n.x, -n.z),
      );
    }
    part.add(
      walls.build(),
      sceneMaterial({
        shared,
        fragment: /* glsl */ `
  float up = clamp((vWorld.y - ${gap.floor.toFixed(3)}) / ${(gap.ceiling - gap.floor).toFixed(3)}, 0.0, 1.0);
  color = ${glslColor(NAVY)} * mix(0.6, 1.6, up) + ${glslColor("#ff9a5c")} * 0.05 * up;`,
      }),
    );
  });
}

/** LED band on the front of each raised ring: scrolling text or a dashed light line. */
function ribbons(part: Part, shape: BowlShape, shared: SharedUniforms): void {
  const messages = shape.config.presentation?.ribbon ?? [shape.config.name.toUpperCase()];
  const { texture, meters } = ribbonTexture(messages);
  part.own(texture);
  const samples = outlineSamples(shape.config, 16, 1);
  shape.rings.forEach((ring, i) => {
    if (i === 0) return;
    const y = ring.bottom - FASCIA_HEIGHT + 0.12;
    const height = FASCIA_HEIGHT - 0.34;
    const offset = ring.front - 0.05;
    const g = new MeshBuilder()
      .sweep(shape.outline, samples, [
        [offset, y],
        [offset, y + height],
      ])
      .build();
    const perimeter = shape.outline.perimeter(offset);
    const loops = Math.max(1, Math.round(perimeter / meters));
    const text = i === shape.textRing;
    part.add(
      g,
      sceneMaterial({
        shared,
        uniforms: { uText: { value: texture } },
        header: "uniform sampler2D uText;",
        fragment: text
          ? /* glsl */ `
  float x = vUv.x / ${perimeter.toFixed(3)} * ${loops.toFixed(1)};
  float y = vUv.y / ${height.toFixed(3)};
  // Pixel grid of the panel, only where it is wider than the screen's own pixels.
  vec2 led = vUv / 0.05;
  vec2 dots = 1.0 - smoothstep(0.25, 0.5, abs(fract(led) - 0.5));
  float grid = mix(dots.x * dots.y * 1.5, 1.0, smoothstep(0.25, 0.7, fwidth(led.x)));
  vec3 panel = texture2D(uText, vec2(x + uTicker / ${meters.toFixed(3)}, y)).rgb;
  color = panel * grid * mix(0.75, 1.25, uInside);`
          : /* glsl */ `
  float y = vUv.y / ${height.toFixed(3)};
  float dash = step(0.3, fract(vUv.x / 2.4)) * (1.0 - smoothstep(0.06, 0.1, abs(y - 0.62)));
  color = ${glslColor(NAVY)} * stadiumLight(vWorld, vNormal, 0.7)
    + ${glslColor("#cfeaf5")} * dash * mix(0.7, 0.9, uInside);`,
      }),
    );
  });
}

/** Front rails of the raised rings: a bar, posts and a faint glass panel. */
function rails(part: Part, shape: BowlShape, shared: SharedUniforms): void {
  const samples = outlineSamples(shape.config, 12, 1);
  const metal = new MeshBuilder();
  const glass = new MeshBuilder();
  for (const ring of shape.rings) {
    const o = ring.front + 0.04;
    const y = ring.bottom + RAIL_HEIGHT;
    metal.sweep(shape.outline, samples, [
      [o - 0.03, y - 0.05],
      [o - 0.03, y],
      [o + 0.03, y],
    ]);
    metal.sweep(shape.outline, samples, [
      [o + 0.03, y],
      [o + 0.03, y - 0.05],
    ]);
    const perimeter = shape.outline.perimeter(o);
    const posts = Math.round(perimeter / 2.6);
    for (let i = 0; i < posts; i++) {
      const p = shape.outline.point(shape.outline.paramAtArc((i / posts) * perimeter, o), o);
      metal.bar([p.x, ring.bottom - 0.2, p.z], [p.x, y - 0.02, p.z], 0.045);
    }
    glass.sweep(shape.outline, samples, [
      [o, ring.bottom],
      [o, y - 0.05],
    ]);
  }
  part.add(
    metal.build(),
    sceneMaterial({
      shared,
      fragment: /* glsl */ `color = ${glslColor("#b4bdd0")} * stadiumLight(vWorld, vNormal, 0.9) * 0.6;`,
    }),
  );
  part.add(
    glass.build(),
    sceneMaterial({
      shared,
      haze: false,
      fragment: /* glsl */ `color = vec3(0.35, 0.42, 0.5) * 0.10 * uInside;`,
      params: { transparent: true, blending: AdditiveBlending, depthWrite: false, side: 2 },
    }),
    3,
  );
}

/** Fabric over the rows a section does not use, as clubs do behind their accessible areas. */
function covers(part: Part, venue: Venue, shape: BowlShape, shared: SharedUniforms): void {
  const margin = venue.config.sectionGap / 2 + 0.045;
  for (const { tier } of shape.rings) {
    const b = new MeshBuilder();
    const half = tier.rowDepth / 2;
    for (const section of venue.config.sections) {
      if (section.tierId !== tier.id || !section.rowRange) continue;
      const used = [section.rowRange.from, Math.min(section.rowRange.to, tier.rowCount)] as const;
      for (const [from, to] of [[0, used[0]] as const, [used[1], tier.rowCount] as const]) {
        if (to <= from) continue;
        const at = (row: number, shift: number) => rowOffset(tier, row) + shift;
        const middle = at((from + to - 1) / 2, 0);
        const start = shape.outline.arcLength(0, section.span.from, middle);
        const arc = shape.outline.arcLength(section.span.from, section.span.to, middle);
        const u0 = shape.outline.paramAtArc(start + margin, middle);
        const u1 = shape.outline.paramAtArc(start + arc - margin, middle);
        const samples = Array.from({ length: 5 }, (_, i) => u0 + ((u1 - u0) * i) / 4);
        const low = rowHeight(tier, from);
        const high = rowHeight(tier, to - 1);
        b.sweep(shape.outline, samples, [
          [at(from, -half + 0.05), low],
          [at(from, -half + 0.05), low + 0.5],
          [at(to - 1, half - 0.05), high + 0.5 + tier.rowRise],
        ]);
      }
    }
    if (b.triangleCount === 0) continue;
    part.add(
      b.build(),
      sceneMaterial({
        shared,
        uniforms: toneUniforms(shape, tier.id),
        header: TONE,
        fragment: /* glsl */ `
  // Panels sewn along the slope; the cloth sags a little between the ropes.
  float seam = abs(fract(vUv.x / 1.6) - 0.5);
  float rope = abs(fract(vUv.y / 2.2) - 0.5);
  float stitched = smoothstep(0.47, 0.5, seam) + smoothstep(0.47, 0.5, rope);
  vec3 cloth = seatTone(vWorld) * (0.70 + 0.16 * cos(rope * 6.2832) + 0.06 * noise2(vUv * 1.3));
  color = cloth * (1.0 - 0.35 * min(stitched, 1.0)) * stadiumLight(vWorld, vNormal, 0.85);
  color = fromAbove(color, vWorld, vNormal);`,
      }),
    );
  }
}

/** Everything people sit in and walk on: terraces, stairs, entrances, boxes, ribbons, rails. */
export function createStands(venue: Venue, shape: BowlShape, shared: SharedUniforms): Part {
  const part = new Part();
  const entrances = layoutEntrances(venue, shape);
  terraces(part, shape, shared, entrances);
  stairs(part, venue, shape, shared);
  entranceWalls(part, shape, shared, entrances);
  covers(part, venue, shape, shared);
  gaps(part, shape, shared);
  ribbons(part, shape, shared);
  rails(part, shape, shared);
  return part;
}
