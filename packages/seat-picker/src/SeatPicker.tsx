"use client";

import { Canvas } from "@react-three/fiber";
import type { EventInfo, Venue } from "@seatly/venue-core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ErrorBoundary } from "./fallback/ErrorBoundary";
import { SeatListFallback } from "./fallback/SeatListFallback";
import { isWebGLAvailable } from "./fallback/webgl";
import { Controls } from "./hud/Controls";
import { Notice } from "./hud/Notice";
import { describeAction, describeNextStep, describePlace, namedSection } from "./hud/place";
import { SectionList } from "./hud/SectionList";
import { HUD_CSS } from "./hud/styles";
import { SummaryBar } from "./hud/SummaryBar";
import { summarizeSelection } from "./hud/summary";
import { Tag } from "./hud/Tag";
import { Ticket } from "./hud/Ticket";
import {
  selectionFromIds,
  toPickedSeat,
  toPickedSeats,
  type PickedSeat,
} from "./interaction/picked-seat";
import { createInteractionStore, MAX_SELECTED_SEATS } from "./interaction/store";
import { resolveTap } from "./interaction/tap";
import { useInteraction } from "./interaction/use-interaction";
import { nextInputMode, type InputMode } from "./keyboard/input-mode";
import { KeyboardLayer } from "./keyboard/KeyboardLayer";
import type { PickResult } from "./picking/pick-result";
import {
  AutoQuality,
  getQualitySettings,
  initialPreset,
  type QualityOption,
  type QualityPreset,
} from "./quality";
import { OpeningScreen } from "./opening";
import { StadiumHost, type StadiumControls } from "./StadiumHost";
import { useReducedMotion } from "./use-reduced-motion";

export type { PickedSeat };

/** Lets the host page drive the picker, for deep links and diagnostics. */
export type SeatPickerHandle = {
  showOverview(): void;
  /** Section and seat by their ids; false when the id is unknown. */
  showSection(sectionId: string): boolean;
  showSeat(seatId: string): boolean;
} & Pick<StadiumControls, "setTimeScale" | "getPose" | "look" | "zoom">;

export type SeatPickerProps = {
  /** Another venue starts the picker over, without a selection. */
  venue: Venue;
  /** One byte per seat of the venue; 0 is taken. */
  availability: Uint8Array;
  /** Match shown in the header, on the scoreboard and in the summary. */
  event?: EventInfo;
  /** `auto` (the default) follows the device. */
  quality?: QualityOption;
  initialSelection?: readonly string[];
  onSelectionChange?: (seats: PickedSeat[]) => void;
  /** The visitor sat down in a seat. */
  onViewSeat?: (seat: PickedSeat) => void;
  /** The visitor pressed the buy button. */
  onContinue?: (seats: PickedSeat[]) => void;
  /** Called once the scene is on screen. */
  onReady?: (handle: SeatPickerHandle) => void;
  /**
   * Called once there is something to use: the scene, or the list without WebGL. A host that shows
   * its own opening screen takes it away now.
   */
  onOpened?: () => void;
  /**
   * Shows the opening screen while the scene is prepared (the default). A host that already has
   * `OpeningScreen` from `@seatly/seat-picker/opening` in its HTML turns it off here.
   */
  openingScreen?: boolean;
  /** Reports the preset in use, which changes over time in `auto`. */
  onQualityChange?: (preset: QualityPreset) => void;
};

/** Milliseconds a lost WebGL context has to come back before the list takes over. */
const CONTEXT_GRACE_MS = 4000;

function readDevice() {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    coarsePointer: window.matchMedia("(pointer: coarse)").matches,
    cores: nav.hardwareConcurrency ?? 4,
    // Safari and Firefox do not report memory: assume enough.
    memoryGb: nav.deviceMemory ?? 8,
  };
}

/** The preset to draw with; `auto` measures frames and settles. */
function useQuality(option: QualityOption) {
  const [auto] = useState(() =>
    typeof window === "undefined" ? null : new AutoQuality(initialPreset(readDevice())),
  );
  const [measured, setMeasured] = useState<QualityPreset>(auto?.preset ?? "medium");
  const onFrame = useCallback(
    (intervalMs: number) => {
      if (option === "auto" && auto?.sample(intervalMs)) setMeasured(auto.preset);
    },
    [option, auto],
  );
  return { preset: option === "auto" ? measured : option, onFrame };
}

let nextStoreId = 0;

