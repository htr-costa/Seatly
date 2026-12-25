export const MAX_SELECTED_SEATS = 8;

export type View =
  | { kind: "overview" }
  | { kind: "section"; sectionIndex: number }
  | { kind: "seat"; sectionIndex: number; seatIndex: number };

export type InteractionState = {
  view: View;
  hoveredSection: number | null;
  hoveredSeat: number | null;
  selected: readonly number[];
  notice: "limit" | null;
};

export type InteractionStore = {
  getState(): InteractionState;
  subscribe(listener: () => void): () => void;
  hoverSection(index: number | null): void;
  hoverSeat(index: number | null): void;
  enterSection(index: number): void;
  /** Sits in a seat of the given section. */
  enterSeat(seatIndex: number, sectionIndex: number): void;
  /** One step out: from a seat to its section, from a section to the overview. */
  back(): void;
  /** Toggles a seat; unavailable seats are ignored. */
  toggleSeat(index: number): void;
  /** Ensures the seat is selected; false if unavailable or at the limit (notice "limit"). */
  ensureSeat(index: number): boolean;
  /** Removes seats that became unavailable from the selection. */
  setAvailability(availability: Uint8Array): void;
  dismissNotice(): void;
};

export function createInteractionStore(opts: {
  availability: Uint8Array;
  initialSelection?: readonly number[];
  onSelectionChange?: (selected: readonly number[]) => void;
}): InteractionStore {
  let availability = opts.availability;
  const isAvailable = (i: number): boolean =>
    availability[i] !== undefined && availability[i] !== 0;

  const initial: number[] = [];
  for (const i of opts.initialSelection ?? []) {
    if (initial.length >= MAX_SELECTED_SEATS) break;
    if (isAvailable(i) && !initial.includes(i)) initial.push(i);
  }

  let state: InteractionState = {
    view: { kind: "overview" },
    hoveredSection: null,
    hoveredSeat: null,
    selected: initial,
    notice: null,
  };
  const listeners = new Set<() => void>();

  function set(next: Partial<InteractionState>): void {
    const keys = Object.keys(next) as (keyof InteractionState)[];
    if (keys.every((k) => Object.is(state[k], next[k]))) return;
    const selectionChanged = next.selected !== undefined && next.selected !== state.selected;
    state = { ...state, ...next };
    if (selectionChanged) opts.onSelectionChange?.(state.selected);
    for (const l of [...listeners]) l();
  }

  function ensureSeat(index: number): boolean {
    if (!isAvailable(index)) return false;
    if (state.selected.includes(index)) return true;
    if (state.selected.length >= MAX_SELECTED_SEATS) {
      set({ notice: "limit" });
      return false;
    }
    set({ selected: [...state.selected, index], notice: null });
    return true;
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    hoverSection: (index) => set({ hoveredSection: index }),
    hoverSeat: (index) => set({ hoveredSeat: index }),
    enterSection: (index) =>
      set({ view: { kind: "section", sectionIndex: index }, hoveredSeat: null }),
    enterSeat: (seatIndex, sectionIndex) =>
      set({
        view: { kind: "seat", sectionIndex, seatIndex },
        hoveredSeat: null,
        hoveredSection: null,
      }),
    back() {
      const { view } = state;
      if (view.kind === "seat") {
        set({ view: { kind: "section", sectionIndex: view.sectionIndex }, hoveredSeat: null });
      } else {
        set({ view: { kind: "overview" }, hoveredSeat: null });
      }
    },
    toggleSeat(index) {
      if (state.selected.includes(index)) {
        set({ selected: state.selected.filter((i) => i !== index), notice: null });
        return;
      }
      ensureSeat(index);
    },
    ensureSeat,
    setAvailability(next) {
      availability = next;
      const kept = state.selected.filter(isAvailable);
      if (kept.length !== state.selected.length) set({ selected: kept });
    },
    dismissNotice: () => set({ notice: null }),
  };
}
