import { useSyncExternalStore } from "react";
import type { InteractionState, InteractionStore } from "./store";

export function useInteraction<T>(store: InteractionStore, select: (s: InteractionState) => T): T {
  return useSyncExternalStore(
    store.subscribe,
    () => select(store.getState()),
    () => select(store.getState()),
  );
}
