"use client";

import { useFrame, useThree, type RootState } from "@react-three/fiber";
import type { Venue } from "@seatly/venue-core";
import { useEffect, useMemo, useRef } from "react";
import {
  BoxGeometry,
  DoubleSide,
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  NearestFilter,
  Quaternion,
  Scene,
  type Material,
  Vector3,
  WebGLRenderTarget,
} from "three";
import { OCCLUDER_LAYER } from "./occluder";
import { decodeId, fillIdColors } from "./id-codec";
import {
  isSamePick,
  recordedPick,
  resolvePickResult,
  resolveSeatModeMiss,
  type PickResult,
} from "./pick-result";

export type { PickResult };

export type PickMode = { kind: "section" } | { kind: "seat"; sectionIndex: number };

export type PickingLayerProps = {
  venue: Venue;
  mode: PickMode;
  /** Return false to reject the result: it is not recorded, so it is re-delivered later. */
  onPick: (result: PickResult) => boolean | void;
  /** Filled with a function that drops the cache and picks synchronously under the pointer. */
  pickNowRef?: { current: (() => void) | null };
};

const SEAT_SIZE: [number, number, number] = [0.45, 0.4, 0.45];
/** Section mode enlarges seats in x/z so corridors do not drop picks. */
const SECTION_SCALE = 1.6;

const matrix = new Matrix4();
const posVec = new Vector3();
const scaleVec = new Vector3();
const quat = new Quaternion();
const yAxis = new Vector3(0, 1, 0);
const clearColor = new Color();

/**
 * Off-screen GPU color-id picking. Renders a separate scene into a 1x1 target
 * through a view offset on the pixel under the pointer, at most once per frame
 * and only when the pointer, mode or camera changed.
 */