export function SeatPicker(props: SeatPickerProps) {
  const { venue, availability, quality = "auto", initialSelection } = props;
  const latest = useRef(props);
  latest.current = props;

  // Hosts often write the event inline; only another match may rebuild the scene.
  const eventKey = JSON.stringify(props.event);
  const event = useMemo(() => props.event, [eventKey]);

  const { store, id } = useMemo(
    () => ({
      id: nextStoreId++,
      store: createInteractionStore({
        availability,
        initialSelection: selectionFromIds(venue, initialSelection),
        onSelectionChange: (selected) =>
          latest.current.onSelectionChange?.(toPickedSeats(venue, selected)),
      }),
    }),
    // The store is created once per venue; availability changes go through setAvailability.
    [venue],
  );
  useEffect(() => store.setAvailability(availability), [store, availability]);

  // Checked once on mount (client only, so SSR and hydration never mismatch); null = not yet.
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => setWebgl(isWebGLAvailable()), []);

  const [openedId, setOpenedId] = useState<number | null>(null);
  const markOpened = useCallback(() => {
    setOpenedId(id);
    latest.current.onOpened?.();
  }, [id]);
  useEffect(() => {
    if (webgl === false) markOpened();
  }, [webgl, markOpened]);

  const picker = webgl ? (
    <Picker3D
      // Another venue starts over: nothing of the old one may be left in the interface.
      key={id}
      {...props}
      quality={quality}
      event={event}
      store={store}
      onReady={(handle) => {
        markOpened();
        props.onReady?.(handle);
      }}
      onFailed={() => setWebgl(false)}
    />
  ) : (
    webgl === false && <PickerList {...props} store={store} />
  );
  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      {picker}
      {props.openingScreen !== false && (
        <OpeningScreen key={id} name={venue.config.name} done={openedId === id} />
      )}
    </div>
  );
}

type InnerProps = SeatPickerProps & { store: ReturnType<typeof createInteractionStore> };

const limitNotice = `You can select up to ${MAX_SELECTED_SEATS} seats.`;

/** The same choices as a list, for browsers without WebGL. */
function PickerList({ venue, availability, store, onContinue }: InnerProps) {
  const selected = useInteraction(store, (s) => s.selected);
  const notice = useInteraction(store, (s) => s.notice);
  const dismiss = useCallback(() => store.dismissNotice(), [store]);
  const seats = useMemo(() => toPickedSeats(venue, selected), [venue, selected]);
  const summary = summarizeSelection(seats);
  return (
    <div className="seatly">
      <style>{HUD_CSS}</style>
      <SeatListFallback venue={venue} availability={availability} store={store} />
      <Notice text={notice === "limit" ? limitNotice : null} onDismiss={dismiss} />
      <SummaryBar
        label={summary.label}
        count={summary.count}
        onContinue={() => onContinue?.(seats)}
      />
    </div>
  );
}

