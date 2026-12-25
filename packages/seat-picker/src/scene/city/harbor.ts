import { PlaneGeometry } from "three";
import { glslColor, type SharedUniforms } from "../glsl";
import { sceneMaterial } from "../materials";
import type { Part } from "../part";
import type { BowlShape } from "../shape";
import type { Lamp } from "../sparks";
import { cityGlsl, LAMP_SPACING } from "./glsl";
import { FERRY, FERRY_GLSL, WHEEL } from "./landmarks";
import { BANK_LAMPS, BRIDGE, CITY_RADIUS, getQuay, HARBOR, worldPoint, type City } from "./plan";

/**
 * Lamps of the two banks. Lamp `i` stands somewhere in slot `i` along its bank, by plain sines
 * that the water shader repeats, so every reflection has its lamp.
 */
export function harborLamps(shape: BowlShape): Lamp[] {
  const quay = getQuay(shape);
  if (!quay) return [];
  const { spacing, setback, phase } = BANK_LAMPS;
  const out: Lamp[] = [];
  const n = Math.floor(CITY_RADIUS / spacing);
  for (const far of [false, true]) {
    const reach = quay.distance + (far ? HARBOR.width + setback : -setback);
    for (let slot = -n; slot < n; slot++) {
      const id = slot + (far ? phase : 0);
      const along = (slot + 0.5 + 0.26 * Math.sin(id * 2.4)) * spacing;
      const { x, z } = worldPoint(quay, along, reach);
      const fade = 1 - Math.hypot(x, z) / (CITY_RADIUS * 0.95);
      if (fade <= 0) continue;
      const power = (0.55 + 0.4 * Math.sin(id * 4.1 + 1)) * Math.min(1, fade * 3);
      out.push({ x, y: 2, z, power, warm: Math.sin(id * 1.7) > 0.35 });
    }
  }
  return out;
}

/**
 * Dark water with the lamps of the banks in it. Everything is fixed to the ground: the waves lie
 * still, and a reflection starts under its lamp and points at the eye, so while the camera turns
 * it only swings around that lamp.
 */
