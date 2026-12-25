/**
 * Traffic lights without a simulation. All lights share one cycle: first the streets toward the
 * water go, half a cycle later the ones along it. Every cycle sends a platoon from each light to
 * the next, and every car repeats the way of the one before it, so where a car is follows from
 * the clock alone and the vertex shader can work it out.
 */

/** Seconds from green to green. */
export const CYCLE = 28;
/** Longest platoon. */
export const PLACES = 5;
/** Meters between the middles of two waiting cars. */
const QUEUE = 6.5;
/** Seconds from one car's start to the next one's, and how much later it may be. */
const HEADWAY = 1.5;
const HESITATION = 0.5;
/** Speeding up and slowing down, m/s². */
export const ACCELERATION = 3;
/** From the crossing street to the middle of the first car, behind the zebra crossing. */
const STOP = 7.7;
/** A lane needs this much road before its first light. */
const ENTRY = 60;
/** Seconds a car stands at a light, and the speeds that make it fit. */
const WAIT = { least: 1.5, most: 10 } as const;
const SPEED = { least: 7, most: 15 } as const;

/** Where two streets with traffic cross. `go` is when the light toward the water turns green. */
export type Signal = { p: number; q: number; halfP: number; halfQ: number; go: number };

/**
 * One place in a platoon on its way between two lights: it starts at `p`, `q` when the clock
 * shows `go`, covers `length` and hands over to the next slot after `stay` seconds. `turns`
 * platoons share a long way; `turn` tells which one this is.
 */
export type Slot = {
  p: number;
  q: number;
  dp: number;
  dq: number;
  length: number;
  speed: number;
  go: number;
  stay: number;
  /** Cars roll in at the first light of a lane and out after the last one. */
  fromRest: boolean;
  toRest: boolean;
  lane: number;
  place: number;
  turn: number;
  turns: number;
};

type Way = Pick<Slot, "length" | "speed" | "fromRest" | "toRest">;

/** Seconds for a way; every end at rest costs half the time it takes to speed up. */
export const travelTime = (length: number, speed: number, rests: number): number =>
  length / speed + (rests * speed) / (2 * ACCELERATION);

/** Meters covered after `t` seconds. The shader repeats this. */
export function travel(t: number, { length, speed, fromRest, toRest }: Way): number {
  const ramp = speed / ACCELERATION;
  if (fromRest && t < ramp) return (ACCELERATION * t * t) / 2;
  const end = travelTime(length, speed, Number(fromRest) + Number(toRest));
  if (toRest && t > end - ramp) return length - (ACCELERATION * Math.max(end - t, 0) ** 2) / 2;
  return speed * (t - (fromRest ? ramp / 2 : 0));
}

/** Where the car of a slot is on its way, or null while the slot is empty. */
export function slotAt(slot: Slot, clock: number): number | null {
  const period = slot.turns * CYCLE;
  const since = clock - slot.go;
  const t = since - Math.floor(since / period) * period;
  return t < slot.stay ? travel(t, slot) : null;
}

/** A straight part of a lane that nothing interrupts, from `from` to `to` along its axis. */
export type Run = {
  axis: "p" | "q";
  /** Middle of the street, and of the lane. */
  line: number;
  across: number;
  from: number;
  to: number;
  way: 1 | -1;
  speed: number;
};

/** Cruising speed that covers a way from light to light in this time. */
const speedFor = (length: number, time: number) =>
  (ACCELERATION * (time - Math.sqrt(Math.max(time * time - (4 * length) / ACCELERATION, 0)))) / 2;

/** The cars of one lane, or none if it meets no light. `lights` are the ones on its street. */
export function drive(
  run: Run,
  lights: readonly Signal[],
  lane: number,
  rnd: () => number,
): Slot[] {
  const { axis, way } = run;
  const start = way > 0 ? run.from : run.to;
  const total = run.to - run.from;
  let begin = 0;
  const stops: Array<{ at: number; go: number }> = [];
  const along = lights
    .map((l) => ({
      center: way * ((axis === "q" ? l.q : l.p) - start),
      half: axis === "q" ? l.halfQ : l.halfP,
      go: l.go + (axis === "q" ? 0 : CYCLE / 2),
    }))
    .filter((l) => l.center > -1 && l.center < total + 1)
    .sort((a, b) => a.center - b.center);
  for (const l of along) {
    const at = l.center - l.half - STOP;
    // Too close to line up in front of it: the lane begins behind this crossing.
    if (stops.length === 0 && at - begin < ENTRY) begin = l.center + l.half + 1;
    else stops.push({ at, go: l.go });
  }
  if (stops.length === 0) return [];

  const delays = Array.from({ length: PLACES }, (_, i) => i * HEADWAY + HESITATION * rnd());
  const out: Slot[] = [];
  const add = (
    from: number,
    to: number,
    go: number,
    stay: number,
    speed: number,
    fromRest: boolean,
    toRest: boolean,
  ) => {
    delays.forEach((delay, place) => {
      // Waiting cars line up behind each other; rolling ones share a point.
      const a = from - (fromRest ? place * QUEUE : 0);
      const length = to - (toRest ? place * QUEUE : 0) - a;
      const time = toRest ? stay : travelTime(length, speed, 1);
      const turns = Math.ceil(time / CYCLE);
      const s = start + way * a;
      for (let turn = 0; turn < turns; turn++) {
        out.push({
          p: axis === "p" ? s : run.across,
          q: axis === "q" ? s : run.across,
          dp: axis === "p" ? way : 0,
          dq: axis === "q" ? way : 0,
          length,
          speed,
          go: go + delay + turn * CYCLE,
          stay: time,
          fromRest,
          toRest,
          lane,
          place,
          turn,
          turns,
        });
      }
    });
  };

  const [first, last] = [stops[0]!, stops.at(-1)!];
  let go = first.go;
  const entry = travelTime(first.at - begin, run.speed, 1) + WAIT.least + 4 * rnd();
  add(begin, first.at, go - entry, entry, run.speed, false, true);
  for (let i = 1; i < stops.length; i++) {
    const [a, b] = [stops[i - 1]!, stops[i]!];
    const length = b.at - a.at;
    // The next green light that a fast car can reach, and a speed that fits it.
    let stay = (((b.go - go) % CYCLE) + CYCLE) % CYCLE;
    while (travelTime(length, SPEED.most, 2) + WAIT.least > stay) stay += CYCLE;
    const wait = stay - travelTime(length, run.speed, 2);
    let speed = run.speed;
    if (wait < WAIT.least) speed = speedFor(length, stay - WAIT.least);
    if (wait > WAIT.most) speed = Math.max(speedFor(length, stay - WAIT.most), SPEED.least);
    add(a.at, b.at, go, stay, speed, true, true);
    go += stay;
  }
  add(last.at, total, go, 0, run.speed, true, false);
  return out;
}
