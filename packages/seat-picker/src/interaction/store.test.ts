import { describe, expect, it, vi } from "vitest";
import { createInteractionStore, MAX_SELECTED_SEATS } from "./store";

function avail(n = 20, off: number[] = []): Uint8Array {
  const a = new Uint8Array(n).fill(1);
  for (const i of off) a[i] = 0;
  return a;
}

describe("interaction store", () => {
  it("toggleSeat selects then deselects", () => {
    const s = createInteractionStore({ availability: avail() });
    s.toggleSeat(3);
    expect(s.getState().selected).toEqual([3]);
    s.toggleSeat(3);
    expect(s.getState().selected).toEqual([]);
  });

  it("toggleSeat ignores unavailable seats", () => {
    const onChange = vi.fn();
    const s = createInteractionStore({
      availability: avail(20, [2]),
      onSelectionChange: onChange,
    });
    s.toggleSeat(2);
    expect(s.getState().selected).toEqual([]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("toggling the 9th seat sets notice limit and does not select", () => {
    const s = createInteractionStore({ availability: avail() });
    for (let i = 0; i < MAX_SELECTED_SEATS; i++) s.toggleSeat(i);
    s.toggleSeat(10);
    expect(s.getState().selected).toHaveLength(8);
    expect(s.getState().selected).not.toContain(10);
    expect(s.getState().notice).toBe("limit");
    s.dismissNotice();
    expect(s.getState().notice).toBeNull();
  });

  it("ensureSeat on selected seat keeps it selected and returns true", () => {
    const s = createInteractionStore({ availability: avail(), initialSelection: [4] });
    expect(s.ensureSeat(4)).toBe(true);
    expect(s.getState().selected).toEqual([4]);
    expect(s.ensureSeat(5)).toBe(true);
    expect(s.getState().selected).toEqual([4, 5]);
  });

  it("ensureSeat at limit returns false with notice", () => {
    const s = createInteractionStore({
      availability: avail(),
      initialSelection: [0, 1, 2, 3, 4, 5, 6, 7],
    });
    expect(s.ensureSeat(9)).toBe(false);
    expect(s.getState().notice).toBe("limit");
    expect(s.getState().selected).toHaveLength(8);
  });

  it("ensureSeat on unavailable returns false without notice", () => {
    const s = createInteractionStore({ availability: avail(20, [1]) });
    expect(s.ensureSeat(1)).toBe(false);
    expect(s.getState().notice).toBeNull();
    expect(s.getState().selected).toEqual([]);
  });

  it("enterSection clears hoveredSeat and sets view", () => {
    const s = createInteractionStore({ availability: avail() });
    s.hoverSeat(3);
    s.enterSection(7);
    expect(s.getState().view).toEqual({ kind: "section", sectionIndex: 7 });
    expect(s.getState().hoveredSeat).toBeNull();
  });

  it("back keeps selection and the section hover, clears the seat hover", () => {
    const s = createInteractionStore({ availability: avail() });
    s.toggleSeat(1);
    s.enterSection(2);
    s.hoverSeat(4);
    s.hoverSection(2);
    s.back();
    expect(s.getState().view).toEqual({ kind: "overview" });
    expect(s.getState().selected).toEqual([1]);
    expect(s.getState().hoveredSeat).toBeNull();
    expect(s.getState().hoveredSection).toBe(2);
  });

  it("setAvailability drops seats that became unavailable and notifies once", () => {
    const onChange = vi.fn();
    const s = createInteractionStore({
      availability: avail(),
      initialSelection: [1, 2, 3],
      onSelectionChange: onChange,
    });
    s.setAvailability(avail(20, [1, 3]));
    expect(s.getState().selected).toEqual([2]);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([2]);
    s.setAvailability(avail(20, [1, 3]));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("onSelectionChange not called for ignored actions", () => {
    const onChange = vi.fn();
    const s = createInteractionStore({
      availability: avail(20, [0]),
      onSelectionChange: onChange,
    });
    s.toggleSeat(0);
    s.ensureSeat(0);
    s.hoverSeat(1);
    s.enterSection(1);
    s.back();
    s.dismissNotice();
    expect(onChange).not.toHaveBeenCalled();
    s.toggleSeat(1);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("initialSelection is sanitized", () => {
    const s = createInteractionStore({
      availability: avail(30, [2]),
      initialSelection: [1, 2, 1, 3, 4, 5, 6, 7, 8, 9, 10],
    });
    expect(s.getState().selected).toEqual([1, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("subscribe/unsubscribe", () => {
    const s = createInteractionStore({ availability: avail() });
    const l = vi.fn();
    const off = s.subscribe(l);
    s.hoverSeat(1);
    expect(l).toHaveBeenCalledTimes(1);
    off();
    s.hoverSeat(2);
    expect(l).toHaveBeenCalledTimes(1);
  });

  it("hoverSection(null) clears hover", () => {
    const s = createInteractionStore({ availability: avail() });
    s.hoverSection(5);
    expect(s.getState().hoveredSection).toBe(5);
    s.hoverSection(null);
    expect(s.getState().hoveredSection).toBeNull();
  });

  it("goes back one step at a time: seat, section, overview", () => {
    const s = createInteractionStore({ availability: avail() });
    s.enterSection(2);
    s.toggleSeat(5);
    s.enterSeat(5, 2);
    expect(s.getState().view).toEqual({ kind: "seat", sectionIndex: 2, seatIndex: 5 });
    s.back();
    expect(s.getState().view).toEqual({ kind: "section", sectionIndex: 2 });
    s.back();
    expect(s.getState().view).toEqual({ kind: "overview" });
    expect(s.getState().selected).toEqual([5]);
  });
});