const WATER = /* glsl */ `
  vec2 at = toCity(vWorld.xz);
  float sea = clamp(at.y - NEAR, 0.0, WIDTH);
  // Small waves along the banks, melted into their average where they are thinner than a pixel.
  vec2 ripple = vec2(at.x * 0.11, sea * 0.4);
  float fine = smoothstep(0.25, 0.8, max(fwidth(ripple.x), fwidth(ripple.y)));
  // Longer waves stay visible from far away and break the reflections there.
  float roll = noise2(ripple * vec2(0.55, 0.3) + 19.0);
  float wave = 0.5 * roll + 0.5 * mix(noise2(ripple), 0.5, fine);
  // Close to the eye the crests break up into small ones.
  float close = 1.0 - smoothstep(0.15, 0.5, fwidth(ripple.y) * 3.0);
  if (close > 0.0) wave = mix(wave, 0.45 * wave + 0.55 * noise2(ripple * vec2(4.0, 3.0) + 7.0), close);
  float swell = noise2(vWorld.xz * 0.021);
  color = ${glslColor("#0c1a3e")} * (0.62 + 0.4 * swell + 0.3 * wave);
  // On to the bank behind this point, as seen from the eye: whose light arrives here?
  vec2 ray = at - toCity(uEye.xz);
  float reach = max(length(ray), 1.0);
  ray /= reach;
  // At a graze water is a mirror; looking down one sees into it.
  float graze = mix(0.12, 1.0, smoothstep(1.1, 0.3, uEye.y / reach));
  float bank = step(0.0, ray.y);
  float open = max(abs(ray.y), 0.05);
  float gone = (bank > 0.5 ? WIDTH - sea : sea) / open;
  float place = (at.x + ray.x * gone) / ${BANK_LAMPS.spacing.toFixed(1)};
  // The farther from the lamp, the wider and fainter the waves spread its light.
  float width = 1.4 + 0.022 * gone;
  float scale = ${BANK_LAMPS.spacing.toFixed(1)} * open * reach / (reach + gone);
  vec3 light = vec3(0.0);
  for (int i = -1; i <= 1; i++) {
    float slot = floor(place) + float(i);
    float id = slot + bank * ${BANK_LAMPS.phase.toFixed(1)};
    float aside = (place - slot - 0.5 - 0.26 * sin(id * 2.4)) * scale + (wave - 0.5) * width * 2.6;
    float power = 0.55 + 0.4 * sin(id * 4.1 + 1.0);
    vec3 tint = mix(${glslColor("#cfe6ff")}, ${glslColor("#ffc68c")}, step(0.35, sin(id * 1.7)));
    light += tint * power * exp(-aside * aside / (width * width));
  }
  // Broken into glints by the crests.
  light *= smoothstep(0.34, 0.66, wave);
  color += light * 1.25 * graze * exp(-gone / 40.0) * smoothstep(0.08, 0.4, abs(ray.y));
  // The glow of the promenades over the water next to them.
  color += ${glslColor("#5a78c4")} * 0.10 * (exp(-sea / 16.0) + exp((sea - WIDTH) / 16.0));
  float crest = smoothstep(0.34, 0.66, wave);
  // The lamps of the bridge hang high, so their light lies a little in front of them.
  float across = BRIDGE_P - at.x;
  float ahead = across / (abs(ray.x) > 0.04 ? ray.x : 0.04);
  if (ahead > 0.0 && ahead < 90.0) {
    float under = sea + ray.y * ahead;
    float broad = 1.3 + 0.03 * ahead;
    float off = (fract(under / LAMPS + 0.5) - 0.5) * LAMPS * abs(ray.x) + (wave - 0.5) * broad * 2.6;
    float there = step(0.0, under) * step(under, WIDTH) * smoothstep(10.0, 20.0, ahead) * exp(-(ahead - 10.0) / 26.0);
    color += ${glslColor("#ffc68c")} * 0.8 * graze * there * crest * exp(-off * off / (broad * broad)) * smoothstep(0.1, 0.5, abs(ray.x));
  }
  color += ${glslColor("#ff8a5c")} * 0.065 * (0.5 + crest) * exp(-max(abs(across) - 12.0, 0.0) / 9.0);
  // The wheel: a glow at its foot and a long broken column toward the eye.
  vec2 wheel = at - vec2(WHEEL_P, NEAR + WHEEL_OUT);
  float near = -dot(wheel, ray);
  float beside = wheel.x * ray.y - wheel.y * ray.x + (wave - 0.5) * 9.0;
  float column = smoothstep(-6.0, 12.0, near) * exp(-max(near, 0.0) / 40.0) * exp(-beside * beside / 190.0);
  color += mix(${glslColor("#ff5d45")}, ${glslColor("#ffb066")}, crest) * graze * (0.55 * column * crest + 0.16 * exp(-length(wheel) / 20.0));
  // The ferry leaves a wake that opens behind it.
  vec2 run = ferry();
  vec2 hull = at - vec2(FERRY_P, NEAR + BERTH + run.x * (WIDTH - 2.0 * BERTH));
  float behind = -hull.y * sign(run.y) - 9.0;
  float foam = exp(-behind / 24.0) * smoothstep(0.0, 7.0, behind) * abs(run.y);
  float arms = exp(-pow((abs(hull.x) - 3.0 - 0.20 * behind + (wave - 0.5) * 2.0) / (0.8 + 0.07 * behind), 2.0)) * (0.35 + 0.65 * crest);
  float churn = exp(-pow(hull.x / (2.4 + 0.03 * behind), 2.0)) * (0.4 + 0.6 * crest);
  color += vec3(0.34, 0.42, 0.56) * foam * (0.34 * arms + 0.30 * churn);
  color += ${glslColor("#ffc68c")} * 0.16 * (0.5 + crest) * exp(-max(length(hull * vec2(1.0, 0.4)) - 4.0, 0.0) / 4.0);
  color = dither(intoNight(color, vWorld.xz));`;

export function createWater(part: Part, city: City, shape: BowlShape, shared: SharedUniforms) {
  if (!city.harbor) return;
  const { near, far } = city.harbor;
  const { frame } = city;
  const plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  plane.scale(CITY_RADIUS * 2.2, 1, far - near);
  plane.rotateY(Math.atan2(frame.dx, frame.dz));
  const middle = worldPoint(frame, 0, (near + far) / 2);
  plane.translate(middle.x, -0.3, middle.z);
  part.add(
    plane,
    sceneMaterial({
      shared,
      haze: false,
      header: `${cityGlsl(frame, shape.parapet.outer)}
${FERRY_GLSL}
const float NEAR = ${near.toFixed(3)};
const float WIDTH = ${(far - near).toFixed(3)};
const float LAMPS = ${LAMP_SPACING.toFixed(1)};
const float BRIDGE_P = ${BRIDGE.p.toFixed(1)};
const float WHEEL_P = ${WHEEL.p.toFixed(1)};
const float WHEEL_OUT = ${WHEEL.out.toFixed(1)};
const float FERRY_P = ${FERRY.p.toFixed(1)};
const float BERTH = ${FERRY.berth.toFixed(1)};`,
      fragment: WATER,
    }),
    2,
  );
}
