"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { getSeatInfo, getSectionSummary, type SeatInfo, type Venue } from "@seatly/venue-core";
import { useEffect, useMemo, useRef, useState } from "react";
import { getCameraLimits } from "./camera";
import { formatSectionTooltip } from "./hud/format";
import { Tooltip } from "./hud/Tooltip";
import { createInteractionStore } from "./interaction/store";
import { useInteraction } from "./interaction/use-interaction";
import { PickingLayer } from "./picking/PickingLayer";
import { getQualitySettings, type QualityPreset } from "./quality";
import { SeatField } from "./SeatField";
import { SectionOutline } from "./SectionOutline";
import { SelectionOutline } from "./SelectionOutline";
import { StadiumScene } from "./StadiumScene";
import { getStadiumExtent } from "./structure/geometry";

export type PickedSeat = {
  id: string;
  sectionId: string;
  row: number;
  number: number;
  priceCents: number;
  accessible: boolean;
};

export type SeatPickerProps = {
  venue: Venue;
  availability: Uint8Array;
  quality?: QualityPreset;
  initialSelection?: readonly string[];
  onSelectionChange?: (seats: PickedSeat[]) => void;
  onViewSeat?: (seat: PickedSeat) => void;
  onContinue?: (seats: PickedSeat[]) => void;
};

function toPickedSeat(info: SeatInfo): PickedSeat {
  return {
    id: info.id,
    sectionId: info.sectionId,
    row: info.row,
    number: info.number,
    priceCents: info.priceCents,
    accessible: info.accessible,
  };
}

export function SeatPicker({
  venue,
  availability,
  quality = "high",
  initialSelection,
  onSelectionChange,
}: SeatPickerProps) {
  const { config } = venue;
  const settings = useMemo(
    () => getQualitySettings(quality, typeof window === "undefined" ? 1 : window.devicePixelRatio),
    [quality],
  );
  const limits = useMemo(() => getCameraLimits(config), [config]);
  const far = limits.maxDistance + getStadiumExtent(config).radius;

  const onChangeRef = useRef(onSelectionChange);
  onChangeRef.current = onSelectionChange;
  const store = useMemo(() => {
    const indexById = new Map<string, number>();
    venue.seatIds.forEach((id, i) => indexById.set(id, i));
    const initial: number[] = [];
    for (const id of initialSelection ?? []) {
      const i = indexById.get(id);
      if (i !== undefined) initial.push(i);
    }
    return createInteractionStore({
      availability,
      initialSelection: initial,
      onSelectionChange: (selected) =>
        onChangeRef.current?.(selected.map((i) => toPickedSeat(getSeatInfo(venue, i)))),
    });
    // The store is created once per venue; availability changes go through setAvailability.
  }, [venue]);

  useEffect(() => {
    store.setAvailability(availability);
  }, [store, availability]);

  const view = useInteraction(store, (s) => s.view);
  const hoveredSection = useInteraction(store, (s) => s.hoveredSection);
  const selected = useInteraction(store, (s) => s.selected);
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const tooltip =
    view.kind === "overview" && hoveredSection !== null
      ? formatSectionTooltip(getSectionSummary(venue, availability, hoveredSection))
      : null;

  return (
    <div
      data-view={view.kind}
      style={{ position: "relative", width: "100%", height: "100%" }}
      onPointerMove={(e) => setPointer({ x: e.clientX, y: e.clientY })}
      onPointerLeave={() => store.hoverSection(null)}
    >
      <Canvas
        dpr={settings.dpr}
        shadows={settings.shadows}
        camera={{ position: limits.initialPosition, fov: 45, near: 1, far }}
      >
        <StadiumScene config={config} quality={settings} />
        <SeatField venue={venue} availability={availability} selected={selectedSet} />
        <SelectionOutline venue={venue} selected={selected} />
        {view.kind === "overview" && (
          <PickingLayer
            venue={venue}
            mode={{ kind: "section" }}
            onPick={(r) => store.hoverSection(r && r.kind === "section" ? r.index : null)}
          />
        )}
        {view.kind === "overview" && hoveredSection !== null && (
          <SectionOutline venue={venue} sectionIndex={hoveredSection} />
        )}
        <OrbitControls
          makeDefault
          target={limits.target}
          enablePan={false}
          enableDamping
          maxPolarAngle={limits.maxPolarAngle}
          minDistance={limits.minDistance}
          maxDistance={limits.maxDistance}
        />
      </Canvas>
      <Tooltip text={tooltip} x={pointer.x} y={pointer.y} />
    </div>
  );
}
