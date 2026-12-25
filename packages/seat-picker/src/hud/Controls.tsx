import type { Ref } from "react";

/** The two ways around the stadium, in the corners of the scene: back, and the list. */
export function Controls({
  back,
  onBack,
  onOpenList,
  listOpen,
  listButtonRef,
}: {
  /** Name of the place behind this one; `null` in the overview. */
  back: string | null;
  onBack: () => void;
  onOpenList: (() => void) | null;
  /** The list is on screen; its button stays, so the focus can return to it. */
  listOpen: boolean;
  listButtonRef: Ref<HTMLButtonElement>;
}) {
  return (
    <div className="seatly-top">
      {back !== null && (
        <button type="button" className="seatly-tab seatly-back" onClick={onBack}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M10 3 5 8l5 5" />
          </svg>
          {back}
        </button>
      )}
      {onOpenList && (
        <button
          ref={listButtonRef}
          type="button"
          className="seatly-tab seatly-open-list"
          aria-haspopup="dialog"
          aria-expanded={listOpen}
          onClick={onOpenList}
        >
          Section list
        </button>
      )}
    </div>
  );
}
