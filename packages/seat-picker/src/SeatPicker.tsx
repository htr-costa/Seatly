"use client";

import { Canvas } from "@react-three/fiber";
import { getSeatInfo, getSectionSummary, type Venue } from "@seatly/venue-core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getCameraLimits } from "./camera";
import { CameraRig } from "./CameraRig";
import { InteractionLayer } from "./InteractionLayer";
import { KeyboardLayer } from "./keyboard/KeyboardLayer";
import {
  nextInputMode,
  shouldApplyPick,
  shouldClearOnLeave,
  type InputMode,
} from "./keyboard/input-mode";
import { formatSeatTooltip, formatSectionTooltip } from "./hud/format";
import { ErrorBoundary } from "./fallback/ErrorBoundary";
import { SeatListFallback } from "./fallback/SeatListFallback";
import { isWebGLAvailable } from "./fallback/webgl";
import { SeatCard } from "./hud/SeatCard";
import { BackButton } from "./hud/BackButton";
import { FOCUS_CSS } from "./hud/styles";
import { Notice } from "./hud/Notice";
import { SummaryBar } from "./hud/SummaryBar";
import { summarizeSelection } from "./hud/summary";
import { Tooltip } from "./hud/Tooltip";
import { resolveClick, resolveTouchTap } from "./interaction/click-logic";
import {
  selectionFromIds,
  toPickedSeat,
  toPickedSeats,
  type PickedSeat,
} from "./interaction/picked-seat";
import { createInteractionStore } from "./interaction/store";
import { useInteraction } from "./interaction/use-interaction";
import { PickingLayer, type PickMode } from "./picking/PickingLayer";
import { getQualitySettings, type QualityPreset } from "./quality";
import { SeatField } from "./SeatField";
import { SectionOutline } from "./SectionOutline";
import { SelectionOutline } from "./SelectionOutline";
import { StadiumScene } from "./StadiumScene";
import { getStadiumExtent } from "./structure/geometry";

export type { PickedSeat };

export type SeatPickerProps = {
  venue: Venue;
  availability: Uint8Array;
  quality?: QualityPreset;
  initialSelection?: readonly string[];
  onSelectionChange?: (seats: PickedSeat[]) => void;
  onViewSeat?: (seat: PickedSeat) => void;
  onContinue?: (seats: PickedSeat[]) => void;
};

