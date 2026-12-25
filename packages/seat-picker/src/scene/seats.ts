import { buildMosaicMask, type Venue } from "@seatly/venue-core";
import {
  BackSide,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Sphere,
  Vector2,
  Vector3,
} from "three";
import { MAX_SELECTED_SEATS } from "../interaction/store";
import { glslColor, OUTPUT, type SharedUniforms } from "./glsl";
import { COMMON_VERTEX } from "./materials";
import { buildSeatGeometry, type SeatDetail } from "./seat-geometry";

/** DESIGN.md tokens. */
const FREE = "#34d399";
const ACCESSIBLE = "#9d6bff";
const SELECTED = "#3b82f6";
const OUTLINE = "#e6f0ff";
const DEFAULT_SEAT = "#1f7f82";

/** Values of the fourth state byte; 0 is a plain seat. */
const CHOSEN = 128;
const HIDDEN = 255;

/** Seconds for a highlight to appear or fade. */
const FADE = 0.22;

/** Per-seat state bytes: free, accessible, part of the mosaic, and chosen or hidden. */
export function buildSeatStates(
  venue: Venue,
  availability: Uint8Array,
  selected: readonly number[],
  mosaic: Uint8Array,
): Uint8Array {
  const out = new Uint8Array(venue.seatCount * 4);
  for (let i = 0; i < venue.seatCount; i++) {
    out[4 * i] = availability[i] === 0 ? 0 : 255;
    out[4 * i + 1] = venue.seats.accessible[i] === 0 ? 0 : 255;
    out[4 * i + 2] = mosaic[i] === 0 ? 0 : 255;
  }
  for (const i of selected) if (availability[i] !== 0) out[4 * i + 3] = CHOSEN;
  return out;
}

/** Indices of the `count` seats nearest to `seat` in the same ring, nearest first. */
export function nearestSeats(venue: Venue, seat: number, count: number): number[] {
  const p = venue.seats.positions;
  const tierId = venue.sections[venue.seats.sectionIndex[seat]!]!.tierId;
  const [x, y, z] = [p[3 * seat]!, p[3 * seat + 1]!, p[3 * seat + 2]!];
  const reach = 14;
  const found: Array<[index: number, distance: number]> = [];
  for (const s of venue.sections) {
    if (s.tierId !== tierId) continue;
    for (let i = s.seatStart; i < s.seatStart + s.seatCount; i++) {
      const dx = p[3 * i]! - x;
      const dz = p[3 * i + 2]! - z;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
      const dy = p[3 * i + 1]! - y;
      found.push([i, dx * dx + dy * dy + dz * dz]);
    }
  }
  found.sort((a, b) => a[1] - b[1]);
  return found.slice(0, count).map(([i]) => i);
}

const PLACE = /* glsl */ `
attribute vec4 aSeat;
attribute vec4 aState;

/**
 * From above, rows close up into bands of color, so the name reads as letters and not as stripes.
 * A chosen chair stands out by its size too.
 */
vec3 swell(vec3 v, float chosen) {
  v.xz *= mix(vec2(1.13, 1.45), vec2(1.0), uInside);
  return v * (1.0 + 0.12 * chosen);
}

/** Seat frame to world: yaw about y, then the seat position. */
vec3 turn(vec3 v) {
  float s = sin(aSeat.w);
  float c = cos(aSeat.w);
  return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s);
}
`;

