import { rowHeight, rowOffset, type Venue } from "@seatly/venue-core";
import { AdditiveBlending, Color, Vector4 } from "three";
import { glslColor, type SharedUniforms } from "./glsl";
import { sceneMaterial } from "./materials";
import { Part } from "./part";
import { FASCIA_HEIGHT, outlineSamples, TREAD_DROP, type BowlShape, type Ring } from "./shape";
import { ribbonTexture } from "./signs";
import { MeshBuilder, type ProfilePoint } from "./sweep";

const CONCRETE = "#8a7a74";
const STAIRS = "#d9bfae";
const STAIR_WIDTH = 1.05;
const RAIL_HEIGHT = 0.95;
const DOOR = { width: 1.5, height: 2.1 };

/** Front wall, then one tread and one riser per row. */
function terraceProfile(ring: Ring): ProfilePoint[] {
  const { tier } = ring;
  const half = tier.rowDepth / 2;
  const profile: ProfilePoint[] = [[ring.front, ring.fasciaBottom]];
  for (let r = 0; r < tier.rowCount; r++) {
    const o = rowOffset(tier, r);
    const y = rowHeight(tier, r) - TREAD_DROP;
    profile.push([o - half, y], [o + half, y]);
  }
  return profile;
}

function terraces(part: Part, shape: BowlShape, shared: SharedUniforms): void {
  const samples = outlineSamples(shape.config, 16, 2);
  const look = shape.config.presentation;
  for (const ring of shape.rings) {
    const g = new MeshBuilder().sweep(shape.outline, samples, terraceProfile(ring)).build();
    const { tier } = ring;
    const material = sceneMaterial({
      shared,
      uniforms: {
        uRing: { value: new Vector4(ring.front, tier.rowDepth, ring.bottom, tier.rowRise) },
        uSeat: { value: new Color(look?.seatColors[tier.id] ?? "#1f7f82") },
      },
      header: /* glsl */ `uniform vec4 uRing; uniform vec3 uSeat;`,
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
  vec3 base = ${glslColor(CONCRETE, 0.8)} * (0.9 + 0.2 * noise2(vWorld.xz * 1.7));
  // From far above, gaps between chairs read as part of the seating color.
  base = mix(base, uSeat * 1.5, mix(0.72, 0.25, uInside) * step(uRing.z - 0.05, vWorld.y));
  color = base * stadiumLight(vWorld, vNormal, ao) * mix(0.5, 1.0, ao);`,
    });
    part.add(g, material);
  }
}

/** Stairs on every section boundary: a half step per row, in pale concrete. */
function stairs(part: Part, venue: Venue, shape: BowlShape, shared: SharedUniforms): void {
  const b = new MeshBuilder();
  const w = STAIR_WIDTH / 2;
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
  color = base * stadiumLight(vWorld, vNormal, ao) * mix(1.0, 0.72, uInside) * mix(0.62, 1.0, ao);`,
  });
  part.add(b.build(), material);
}

/** Entrances cut into the sections: a concrete hood with a lit doorway facing the pitch. */
function entrances(part: Part, venue: Venue, shape: BowlShape, shared: SharedUniforms): void {
  const walls = new MeshBuilder();
  const light = new MeshBuilder();
  for (const { tier } of shape.rings) {
    const half = tier.rowDepth / 2;
    for (const section of venue.config.sections) {
      const o = section.opening;
      if (section.tierId !== tier.id || !o) continue;
      // The seats leave the gap in the middle of the arc at the opening's own offset.
      const middleOffset = rowOffset(tier, (o.rowFrom + o.rowTo - 1) / 2);
      const { from, to } = section.span;
      const arc =
        shape.outline.arcLength(0, from, middleOffset) +
        shape.outline.arcLength(from, to, middleOffset) / 2;
      const u = shape.outline.paramAtArc(arc, middleOffset);
      const n = shape.outline.normal(u);
      const yaw = Math.atan2(-n.x, -n.z);
      const front = rowOffset(tier, o.rowFrom) + half;
      const back = rowOffset(tier, o.rowTo - 1) + half;
      const floor = rowHeight(tier, o.rowFrom);
      const top = rowHeight(tier, o.rowTo - 1) + 0.95;
      const width = o.width - 0.3;
      const place = (offset: number, lateral: number): [number, number] => {
        const p = shape.outline.point(u, offset);
        return [p.x - n.z * lateral, p.z + n.x * lateral];
      };
      const depth = back - front;
      const doorHeight = Math.min(DOOR.height, top - floor - 0.3);
      const jamb = (width - DOOR.width) / 2;
      // Two side walls, the lintel over the door and the roof slab, leaving the doorway open.
      for (const side of [-1, 1]) {
        const [x, z] = place(front + depth / 2, (side * (width - jamb)) / 2);
        walls.box([x, floor, z], [jamb, top - floor, depth], yaw);
      }
      const [lx, lz] = place(front + depth / 2, 0);
      walls.box([lx, floor + doorHeight, lz], [DOOR.width, top - floor - doorHeight, depth], yaw);
      // Bright corridor a little inside the opening.
      const [dx, dz] = place(front + 0.55, 0);
      light.box([dx, floor + 0.01, dz], [DOOR.width, doorHeight, 0.02], yaw);
    }
  }
  if (walls.triangleCount === 0) return;
  part.add(
    walls.build(),
    sceneMaterial({
      shared,
      fragment: /* glsl */ `
  vec3 base = ${glslColor("#5d4a44")};
  color = base * stadiumLight(vWorld, vNormal, 0.8);`,
    }),
  );
  part.add(
    light.build(),
    sceneMaterial({
      shared,
      fragment: /* glsl */ `
  float up = clamp(vUv.y / 2.1, 0.0, 1.0);
  color = mix(${glslColor("#c98a5c")}, ${glslColor("#ffe6cc")}, up) * mix(0.55, 1.15, uInside);`,
    }),
  );
}

/** The space between rings: lit boxes with partitions, or a dim standing concourse. */
function gaps(part: Part, shape: BowlShape, shared: SharedUniforms): void {
  const samples = outlineSamples(shape.config, 16, 2);
  shape.rings.forEach((ring, i) => {
    const { gap } = ring;
    if (!gap) return;
    const below = shape.rings[i - 1]!;
    const hospitality = gap.kind === "hospitality";
    const boxWidth = shape.config.presentation?.hospitality?.boxWidth ?? 4;
    const g = new MeshBuilder()
      .sweep(shape.outline, samples, [
        [below.back, below.top - TREAD_DROP],
        [gap.front, below.top - TREAD_DROP],
        [gap.front, gap.floor],
        [gap.back, gap.floor],
        [gap.back, gap.ceiling],
        [gap.front, gap.ceiling],
      ])
      .build();
    // One cell per box, measured where the partitions stand.
    const cells = Math.round(shape.outline.perimeter(gap.front) / boxWidth);
    const cell = /* glsl */ `
  float share = vUv.x / ${shape.outline.perimeter(gap.back).toFixed(3)};
  float cellId = floor(share * ${cells.toFixed(1)});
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
  vec3 wood = ${glslColor("#c4844f")} * (0.85 + 0.25 * noise2(vec2(vUv.x * 0.4, vUv.y * 9.0)));
  float glow = vNormal.y < -0.5 ? 1.25 : mix(0.35, 1.1, up * up) * mix(0.45, 1.0, depth);
  color = wood * lit * glow * mix(0.55, 1.35, uInside);
  if (vWorld.y < ${(gap.floor - 0.02).toFixed(3)}) color = ${glslColor("#3c322f")} * stadiumLight(vWorld, vNormal, 0.6);`
          : /* glsl */ `
  float dots = smoothstep(0.42, 0.5, abs(fract(vUv.x / 6.0) - 0.5));
  color = ${glslColor("#4a3b36")} * stadiumLight(vWorld, vNormal, 0.35) * 0.7;
  if (vNormal.y < -0.5) color += vec3(1.0, 0.72, 0.48) * dots * 0.5;`,
      }),
    );
    if (!hospitality) return;
    const walls = new MeshBuilder();
    for (let c = 0; c < cells; c++) {
      const u = shape.outline.paramAtArc(
        (c / cells) * shape.outline.perimeter(gap.front),
        gap.front,
      );
      const n = shape.outline.normal(u);
      const depth = gap.back - gap.front - 0.5;
      const p = shape.outline.point(u, gap.front + 0.4 + depth / 2);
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
  color = ${glslColor("#dba070")} * mix(0.28, 1.0, up) * mix(0.5, 1.25, uInside);`,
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
  shape.rings.forEach((ring) => {
    if (!ring.gap) return;
    const y = ring.fasciaBottom + 0.12;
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
    const text = ring.gap.kind === "hospitality";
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
  float ink = texture2D(uText, vec2(x + uTicker / ${meters.toFixed(3)}, y)).r;
  // Pixel grid of the panel, only where it is wider than the screen's own pixels.
  vec2 led = vUv / 0.05;
  vec2 dots = smoothstep(0.5, 0.25, abs(fract(led) - 0.5));
  float grid = mix(dots.x * dots.y * 1.5, 1.0, smoothstep(0.25, 0.7, fwidth(led.x)));
  color = vec3(0.006, 0.006, 0.009) + ${glslColor("#ffb347")} * ink * grid * mix(0.9, 1.75, uInside);
  float frame = smoothstep(0.46, 0.5, abs(y - 0.5));
  color += ${glslColor("#ffcf94")} * frame * mix(0.35, 0.12, uInside);`
          : /* glsl */ `
  float y = vUv.y / ${height.toFixed(3)};
  float dash = step(0.3, fract(vUv.x / 2.4)) * smoothstep(0.1, 0.06, abs(y - 0.62));
  color = ${glslColor("#1a1416")} * stadiumLight(vWorld, vNormal, 0.7)
    + ${glslColor("#ffe2c4")} * dash * mix(1.0, 1.5, uInside);`,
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
      fragment: /* glsl */ `color = ${glslColor("#b9b2ae")} * stadiumLight(vWorld, vNormal, 0.9) * 0.6;`,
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

/** Everything people sit in and walk on: terraces, stairs, entrances, boxes, ribbons, rails. */
export function createStands(venue: Venue, shape: BowlShape, shared: SharedUniforms): Part {
  const part = new Part();
  terraces(part, shape, shared);
  stairs(part, venue, shape, shared);
  entrances(part, venue, shape, shared);
  gaps(part, shape, shared);
  ribbons(part, shape, shared);
  rails(part, shape, shared);
  return part;
}
