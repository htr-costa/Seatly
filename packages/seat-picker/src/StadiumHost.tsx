"use client";

import { useFrame, useThree } from "@react-three/fiber";
import type { EventInfo, Venue } from "@seatly/venue-core";
import { useEffect, useRef, type RefObject } from "react";
import type { PerspectiveCamera } from "three";
import { CameraDirector } from "./camera/director";
import {
  clamp,
  forwardOf,
  projectToScreen,
  screenRay,
  type CameraPose,
  type Vec3,
} from "./camera/pose";
import { attachPointerInput } from "./interaction/pointer-input";
import type { InteractionStore, View } from "./interaction/store";
import { isRealPointerMove, pointerOwnsHover, type InputMode } from "./keyboard/input-mode";
import type { PickResult } from "./picking/pick-result";
import { VenuePicker } from "./picking/raycast";
import type { QualitySettings } from "./quality";
import { Pipeline } from "./scene/pipeline";
import { loadSignFont } from "./scene/signs";
import { Stadium, type Pace } from "./scene/stadium";

/** The city fades into the night well before this. */
const FAR = 2600;
/** Longest wait for the sign font before drawing the signs with a fallback. */
const FONT_WAIT_MS = 1200;
/** Longest wait for the shaders before drawing anyway, which blocks the page until they are done. */
const SHADER_WAIT_MS = 10_000;
/**
 * Least time between two pictures while only the city moves. Up to 100 Hz every frame of the
 * display gets one; a faster display would draw the same small cars again and again for nothing.
 */
const CALM_MS = 9.5;
/** Longest step of the animation clock: slower frames play in slow motion instead of jumping. */
const MAX_STEP = 0.1;

export type StadiumControls = {
  /** Turns the head in a seat, radians. */
  look(yaw: number, pitch: number): void;
  /** Below 1 moves closer. */
  zoom(factor: number): void;
  /** Diagnostics: slows the animation clock down, so any moment of a flight can be captured. */
  setTimeScale(scale: number): void;
  getPose(): CameraPose | null;
};

export type StadiumHostProps = {
  venue: Venue;
  availability: Uint8Array;
  event?: EventInfo;
  store: InteractionStore;
  settings: QualitySettings;
  reducedMotion: boolean;
  inputRef: RefObject<InputMode>;
  /** Element that carries `data-settled`. */
  rootRef: RefObject<HTMLDivElement | null>;
  /** Floating tag; the host keeps it over the hovered section or seat. */
  tagRef: RefObject<HTMLDivElement | null>;
  controlsRef: RefObject<StadiumControls | null>;
  onTap: (hit: PickResult, pointerType: string, shift: boolean) => void;
  /** Interval between two consecutive frames of an animation, milliseconds. */
  onFrame: (intervalMs: number) => void;
  onReady: () => void;
};

type Scene = {
  stadium: Stadium;
  director: CameraDirector;
  picker: VenuePicker;
  /** False while its shaders compile: the canvas keeps what it shows. */
  drawable: boolean;
};

/** Settles with the promise, or without it after `ms`. */
function atMost(ms: number, promise: Promise<unknown>): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    promise.then(done, done);
  });
}

/** Top of the hovered section or seat, where its tag points. */
function tagAnchor(venue: Venue, store: InteractionStore): Vec3 | null {
  const { view, hoveredSection, hoveredSeat } = store.getState();
  const p = venue.seats.positions;
  if (view.kind === "section" && hoveredSeat !== null) {
    return [p[3 * hoveredSeat]!, p[3 * hoveredSeat + 1]! + 1.05, p[3 * hoveredSeat + 2]!];
  }
  if (view.kind === "seat" || hoveredSection === null) return null;
  const row = venue.sections[hoveredSection]!.rows.at(-1)!;
  const middle = row.seatStart + Math.floor(row.seatCount / 2);
  return [p[3 * middle]!, p[3 * middle + 1]! + 2, p[3 * middle + 2]!];
}