function seatMaterial(
  shared: SharedUniforms,
  own: Record<string, { value: unknown }>,
  color: Color,
  mosaic: Color,
): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: { ...shared, ...own, uSeatColor: { value: color }, uMosaicColor: { value: mosaic } },
    vertexShader: /* glsl */ `
${COMMON_VERTEX}
${PLACE}
attribute float aSection;
uniform vec2 uHover[2];
uniform vec2 uFocus[2];
uniform vec3 uSeatColor;
uniform vec3 uMosaicColor;
varying vec3 vColor;

float amountOf(vec2 slots[2]) {
  float a = 0.0;
  for (int i = 0; i < 2; i++) {
    if (abs(aSection - slots[i].x) < 0.5) a = max(a, slots[i].y);
  }
  return a;
}

void main() {
  float focus = amountOf(uFocus);
  float hover = amountOf(uHover);
  float isFree = aState.x;
  float hidden = step(0.75, aState.w);
  float chosen = step(0.25, aState.w) * (1.0 - hidden);

  vec3 local = position;
  // Shape cues besides color: taken seats sit lower, chosen ones stand out.
  local.y *= mix(1.0, 0.7, focus * (1.0 - isFree));
  local = swell(local, chosen) * (1.0 - hidden);
  vec3 world = turn(local) + aSeat.xyz;
  vec3 n = turn(normal);
  if (dot(n, uEye - world) < 0.0) n = -n;

  float seed = hash21(aSeat.xz);
  vec3 base = mix(uSeatColor, uMosaicColor, aState.z) * (0.88 + 0.24 * seed);
  float ao = smoothstep(0.12, 0.72, position.y);
  vec3 color = base * stadiumLight(world, n, mix(0.45, 1.0, ao)) * mix(0.62, 1.0, ao);

  // From above, rows blend into the air between them: calmer than the raw pattern.
  color *= mix(1.12, 1.0, uInside);

  color = fromAbove(color, world, normalize(vec3(sin(aSeat.w), 1.5, cos(aSeat.w))));
  // Brackets and undersides stay in the dark.
  color *= mix(0.3, 1.0, smoothstep(0.28, 0.42, position.y));

  float form = 0.52 + 0.30 * ao + 0.22 * max(n.y, 0.0) + 0.10 * (seed - 0.5);
  vec3 isFreeColor = mix(${glslColor(FREE)}, ${glslColor(ACCESSIBLE, 1.15)}, aState.y) * form * 1.5;
  float show = max(focus, hover);
  vec3 state = mix(color * mix(0.42, 0.8, hover * (1.0 - focus)), isFreeColor, isFree);
  color = mix(color, state, show);
  color = mix(color, ${glslColor(SELECTED)} * form * 1.4, chosen);

  vColor = applyHaze(color, world);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`,
    fragmentShader: /* glsl */ `
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor, 1.0);
  ${OUTPUT}
}
`,
  });
}

/** Highlight amounts of two sections at a time: the current one fades in, the last one out. */
class Highlight {
  readonly slots = [new Vector2(-1, 0), new Vector2(-1, 0)];
  private target = -1;

  get section(): number {
    return this.target;
  }

  set(section: number): void {
    if (section === this.target) return;
    this.target = section;
    const [current, last] = this.slots as [Vector2, Vector2];
    if (last.x === section) {
      // Coming back to the section that is still fading out.
      const { x, y } = last;
      last.copy(current);
      current.set(x, y);
    } else {
      if (current.x >= 0) last.copy(current);
      current.set(section, 0);
    }
  }

  update(dt: number): boolean {
    const [current, last] = this.slots as [Vector2, Vector2];
    const goal = current.x >= 0 ? 1 : 0;
    const step = dt / FADE;
    const moving = current.y !== goal || last.y !== 0;
    current.y = Math.min(goal, current.y + step);
    last.y = Math.max(0, last.y - step);
    return moving;
  }
}

type Chunk = {
  mesh: Mesh;
  tierId: string;
  center: Vector3;
  radius: number;
  far: InstancedBufferGeometry;
  mid: InstancedBufferGeometry;
};

export type SeatDetailSettings = {
  /** Sections closer than this use the mid-detail chair, meters. */
  midDistance: number;
  /** Molded chairs around a seated viewer. */
  nearCount: number;
};

/**
 * All seats, instanced: one mesh per section (so the frustum culls them), sharing three chair
 * geometries. Sections near the camera use the mid detail; the chairs around a seated viewer are
 * drawn by one more instanced mesh and hidden in their section.
 */
export class SeatField {
  readonly group = new Group();
  private readonly chunks: Chunk[] = [];
  private readonly hover = new Highlight();
  private readonly focus = new Highlight();
  private readonly instances: Float32Array;
  private readonly mosaic: Uint8Array;
  private states: Uint8Array;
  private readonly stateAttributes: InstancedBufferAttribute[] = [];
  private availability: Uint8Array;
  private selected: readonly number[] = [];
  private near: Mesh | null = null;
  private nearSeats: number[] = [];
  private viewer: number | null = null;
  private detail: SeatDetailSettings = { midDistance: 80, nearCount: 240 };
  private readonly outline: Mesh;
  private readonly materials = new Map<string, ShaderMaterial>();
  private readonly shapes: Record<SeatDetail, BufferGeometry>;
  private readonly owned: Array<{ dispose(): void }> = [];