function Picker3D(props: InnerProps & { quality: QualityOption; onFailed: () => void }) {
  const { venue, availability, event, store, onFailed } = props;
  const latest = useRef(props);
  latest.current = props;

  const rootRef = useRef<HTMLDivElement>(null);
  const tagRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<StadiumControls>(null);
  const listButtonRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<InputMode>("pointer");
  const [input, setInput] = useState<InputMode>("pointer");
  // Browsers may show the focus ring for a click that moves the focus here; a key brings it back.
  const [clicked, setClicked] = useState(false);
  useEffect(() => {
    const onKey = () => setClicked(false);
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
  const [ready, setReady] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [lastSection, setLastSection] = useState<number | null>(null);
  const reducedMotion = useReducedMotion();

  const { preset, onFrame } = useQuality(props.quality);
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() =>
      setBox({ width: el.clientWidth, height: el.clientHeight }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // Most resizes change no setting; the same object then spares the effects a rebuild.
  const wanted = getQualitySettings(preset, window.devicePixelRatio, box?.width, box?.height);
  const settings = useMemo(() => wanted, [JSON.stringify(wanted)]);
  useEffect(() => latest.current.onQualityChange?.(preset), [preset]);

  const view = useInteraction(store, (s) => s.view);
  const hoveredSection = useInteraction(store, (s) => s.hoveredSection);
  const hoveredSeat = useInteraction(store, (s) => s.hoveredSeat);
  const selected = useInteraction(store, (s) => s.selected);
  const notice = useInteraction(store, (s) => s.notice);
  const dismissNotice = useCallback(() => {
    // The notice may leave while its button has the focus.
    const focused = document.activeElement?.closest(".seatly-notice") != null;
    store.dismissNotice();
    if (focused) rootRef.current?.focus({ preventScroll: true });
  }, [store]);

  const changeInput = useCallback((e: Parameters<typeof nextInputMode>[1]) => {
    inputRef.current = nextInputMode(inputRef.current, e);
    setInput(inputRef.current);
  }, []);

  useEffect(() => {
    if (view.kind !== "overview") setLastSection(view.sectionIndex);
  }, [view]);

  const enterSection = useCallback(
    (index: number) => {
      store.hoverSection(null);
      store.enterSection(index);
    },
    [store],
  );
  /** Sits in a seat, taking it when it is free and the limit allows. */
  const dive = useCallback(
    (seatIndex: number) => {
      if (latest.current.availability[seatIndex] === 0) return;
      store.ensureSeat(seatIndex);
      store.enterSeat(seatIndex, venue.seats.sectionIndex[seatIndex]!);
      latest.current.onViewSeat?.(toPickedSeat(venue, seatIndex));
    },
    [store, venue],
  );

  const onTap = useCallback(
    (hit: PickResult, pointerType: string, shift: boolean) => {
      const state = store.getState();
      const seat = hit?.kind === "seat" ? hit.index : -1;
      const action = resolveTap({
        view: state.view,
        hit,
        available: latest.current.availability[seat] !== 0,
        selected: state.selected.includes(seat),
        pointerType,
        shift,
      });
      const touch = pointerType === "touch";
      if (action.type === "enter") enterSection(action.sectionIndex);
      else if (action.type === "dive") dive(action.seatIndex);
      else if (action.type === "back") store.back();
      else if (action.type === "inspect") store.hoverSeat(action.seatIndex);
      else if (action.type === "toggle") {
        const removes = state.selected.includes(action.seatIndex);
        store.toggleSeat(action.seatIndex);
        // Touch has no hover: the tapped seat stays described until the next tap.
        if (touch) store.hoverSeat(removes ? null : action.seatIndex);
      } else if (touch && state.view.kind === "section") store.hoverSeat(null);
    },
    [store, dive, enterSection],
  );

  const handle = useMemo<SeatPickerHandle>(
    () => ({
      showOverview() {
        while (store.getState().view.kind !== "overview") store.back();
      },
      showSection(id) {
        const index = venue.sections.findIndex((s) => s.id === id);
        if (index < 0) return false;
        enterSection(index);
        return true;
      },
      showSeat(id) {
        const index = venue.seatIndexById.get(id);
        if (index === undefined) return false;
        store.enterSeat(index, venue.seats.sectionIndex[index]!);
        return true;
      },
      setTimeScale: (scale) => controlsRef.current?.setTimeScale(scale),
      getPose: () => controlsRef.current?.getPose() ?? null,
      look: (yaw, pitch) => controlsRef.current?.look(yaw, pitch),
      zoom: (factor) => controlsRef.current?.zoom(factor),
    }),
    [store, venue, enterSection],
  );
  const onReady = useCallback(() => {
    setReady(true);
    latest.current.onReady?.(handle);
  }, [handle]);

  /** Runs an action of the ticket; its button may vanish, so the focus returns to the picker. */
  const act = (action: () => void) => () => {
    action();
    rootRef.current?.focus({ preventScroll: true });
  };

  const detailSeat = input === "touch" && view.kind === "section" ? hoveredSeat : null;
  const placeInput = {
    venue,
    availability,
    view,
    hoveredSection,
    detailSeat,
    lastSection,
    selected,
  };
  const action = describeAction(placeInput);
  const place = describePlace(placeInput);
  const canSeeView = detailSeat !== null && availability[detailSeat] !== 0;

  return (
    <div
      ref={rootRef}
      className="seatly"
      data-view={view.kind}
      data-section={view.kind === "overview" ? undefined : venue.sections[view.sectionIndex]?.id}
      data-seat={view.kind === "seat" ? venue.seatIds[view.seatIndex] : undefined}
      data-hover-section={hoveredSection === null ? undefined : venue.sections[hoveredSection]?.id}
      data-hover-seat={hoveredSeat === null ? undefined : venue.seatIds[hoveredSeat]}
      data-quality={preset}
      data-ready={ready}
      data-clicked={clicked}
      role="application"
      aria-label={
        "Seat picker. Arrow keys move, Enter opens a section or a seat view, " +
        "Space selects a seat, Escape goes back."
      }
      tabIndex={0}
      onPointerDown={(e) => {
        changeInput("pointerdown");
        setClicked(true);
        if (e.pointerType === "touch") changeInput("touchdown");
        if (e.target instanceof HTMLCanvasElement) {
          e.currentTarget.focus({ preventScroll: true });
        }
      }}
    >
      <style>{HUD_CSS}</style>
      <div className="seatly-stage" data-ready={ready}>
        <ErrorBoundary fallback={null} onError={onFailed}>
          <Canvas
            frameloop="demand"
            dpr={settings.dpr}
            gl={{ antialias: true, powerPreference: "high-performance", stencil: false }}
            onCreated={({ gl }) => watchContext(gl.domElement, () => latest.current.onFailed())}
          >
            <StadiumHost
              venue={venue}
              availability={availability}
              event={event}
              store={store}
              settings={settings}
              reducedMotion={reducedMotion}
              inputRef={inputRef}
              rootRef={rootRef}
              tagRef={tagRef}
              controlsRef={controlsRef}
              onTap={onTap}
              onFrame={onFrame}
              onReady={onReady}
            />
          </Canvas>
        </ErrorBoundary>
      </div>
      {reducedMotion && ready && (
        <div className="seatly-cut" key={JSON.stringify(view)} aria-hidden="true" />
      )}
      <div className="seatly-shade" aria-hidden="true" />
      {input !== "touch" && (
        <Tag
          venue={venue}
          availability={availability}
          view={view}
          hoveredSection={hoveredSection}
          hoveredSeat={hoveredSeat}
          selected={selected}
          tagRef={tagRef}
        />
      )}
      <Controls
        back={place.back}
        onBack={act(() => store.back())}
        onOpenList={view.kind === "seat" ? null : () => setListOpen(true)}
        listOpen={listOpen}
        listButtonRef={listButtonRef}
      />
      <Ticket
        venue={venue}
        event={event}
        place={place}
        section={view.kind === "overview" ? namedSection(placeInput) : view.sectionIndex}
        seat={view.kind === "seat" ? view.seatIndex : detailSeat}
        seatDetails={detailSeat !== null}
        action={action}
        nextStep={describeNextStep(placeInput)}
        selected={selected}
        hint={view.kind === "seat" ? "Drag to look around" : null}
        onSeeView={canSeeView ? act(() => dive(detailSeat)) : null}
        onRemove={(i) => act(() => store.toggleSeat(i))()}
        onAction={() => {
          // Buying keeps the focus on its button, where a dialog of the shop returns it.
          if (action?.kind === "buy") props.onContinue?.(toPickedSeats(venue, selected));
          else if (action?.kind === "select") store.toggleSeat(action.seatIndex);
          else if (action?.kind === "enter") act(() => enterSection(action.sectionIndex))();
        }}
      />
      <Notice text={notice === "limit" ? limitNotice : null} onDismiss={dismissNotice} />
      <KeyboardLayer
        venue={venue}
        store={store}
        getAvailability={() => latest.current.availability}
        onToggleSeat={(i) => store.toggleSeat(i)}
        onDive={dive}
        onLook={(yaw, pitch) => controlsRef.current?.look(yaw, pitch)}
        onZoom={(factor) => controlsRef.current?.zoom(factor)}
        onInputChange={changeInput}
      />
      {listOpen && (
        <SectionList
          venue={venue}
          availability={availability}
          onFocusSection={(i) => {
            if (store.getState().view.kind === "overview") store.hoverSection(i);
          }}
          onChoose={(i) =>
            act(() => {
              setListOpen(false);
              enterSection(i);
            })()
          }
          onClose={() => {
            store.hoverSection(null);
            setListOpen(false);
            listButtonRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}

/** Falls back when a lost context does not return; three.js restores the scene when it does. */
function watchContext(canvas: HTMLCanvasElement, onGone: () => void): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  canvas.addEventListener("webglcontextlost", () => {
    timer = setTimeout(() => {
      // R3F drops the context on purpose when the picker unmounts.
      if (canvas.isConnected) onGone();
    }, CONTEXT_GRACE_MS);
  });
  canvas.addEventListener("webglcontextrestored", () => clearTimeout(timer));
}
