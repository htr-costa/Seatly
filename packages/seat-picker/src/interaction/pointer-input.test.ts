import { describe, expect, it } from "vitest";
import { attachPointerInput } from "./pointer-input";

/** An element at (10, 20) that records what the gestures turned into. */
function setup() {
  const el = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => ({ left: 10, top: 20 }),
    setPointerCapture: () => {},
  });
  const log: unknown[][] = [];
  const note =
    (name: string) =>
    (...args: unknown[]) =>
      void log.push([name, ...args]);
  const detach = attachPointerInput(el as unknown as HTMLElement, {
    onHover: note("hover"),
    onLeave: note("leave"),
    onDrag: note("drag"),
    onZoom: note("zoom"),
    onTap: note("tap"),
  });
  const send = (type: string, x: number, y: number, more: object = {}) => {
    const defaults = { pointerId: 1, pointerType: "mouse", button: 0, shiftKey: false };
    const e = Object.assign(new Event(type, { cancelable: true }), defaults, more, {
      clientX: x + 10,
      clientY: y + 20,
    });
    el.dispatchEvent(e);
    return e;
  };
  return { log, send, detach, names: () => log.map(([name]) => name) };
}

describe("attachPointerInput", () => {
  it("reports hovers and taps in canvas pixels", () => {
    const { log, send } = setup();
    send("pointermove", 5, 6);
    send("pointerdown", 5, 6);
    send("pointermove", 7, 8);
    send("pointerup", 7, 8, { shiftKey: true });
    expect(log).toEqual([
      ["hover", 5, 6, "mouse"],
      ["tap", 7, 8, "mouse", true],
    ]);
  });

  it("a press that travels is a drag, never a tap, and says where the pointer is", () => {
    const { log, send } = setup();
    send("pointerdown", 0, 0);
    send("pointermove", 20, 0);
    send("pointermove", 30, 5);
    send("pointerup", 30, 5);
    expect(log.at(-1)).toEqual(["drag", 10, 5, { x: 30, y: 5 }, "mouse"]);
    expect(log.some(([name]) => name === "tap")).toBe(false);
  });

  it("two fingers zoom, and lifting them does not tap", () => {
    const { names, send } = setup();
    const touch = (pointerId: number) => ({ pointerId, pointerType: "touch" });
    send("pointerdown", 0, 0, touch(1));
    send("pointerdown", 100, 0, touch(2));
    send("pointermove", 120, 0, touch(2));
    send("pointerup", 120, 0, touch(2));
    send("pointerup", 0, 0, touch(1));
    expect(names()).toEqual(["zoom"]);
  });

  it("a cancelled press and other mouse buttons do nothing", () => {
    const { log, send } = setup();
    send("pointerdown", 0, 0);
    send("pointercancel", 0, 0);
    send("pointerup", 0, 0);
    send("pointerdown", 0, 0, { button: 2 });
    send("pointerup", 0, 0, { button: 2 });
    expect(log).toEqual([]);
  });

  it("stops listening when detached", () => {
    const { log, send, detach } = setup();
    detach();
    send("pointermove", 5, 6);
    expect(log).toEqual([]);
  });
});