export function SeatPicker({
  venue,
  availability,
  quality = "high",
  initialSelection,
  onSelectionChange,
  onViewSeat,
  onContinue,
}: SeatPickerProps) {
  const { config } = venue;
  const settings = useMemo(
    () => getQualitySettings(quality, typeof window === "undefined" ? 1 : window.devicePixelRatio),
    [quality],
  );
  const limits = useMemo(() => getCameraLimits(config), [config]);
  const far = useMemo(() => limits.maxDistance + getStadiumExtent(config).radius, [limits, config]);

  const onChangeRef = useRef(onSelectionChange);
  onChangeRef.current = onSelectionChange;
  const store = useMemo(() => {
    const initial = selectionFromIds(venue, initialSelection);
    return createInteractionStore({
      availability,
      initialSelection: initial,
      onSelectionChange: (selected) => onChangeRef.current?.(toPickedSeats(venue, selected)),
    });
    // The store is created once per venue; availability changes go through setAvailability.
  }, [venue]);

  const onViewRef = useRef(onViewSeat);
  onViewRef.current = onViewSeat;
  const availabilityRef = useRef(availability);
  availabilityRef.current = availability;

  // Shared by the double click, the V key and the touch card button.
  const viewSeat = useCallback(
    (seatIndex: number) => {
      if (availabilityRef.current[seatIndex] === 0) return;
      // Select (if the limit allows) and always open the view of an available seat.
      store.ensureSeat(seatIndex);
      onViewRef.current?.(toPickedSeat(venue, seatIndex));
    },
    [store, venue],
  );

  const onSeatClick = useCallback(
    (seatIndex: number, detail: number, pointerType?: string) => {
      if (pointerType === "touch") {
        // The forced pick on pointerdown pinned hoveredSeat, which shows the SeatCard.
        const action = resolveTouchTap({
          available: availabilityRef.current[seatIndex] !== 0,
          selected: store.getState().selected.includes(seatIndex),
        });
        if (action === "inspect") return;
        store.toggleSeat(seatIndex);
        if (action === "remove") store.hoverSeat(null);
        return;
      }
      if (availabilityRef.current[seatIndex] === 0) return;
      if (resolveClick(detail) === "toggle") {
        store.toggleSeat(seatIndex);
        return;
      }
      viewSeat(seatIndex);
    },
    [store, viewSeat],
  );

  // Checked once on mount (client only, so SSR and hydration never mismatch); null = not yet.
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => setWebgl(isWebGLAvailable()), []);
  const [contextFailed, setContextFailed] = useState(false);

  useEffect(() => {
    store.setAvailability(availability);
  }, [store, availability]);

  const [input, setInput] = useState<InputMode>("pointer");
  const inputRef = useRef<InputMode>("pointer");
  const pickNowRef = useRef<(() => void) | null>(null);
  const changeInput = useCallback((event: Parameters<typeof nextInputMode>[1]) => {
    inputRef.current = nextInputMode(inputRef.current, event);
    setInput(inputRef.current);
  }, []);
  const view = useInteraction(store, (s) => s.view);
  const hoveredSection = useInteraction(store, (s) => s.hoveredSection);
  const hoveredSeat = useInteraction(store, (s) => s.hoveredSeat);
  const selected = useInteraction(store, (s) => s.selected);
  const notice = useInteraction(store, (s) => s.notice);
  const dismissNotice = useCallback(() => store.dismissNotice(), [store]);
  const pickedSeats = useMemo(() => toPickedSeats(venue, selected), [venue, selected]);
  const summary = summarizeSelection(pickedSeats);
  const onContinueRef = useRef(onContinue);
  onContinueRef.current = onContinue;
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const sectionIndex = view.kind === "section" ? view.sectionIndex : -1;
  useEffect(() => {
    // Entering a section: drop the overview hover so no stale outline or tooltip shows.
    if (sectionIndex >= 0) store.hoverSection(null);
  }, [store, sectionIndex]);

  const pickMode = useMemo<PickMode>(
    () => (sectionIndex >= 0 ? { kind: "seat", sectionIndex } : { kind: "section" }),
    [sectionIndex],
  );

  let tooltip: string | null = null;
  if (input === "touch") {
    tooltip = null;
  } else if (view.kind === "overview" && hoveredSection !== null) {
    tooltip = formatSectionTooltip(getSectionSummary(venue, availability, hoveredSection));
  } else if (view.kind === "section" && hoveredSeat !== null) {
    tooltip = formatSeatTooltip(getSeatInfo(venue, hoveredSeat), availability[hoveredSeat] !== 0);
  }

  const hud = (
    <>
      <style>{FOCUS_CSS}</style>
      <Notice
        text={notice === "limit" ? "You can select up to 8 seats." : null}
        onDismiss={dismissNotice}
      />
      <SummaryBar
        label={summary.label}
        count={summary.count}
        onContinue={() => onContinueRef.current?.(pickedSeats)}
      />
    </>
  );

  if (webgl === null) {
    return <div style={{ position: "relative", width: "100%", height: "100%" }} />;
  }
  if (!webgl || contextFailed) {
    return (
      <div style={{ position: "relative", width: "100%", height: "100%" }}>
        <SeatListFallback venue={venue} availability={availability} store={store} />
        {hud}
      </div>
    );
  }

  const cardSeat = input === "touch" && view.kind === "section" ? hoveredSeat : null;
  const cardInfo = cardSeat === null ? null : getSeatInfo(venue, cardSeat);

  return (
    <div
      data-view={view.kind}
      data-section={view.kind === "section" ? venue.sections[view.sectionIndex]?.id : undefined}
      data-hover-section={hoveredSection === null ? undefined : venue.sections[hoveredSection]?.id}
      style={{ position: "relative", width: "100%", height: "100%", outline: "none" }}
      role="application"
      aria-label="Seat picker. Arrow keys move, Enter selects or zooms, V views a seat, Escape goes back."
      tabIndex={0}
      onPointerDown={(e) => {
        const wasKeyboard = inputRef.current === "keyboard";
        changeInput("pointerdown");
        if (e.pointerType === "touch") {
          // Touch has no hover and often no pointermove before the tap: pick under the finger
          // now (the mode is still "pointer", so it applies), then pin the result.
          if (e.target instanceof HTMLCanvasElement) pickNowRef.current?.();
          changeInput("touchdown");
        } else if (wasKeyboard) {
          // The click reads hover from the store: refresh it from the pixel under the cursor now.
          pickNowRef.current?.();
        }
        e.currentTarget.focus({ preventScroll: true });
      }}
      onPointerLeave={() => {
        if (!shouldClearOnLeave(inputRef.current)) return;
        store.hoverSection(null);
        store.hoverSeat(null);
      }}
    >
      <ErrorBoundary fallback={null} onError={() => setContextFailed(true)}>
        <Canvas
          dpr={settings.dpr}
          shadows={settings.shadows}
          camera={{ position: limits.initialPosition, fov: 45, near: 1, far }}
        >
          <StadiumScene config={config} quality={settings} />
          <SeatField venue={venue} availability={availability} selected={selectedSet} />
          <SelectionOutline venue={venue} selected={selected} />
          <PickingLayer
            venue={venue}
            mode={pickMode}
            pickNowRef={pickNowRef}
            onPick={(r) => {
              if (!shouldApplyPick(inputRef.current)) return false;
              const zoomed = store.getState().view.kind === "section";
              // A seat result in the overview is a stale in-flight result; sections are
              // valid in both views (zoomed: another section to switch to).
              if (r !== null && r.kind === "seat" && !zoomed) return;
              if (r === null) {
                store.hoverSection(null);
                store.hoverSeat(null);
              } else if (r.kind === "section") {
                store.hoverSection(r.index);
                store.hoverSeat(null);
              } else {
                store.hoverSeat(r.index);
                store.hoverSection(null);
              }
            }}
          />
          <InteractionLayer store={store} onSeatClick={onSeatClick} />
          {view.kind === "overview" && hoveredSection !== null && (
            <SectionOutline venue={venue} sectionIndex={hoveredSection} />
          )}
          <CameraRig venue={venue} store={store} />
        </Canvas>
      </ErrorBoundary>
      {view.kind === "section" && <BackButton onBack={() => store.back()} />}
      {hud}
      {cardInfo !== null && cardSeat !== null && (
        <SeatCard
          row={cardInfo.row}
          number={cardInfo.number}
          priceCents={cardInfo.priceCents}
          accessible={cardInfo.accessible}
          available={availability[cardSeat] !== 0}
          selected={selectedSet.has(cardSeat)}
          onView={() => viewSeat(cardSeat)}
        />
      )}
      <KeyboardLayer
        venue={venue}
        store={store}
        getAvailability={() => availabilityRef.current}
        onSeatAction={onSeatClick}
        onInputChange={changeInput}
      />
      <Tooltip text={tooltip} anchored={input === "keyboard"} />
    </div>
  );
}