  constructor(
    private readonly venue: Venue,
    shared: SharedUniforms,
    availability: Uint8Array,
  ) {
    this.availability = availability;
    this.mosaic = buildMosaicMask(venue);
    this.states = buildSeatStates(venue, availability, [], this.mosaic);
    this.shapes = {
      far: buildSeatGeometry("far"),
      mid: buildSeatGeometry("mid"),
      near: buildSeatGeometry("near"),
    };
    this.owned.push(...Object.values(this.shapes));
    const { positions, yaw } = venue.seats;
    this.instances = new Float32Array(venue.seatCount * 4);
    for (let i = 0; i < venue.seatCount; i++) {
      this.instances.set(positions.subarray(3 * i, 3 * i + 3), 4 * i);
      this.instances[4 * i + 3] = yaw[i]!;
    }

    const highlights = { uHover: { value: this.hover.slots }, uFocus: { value: this.focus.slots } };
    const look = venue.config.presentation;
    const mosaicColor = new Color(look?.mosaicColor ?? "#ffffff");
    for (const tier of venue.config.tiers) {
      const color = new Color(look?.seatColors[tier.id] ?? DEFAULT_SEAT);
      const material = seatMaterial(shared, highlights, color, mosaicColor);
      this.materials.set(tier.id, material);
      this.owned.push(material);
    }

    venue.sections.forEach((s, index) => {
      const range = [4 * s.seatStart, 4 * (s.seatStart + s.seatCount)] as const;
      const seats = new InstancedBufferAttribute(this.instances.subarray(...range), 4);
      const state = new InstancedBufferAttribute(this.states.slice(...range), 4, true);
      state.setUsage(DynamicDrawUsage);
      this.stateAttributes.push(state);
      const owner = new InstancedBufferAttribute(new Float32Array([index]), 1, false, s.seatCount);
      const center = new Vector3();
      for (let i = s.seatStart; i < s.seatStart + s.seatCount; i++) {
        center.x += positions[3 * i]! / s.seatCount;
        center.y += positions[3 * i + 1]! / s.seatCount;
        center.z += positions[3 * i + 2]! / s.seatCount;
      }
      let radius = 0;
      for (let i = s.seatStart; i < s.seatStart + s.seatCount; i++) {
        radius = Math.max(
          radius,
          Math.hypot(
            positions[3 * i]! - center.x,
            positions[3 * i + 1]! - center.y,
            positions[3 * i + 2]! - center.z,
          ),
        );
      }
      const make = (shape: BufferGeometry) => {
        const g = instanced(shape, s.seatCount);
        g.setAttribute("aSeat", seats);
        g.setAttribute("aState", state);
        g.setAttribute("aSection", owner);
        g.boundingSphere = new Sphere(center, radius + 1);
        this.owned.push(g);
        return g;
      };
      const far = make(this.shapes.far);
      const mid = make(this.shapes.mid);
      const mesh = new Mesh(far, this.materials.get(s.tierId)!);
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      this.chunks.push({ mesh, tierId: s.tierId, center, radius, far, mid });
    });
    this.outline = this.buildOutline(shared);
  }

  setDetail(detail: SeatDetailSettings): void {
    this.detail = detail;
    const viewer = this.viewer;
    this.viewer = null;
    this.setViewer(viewer);
  }

  setAvailability(availability: Uint8Array): void {
    this.availability = availability;
    this.refreshStates();
  }

  setSelected(selected: readonly number[]): void {
    this.selected = selected;
    this.refreshStates();
  }

  setHover(section: number | null): void {
    this.hover.set(section ?? -1);
  }

  setFocus(section: number | null): void {
    this.focus.set(section ?? -1);
  }

  /** Puts the molded chairs around this seat, or removes them. */
  setViewer(seat: number | null): void {
    if (seat === this.viewer) return;
    this.viewer = seat;
    this.nearSeats = seat === null ? [] : nearestSeats(this.venue, seat, this.detail.nearCount);
    this.rebuildNear();
    this.refreshStates();
  }

  /** Picks the detail of each section; returns whether a highlight is still fading. */
  update(eye: Vector3, dt: number): boolean {
    // The open section always shows real chairs, whatever the preset.
    const focused = this.chunks[this.focus.section];
    for (const c of this.chunks) {
      const d = Math.max(0, eye.distanceTo(c.center) - c.radius);
      // Different thresholds in and out, so a chunk at the limit does not flicker.
      const limit = this.detail.midDistance * (c.mesh.geometry === c.mid ? 1.08 : 1);
      c.mesh.geometry = d < limit || c === focused ? c.mid : c.far;
    }
    const a = this.hover.update(dt);
    const b = this.focus.update(dt);
    return a || b;
  }