export function PickingLayer({ venue, mode, onPick, pickNowRef }: PickingLayerProps): null {
  const gl = useThree((s) => s.gl);
  const getState = useThree((s) => s.get);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  const pointer = useRef<{ x: number; y: number } | null>(null);
  const dirty = useRef(true);
  const lastKey = useRef("");
  const lastResult = useRef<PickResult | undefined>(undefined);
  const builtKind = useRef<"section" | "seat" | null>(null);
  const pixel = useMemo(() => new Uint8Array(4), []);

  const target = useMemo(() => {
    const t = new WebGLRenderTarget(1, 1, { minFilter: NearestFilter, magFilter: NearestFilter });
    t.texture.generateMipmaps = false;
    return t;
  }, []);
  const scene = useMemo(() => new Scene(), []);
  // Section ids, used for a second pass when the seat pass misses in seat mode.
  const sectionScene = useMemo(() => new Scene(), []);
  // Black, depth-writing override for occluders (walls, roof); decodes to id 0.
  const occluderMaterial = useMemo(
    () =>
      new MeshBasicMaterial({
        color: 0x000000,
        toneMapped: false,
        fog: false,
        side: DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: 2,
        polygonOffsetUnits: 2,
      }),
    [],
  );
  const geometry = useMemo(() => new BoxGeometry(...SEAT_SIZE), []);
  const material = useMemo(() => {
    const m = new MeshBasicMaterial({ toneMapped: false, fog: false });
    m.color.set(0xffffff);
    return m;
  }, []);

  const seatSectionIndex = mode.kind === "seat" ? mode.sectionIndex : -1;
  const buildMesh = (target: Scene, seatMode: boolean, sectionIdx: number): (() => void) => {
    const section = seatMode ? venue.sections[sectionIdx] : undefined;
    const start = section ? section.seatStart : 0;
    const count = section ? section.seatCount : venue.seatCount;
    const scale = seatMode ? 1 : SECTION_SCALE;
    const mesh = new InstancedMesh(geometry, material, Math.max(count, 1));
    mesh.count = count;
    mesh.frustumCulled = false;
    const ids = new Float32Array(count);
    const { positions, yaw, sectionIndex } = venue.seats;
    const array = mesh.instanceMatrix.array as Float32Array;
    for (let n = 0; n < count; n++) {
      const i = start + n;
      quat.setFromAxisAngle(yAxis, yaw[i]!);
      posVec.set(
        positions[i * 3]!,
        positions[i * 3 + 1]! + SEAT_SIZE[1] / 2,
        positions[i * 3 + 2]!,
      );
      scaleVec.set(scale, 1, scale);
      matrix.compose(posVec, quat, scaleVec).toArray(array, n * 16);
      ids[n] = (seatMode ? i : sectionIndex[i]!) + 1;
    }
    const colors = new Float32Array(Math.max(count, 1) * 3);
    fillIdColors(ids, colors);
    mesh.instanceColor = new InstancedBufferAttribute(colors, 3);
    mesh.instanceMatrix.needsUpdate = true;
    target.add(mesh);
    return () => {
      target.remove(mesh);
      mesh.dispose();
    };
  };

  useEffect(() => {
    const dispose = buildMesh(scene, seatSectionIndex >= 0, seatSectionIndex);
    builtKind.current = seatSectionIndex >= 0 ? "seat" : "section";
    lastResult.current = undefined;
    dirty.current = true;
    return () => {
      dispose();
      builtKind.current = null;
    };
  }, [venue, seatSectionIndex, scene, geometry, material]);

  useEffect(() => {
    if (seatSectionIndex < 0) return;
    return buildMesh(sectionScene, false, 0);
  }, [venue, seatSectionIndex >= 0, sectionScene, geometry, material]);

  useEffect(() => {
    dirty.current = true;
  }, [mode]);

  useEffect(() => {
    const el = gl.domElement;
    const onMove = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      pointer.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      dirty.current = true;
    };
    const onLeave = () => {
      pointer.current = null;
      dirty.current = false;
      lastKey.current = "";
      lastResult.current = recordedPick(null, onPickRef.current(null));
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerdown", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerdown", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [gl]);

  useEffect(
    () => () => {
      target.dispose();
      occluderMaterial.dispose();
      geometry.dispose();
      material.dispose();
    },
    [target, geometry, material, occluderMaterial],
  );

  const pick = (camera: RootState["camera"], mainScene: Scene) => {
    const p = pointer.current;
    if (!p) return;
    const cameraKey = `${camera.matrixWorld.elements.join(",")}|${(camera as { zoom: number }).zoom}`;
    if (!dirty.current && cameraKey === lastKey.current) return;
    dirty.current = false;
    lastKey.current = cameraKey;

    const el = gl.domElement;
    const width = el.clientWidth;
    const height = el.clientHeight;
    if (width === 0 || height === 0) return;

    let seatId = 0;
    let sectionId = 0;
    const prevTarget = gl.getRenderTarget();
    const prevAutoClear = gl.autoClear;
    const prevAlpha = gl.getClearAlpha();
    gl.getClearColor(clearColor);
    const hadOffset = camera.view?.enabled === true;
    const prevView = hadOffset ? { ...camera.view! } : null;
    try {
      camera.setViewOffset(width, height, Math.floor(p.x), Math.floor(p.y), 1, 1);
      gl.setRenderTarget(target);
      const readPass = (idScene: Scene): number => {
        gl.autoClear = true;
        gl.setClearColor(0x000000, 1);
        gl.clear();
        // Occluder pass: only OCCLUDER_LAYER objects of the main scene, drawn black.
        const prevMask = camera.layers.mask;
        const prevOverride: Material | null = mainScene.overrideMaterial;
        const prevBackground = mainScene.background;
        try {
          camera.layers.set(OCCLUDER_LAYER);
          mainScene.overrideMaterial = occluderMaterial;
          mainScene.background = null;
          gl.render(mainScene, camera);
        } finally {
          camera.layers.mask = prevMask;
          mainScene.overrideMaterial = prevOverride;
          mainScene.background = prevBackground;
        }
        // Id pass on top of the occluder depth.
        gl.autoClear = false;
        gl.render(idScene, camera);
        gl.readRenderTargetPixels(target, 0, 0, 1, 1, pixel);
        return decodeId(pixel[0]!, pixel[1]!, pixel[2]!);
      };
      seatId = readPass(scene);
      // Seat mode miss: a second pass with the section mesh, to allow switching sections.
      if (seatId === 0 && builtKind.current === "seat") sectionId = readPass(sectionScene);
    } finally {
      if (prevView) {
        camera.setViewOffset(
          prevView.fullWidth!,
          prevView.fullHeight!,
          prevView.offsetX!,
          prevView.offsetY!,
          prevView.width!,
          prevView.height!,
        );
      } else {
        camera.clearViewOffset();
      }
      gl.setRenderTarget(prevTarget);
      gl.autoClear = prevAutoClear;
      gl.setClearColor(clearColor, prevAlpha);
    }

    const result: PickResult =
      seatId === 0 && builtKind.current === "seat"
        ? resolveSeatModeMiss(seatSectionIndex, sectionId)
        : resolvePickResult(builtKind.current, seatId);
    if (isSamePick(lastResult.current, result)) return;
    // A rejected result is not remembered, so it is re-delivered once the gate opens.
    lastResult.current = recordedPick(result, onPickRef.current(result));
  };
  const pickRef = useRef(pick);
  pickRef.current = pick;

  useEffect(() => {
    if (!pickNowRef) return;
    pickNowRef.current = () => {
      lastResult.current = undefined;
      dirty.current = true;
      const s = getState();
      pickRef.current(s.camera, s.scene);
    };
    return () => {
      pickNowRef.current = null;
    };
  }, [pickNowRef, getState]);

  useFrame(({ camera, scene: mainScene }) => pick(camera, mainScene));

  return null;
}