function applyPose(camera: PerspectiveCamera, pose: CameraPose, aspect: number): void {
  const [x, y, z] = pose.position;
  const f = forwardOf(pose);
  camera.position.set(x, y, z);
  camera.up.set(0, 1, 0);
  camera.lookAt(x + f[0], y + f[1], z + f[2]);
  if (camera.fov !== pose.fov || camera.near !== pose.near || camera.aspect !== aspect) {
    camera.fov = pose.fov;
    camera.near = pose.near;
    camera.far = FAR;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
}

/**
 * Runs the scene inside the R3F canvas: owns the camera, the pointer, picking and drawing. It
 * draws on demand and asks for another frame only while something moves.
 */
export function StadiumHost(props: StadiumHostProps) {
  const { venue, event, store, settings, reducedMotion } = props;
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);

  const latest = useRef(props);
  latest.current = props;
  const sceneRef = useRef<Scene | null>(null);
  const pipelineRef = useRef<Pipeline | null>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  /** What the last picture asked for, and the time of its frame. */
  const pace = useRef<Pace>("rest");
  const drawnAt = useRef(0);
  const timeScale = useRef(1);
  const sizeRef = useRef(size);
  sizeRef.current = size;

  const pick = (x: number, y: number, touch: boolean): PickResult => {
    const s = sceneRef.current;
    if (!s || s.director.flying) return null;
    const { width, height } = sizeRef.current;
    const ray = screenRay(s.director.pose, x, y, width, height);
    const { view } = store.getState();
    if (view.kind === "seat") return null;
    return view.kind === "section"
      ? s.picker.seat(ray, view.sectionIndex, touch)
      : s.picker.section(ray);
  };
  const applyHover = (hit: PickResult) => {
    const { view } = store.getState();
    const own = view.kind === "section" ? view.sectionIndex : null;
    const section = hit?.kind === "section" && hit.index !== own ? hit.index : null;
    store.hoverSection(section);
    store.hoverSeat(hit?.kind === "seat" ? hit.index : null);
    const pointed = section !== null || hit?.kind === "seat";
    gl.domElement.style.cursor = pointed ? "pointer" : "grab";
  };
  /** Draws with the very next frame: a canvas that changed its size is blank until then. */
  const redraw = () => {
    pace.current = "rest";
    invalidate();
  };
  /** From now until the camera rests, `data-settled` is false. */
  const unsettle = () => {
    const root = latest.current.rootRef.current;
    if (root) root.dataset.settled = "false";
  };
  /** Hover follows the picture when the camera, not the mouse, moved. */
  const pickAtRest = () => {
    const p = pointer.current;
    if (p && pointerOwnsHover(latest.current.inputRef.current)) applyHover(pick(p.x, p.y, false));
  };

  // Build the scene once per venue; everything else updates it in place.
  useEffect(() => {
    let cancelled = false;
    let built: Scene | null = null;
    let unsubscribe = () => {};
    const build = async () => {
      if (cancelled) return;
      const { availability } = latest.current;
      const stadium = new Stadium(venue, availability, event);
      const { width, height } = sizeRef.current;
      const director = new CameraDirector(venue, stadium.shape, width / height);
      const picker = new VenuePicker(venue, stadium.shape);
      const own: Scene = { stadium, director, picker, drawable: false };
      built = own;
      sceneRef.current = own;
      scene.add(stadium.group);

      let last: View | null = null;
      let selected: readonly number[] = [];
      const sync = () => {
        const s = store.getState();
        if (s.view !== last) {
          // The first view is where the camera starts, not a place to fly to.
          const animate = last !== null && !latest.current.reducedMotion;
          director.setView(s.view, animate);
          unsettle();
          last = s.view;
          stadium.seats.setFocus(s.view.kind === "section" ? s.view.sectionIndex : null);
          if (s.view.kind === "seat") stadium.seats.setViewer(s.view.seatIndex);
          stadium.touch();
        }
        if (s.selected !== selected) {
          selected = s.selected;
          stadium.seats.setSelected(selected);
        }
        stadium.seats.setHover(s.view.kind === "seat" ? null : s.hoveredSection);
        invalidate();
      };
      sync();
      unsubscribe = store.subscribe(sync);
      stadium.setDetail(latest.current.settings);
      await atMost(SHADER_WAIT_MS, pipelineRef.current!.compile(latest.current.settings));
      if (cancelled) return;
      own.drawable = true;
      latest.current.onReady();
      invalidate();
    };
    void atMost(FONT_WAIT_MS, loadSignFont()).then(build);
    return () => {
      cancelled = true;
      unsubscribe();
      if (built) {
        scene.remove(built.stadium.group);
        built.stadium.dispose();
      }
      sceneRef.current = null;
    };
  }, [venue, event, store, scene, invalidate]);

  useEffect(() => {
    sceneRef.current?.stadium.seats.setAvailability(props.availability);
    invalidate();
  }, [props.availability, invalidate]);

  useEffect(() => {
    const pipeline = new Pipeline(gl, scene, camera);
    pipelineRef.current = pipeline;
    return () => {
      pipeline.dispose();
      pipelineRef.current = null;
    };
  }, [gl, scene, camera]);

  useEffect(() => {
    const pipeline = pipelineRef.current!;
    let stale = false;
    const apply = () => {
      if (stale) return;
      gl.setPixelRatio(settings.dpr);
      gl.setSize(sizeRef.current.width, sizeRef.current.height, false);
      pipeline.setSize(sizeRef.current.width, sizeRef.current.height);
      pipeline.configure(settings);
      sceneRef.current?.stadium.setDetail(settings);
      redraw();
    };
    const drawn = sceneRef.current;
    if (!drawn?.drawable || pipeline.drawsLike(settings)) {
      apply();
    } else {
      // Other shaders: the last picture stays until they are ready.
      drawn.drawable = false;
      void atMost(SHADER_WAIT_MS, pipeline.compile(settings)).then(() => {
        drawn.drawable = true;
        apply();
      });
    }
    return () => {
      stale = true;
    };
  }, [gl, scene, camera, settings, invalidate]);

  useEffect(() => {
    gl.setSize(size.width, size.height, false);
    pipelineRef.current?.setSize(size.width, size.height);
    sceneRef.current?.director.setAspect(size.width / size.height);
    redraw();
  }, [gl, size.width, size.height, invalidate]);

  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = "none";
    const wake = () => {
      sceneRef.current?.stadium.touch();
      invalidate();
    };
    let lastMove: { x: number; y: number } | null = null;
    // three.js rebuilds its state on its own, but nobody else asks for the first frame.
    el.addEventListener("webglcontextrestored", wake);
    const detach = attachPointerInput(el, {
      onHover(x, y, type) {
        if (type === "touch") return;
        const next = { x, y };
        pointer.current = next;
        // The keyboard owns the focus until the mouse really moves.
        if (
          !pointerOwnsHover(latest.current.inputRef.current) &&
          !isRealPointerMove(lastMove, next)
        ) {
          return;
        }
        lastMove = next;
        if (!sceneRef.current?.director.flying) applyHover(pick(x, y, false));
        wake();
      },
      onLeave() {
        pointer.current = null;
        if (!pointerOwnsHover(latest.current.inputRef.current)) return;
        applyHover(null);
      },
      onDrag(dx, dy, at, type) {
        if (type !== "touch") pointer.current = at;
        sceneRef.current?.director.drag(dx, dy, sizeRef.current.height);
        unsettle();
        if (pointerOwnsHover(latest.current.inputRef.current)) applyHover(null);
        el.style.cursor = "grabbing";
        wake();
      },
      onZoom(factor) {
        sceneRef.current?.director.zoom(factor);
        unsettle();
        wake();
      },
      onTap(x, y, type, shift) {
        pointer.current = type === "touch" ? null : { x, y };
        if (!sceneRef.current || sceneRef.current.director.flying) return;
        wake();
        latest.current.onTap(pick(x, y, type === "touch"), type, shift);
      },
    });
    props.controlsRef.current = {
      look(yaw, pitch) {
        sceneRef.current?.director.look(yaw, pitch);
        unsettle();
        wake();
      },
      zoom(factor) {
        sceneRef.current?.director.zoom(factor);
        unsettle();
        wake();
      },
      setTimeScale(scale) {
        timeScale.current = scale;
        invalidate();
      },
      getPose: () => sceneRef.current?.director.pose ?? null,
    };
    return () => {
      detach();
      el.removeEventListener("webglcontextrestored", wake);
      props.controlsRef.current = null;
    };
  }, [gl, store, invalidate]);

  // Priority 1 replaces the default render of the canvas.
  useFrame(() => {
    const s = sceneRef.current;
    const pipeline = pipelineRef.current;
    if (!s?.drawable || !pipeline) return;
    const before = pace.current;
    // The time of the frame itself, without the jitter of a clock read somewhere inside it.
    const now = Number(document.timeline.currentTime);
    const interval = now - drawnAt.current;
    if (before === "calm" && interval < CALM_MS) {
      invalidate();
      return;
    }
    drawnAt.current = now;
    const { width, height } = sizeRef.current;
    // After a rest the interval is the whole pause: start again with one normal step.
    const step = before === "rest" ? 1 / 60 : clamp(interval / 1000, 1e-4, MAX_STEP);
    const dt = step * timeScale.current;

    const moving = dt > 0 && s.director.update(dt);
    const { view } = store.getState();
    if (view.kind !== "seat" && !s.director.flying) s.stadium.seats.setViewer(null);
    applyPose(camera, s.director.pose, width / height);
    const wanted = s.stadium.update(camera, dt, !reducedMotion);
    const blur = reducedMotion ? 0 : s.director.speed;
    pipeline.render(Math.max(dt, 1e-5), blur, s.director.pose.focus);

    const tag = props.tagRef.current;
    if (tag) {
      const anchor = s.director.flying ? null : tagAnchor(venue, store);
      const at = anchor && projectToScreen(s.director.pose, anchor, width, height);
      if (at) {
        const half = tag.offsetWidth / 2 + 12;
        const x = Math.min(Math.max(at.x, half), Math.max(half, width - half));
        const y = Math.min(Math.max(at.y, tag.offsetHeight + 12), height - 12);
        tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      }
      tag.style.visibility = at ? "visible" : "hidden";
    }

    // Only frames that follow each other tell how fast the device is.
    if (before === "full") latest.current.onFrame(interval);
    const root = props.rootRef.current;
    const settled = String(!moving);
    if (root && root.dataset.settled !== settled) {
      root.dataset.settled = settled;
      if (!moving) pickAtRest();
    }
    pace.current = moving ? "full" : wanted;
    if (pace.current !== "rest") invalidate();
  }, 1);

  return null;
}