  dispose(): void {
    for (const o of this.owned) o.dispose();
    this.near?.geometry.dispose();
  }

  private refreshStates(): void {
    this.states = buildSeatStates(this.venue, this.availability, this.selected, this.mosaic);
    const near = this.near?.geometry.getAttribute("aState") as InstancedBufferAttribute | undefined;
    this.nearSeats.forEach((i, n) => {
      if (near) near.array.set(this.states.subarray(4 * i, 4 * i + 4), 4 * n);
      this.states[4 * i + 3] = HIDDEN;
    });
    if (near) near.needsUpdate = true;
    this.venue.sections.forEach((s, index) => {
      const attribute = this.stateAttributes[index]!;
      const next = this.states.subarray(4 * s.seatStart, 4 * (s.seatStart + s.seatCount));
      const current = attribute.array as Uint8Array;
      // Upload only the sections that changed.
      if (current.every((v, k) => v === next[k])) return;
      current.set(next);
      attribute.needsUpdate = true;
    });
    this.refreshOutline();
  }

  private rebuildNear(): void {
    if (this.near) {
      this.group.remove(this.near);
      this.near.geometry.dispose();
      this.near = null;
    }
    const first = this.nearSeats[0];
    if (first === undefined) return;
    const count = this.nearSeats.length;
    const g = instanced(this.shapes.near, count);
    const seats = new Float32Array(4 * count);
    const owners = new Float32Array(count);
    this.nearSeats.forEach((i, n) => {
      seats.set(this.instances.subarray(4 * i, 4 * i + 4), 4 * n);
      owners[n] = this.venue.seats.sectionIndex[i]!;
    });
    g.setAttribute("aSeat", new InstancedBufferAttribute(seats, 4));
    g.setAttribute("aState", new InstancedBufferAttribute(new Uint8Array(4 * count), 4, true));
    g.setAttribute("aSection", new InstancedBufferAttribute(owners, 1));
    const tierId = this.venue.sections[this.venue.seats.sectionIndex[first]!]!.tierId;
    this.near = new Mesh(g, this.materials.get(tierId)!);
    this.near.frustumCulled = false;
    this.near.matrixAutoUpdate = false;
    this.group.add(this.near);
  }

  /** A pale shell around each selected chair: the state never depends on color alone. */
  private buildOutline(shared: SharedUniforms): Mesh {
    const g = instanced(this.shapes.mid, MAX_SELECTED_SEATS);
    g.setAttribute(
      "aSeat",
      new InstancedBufferAttribute(new Float32Array(4 * MAX_SELECTED_SEATS), 4),
    );
    g.instanceCount = 0;
    const material = new ShaderMaterial({
      side: BackSide,
      uniforms: { ...shared },
      vertexShader: /* glsl */ `
${COMMON_VERTEX}
${PLACE.replace("attribute vec4 aState;", "")}
void main() {
  // The chosen chair itself, grown about its middle: the shell shows on the sides, above and below.
  vec3 center = vec3(0.0, 0.69, -0.05);
  // A centimeter or two up close, and never less than a line on the screen.
  float width = max(0.03, distance(uEye, aSeat.xyz) * 0.0014);
  vec3 local = center + (swell(position, 1.0) - center) * (1.0 + width / 0.27);
  vec3 world = turn(local) + aSeat.xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`,
      fragmentShader: /* glsl */ `
void main() {
  gl_FragColor = vec4(${glslColor(OUTLINE)}, 1.0);
  ${OUTPUT}
}
`,
    });
    this.owned.push(g, material);
    const mesh = new Mesh(g, material);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    return mesh;
  }

  private refreshOutline(): void {
    const g = this.outline.geometry as InstancedBufferGeometry;
    const seats = g.getAttribute("aSeat") as InstancedBufferAttribute;
    // The viewer's own chair needs no outline: they are sitting in it.
    const shown = this.selected.filter((i) => i !== this.viewer).slice(0, MAX_SELECTED_SEATS);
    shown.forEach((i, n) => seats.array.set(this.instances.subarray(4 * i, 4 * i + 4), 4 * n));
    seats.needsUpdate = true;
    g.instanceCount = shown.length;
    this.outline.visible = shown.length > 0;
  }
}

/** Instanced copy of a geometry that shares its vertex buffers. */
function instanced(shape: BufferGeometry, count: number): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  for (const name of ["position", "normal", "uv"]) g.setAttribute(name, shape.getAttribute(name));
  g.setIndex(shape.getIndex());
  g.instanceCount = count;
  return g;
}
