"use client";

import { useEffect, useMemo, useRef } from "react";
import { useTexture } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useControls } from "leva";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

import { createGrassFieldUniforms } from "../grassField/uniforms";
import { GRASS_PRESETS } from "../grassField/presets";
import { makeGroundMaterial } from "../grassField/materials/groundMaterial";
import { scatterBlades, scatterFlowers } from "../grassField/utils/scatter";
import {
  useGrassControls,
  useFlowerControls,
} from "../grassField/utils/controls";
import { terrainHeight, terrainNormal, WATER_LEVEL } from "./heightfield";
import PropsLayer from "./PropsLayer";

// ─────────────────────────────────────────────────────────────────────────────
// InfiniteTerrain — chunk-streamed endless world built on the stylized shaders.
//
// The world is divided into square chunks on a fixed grid. Every frame we look
// at where the camera's orbit target is, queue any missing chunks inside the
// view radius (nearest first), build a small budget of them, and dispose the
// ones that fell out of range. Because terrainHeight() is a pure function of
// world X/Z, a chunk can be (re)built at any time and always comes out
// identical — walking away and back gives you the same hills.
//
// Grass is the expensive part, so it streams on a SMALLER radius than the
// ground: far chunks are bare terrain (which reads fine at that distance),
// near chunks get blades + flowers scattered on their above-water, not-too-
// steep triangles. When a grassy chunk drifts out of the grass radius its
// instanced meshes are dropped but the ground stays.
//
// All chunks share ONE ground material and one uniforms bag — the same bag the
// blades read — so ground, blades and flowers stay in perfect color/wind/dirt
// agreement exactly like the original single-island field.
// ─────────────────────────────────────────────────────────────────────────────

const FLOWER_TEX_A = [
  "/assets/textures/flower/flowers.png",
  "/assets/textures/flower/flowersRGB.png",
  "/assets/textures/flower/flowersGradient.png",
] as [string, string, string];
const FLOWER_TEX_B = [
  "/assets/textures/flower3/flowers.png",
  "/assets/textures/flower3/flowersRGB.png",
  "/assets/textures/flower3/flowersGradient.png",
] as [string, string, string];

/** Blades only grow above this height — keeps them off beaches' waterline. */
const GRASS_MIN_Y = 0.15;
/** Flowers sit a little higher up the shore than the grass. */
const FLOWER_MIN_Y = 0.35;
/** Triangles steeper than this (face normal Y) get no grass — bare hillsides. */
const GRASS_MAX_SLOPE_NY = 0.55;

interface Chunk {
  ix: number;
  iz: number;
  group: THREE.Group;
  groundGeometry: THREE.BufferGeometry;
  /** Instanced blade/flower meshes, present only while inside the grass radius. */
  grassObjects: THREE.Object3D[];
  /** 0 = full-density ring (with flowers), 1 = sparse outer ring, -1 = bare. */
  grassBand: number;
}

export interface InfiniteTerrainProps {
  preset?: string;
  wireframe?: boolean;
  onLoaded?: () => void;
}

export default function InfiniteTerrain({
  preset = "default",
  wireframe = false,
  onLoaded,
}: InfiniteTerrainProps) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;

  const [maskA, rgbA, gradA] = useTexture(FLOWER_TEX_A);
  const [maskB, rgbB, gradB] = useTexture(FLOWER_TEX_B);

  const [grass, setGrass] = useGrassControls();
  const flowers = useFlowerControls();

  const t = useControls("Infinite Terrain", {
    tChunkSize: { value: 40, min: 16, max: 80, step: 8, label: "Chunk Size (rebuilds)" },
    tChunkSegs: { value: 40, min: 16, max: 96, step: 8, label: "Chunk Segments (rebuilds)" },
    tViewRadius: { value: 6, min: 2, max: 12, step: 1, label: "View Radius (chunks)" },
    tGrassRadius: { value: 60, min: 20, max: 160, step: 5, label: "Grass Radius (world u)" },
    tGrassDensity: { value: 14, min: 1, max: 120, step: 1, label: "Grass Density (/u² — rebuilds)" },
    tMaxBladesPerChunk: { value: 20000, min: 1000, max: 60000, step: 1000, label: "Max Blades / Chunk" },
    tFlowerDensity: { value: 0.35, min: 0, max: 4, step: 0.05, label: "Flower Density (/u²)" },
    tHeightScale: { value: 1, min: 0.25, max: 2.5, step: 0.05, label: "Height Scale (rebuilds)" },
    tMoveSpeed: { value: 14, min: 2, max: 60, step: 1, label: "Move Speed (WASD)" },
  });

  useEffect(() => {
    const p = GRASS_PRESETS[preset];
    if (!p) return;
    setGrass({ ...GRASS_PRESETS.default.values, ...p.values });
  }, [preset, setGrass]);

  const u = useMemo(() => createGrassFieldUniforms(), []);

  useEffect(() => {
    u.flowerTexA.uFlowerMask.value = maskA;
    u.flowerTexA.uFlowerRGB.value = rgbA;
    u.flowerTexA.uFlowerGradient.value = gradA;
    u.flowerTexB.uFlowerMask.value = maskB;
    u.flowerTexB.uFlowerRGB.value = rgbB;
    u.flowerTexB.uFlowerGradient.value = gradB;
  }, [u, maskA, rgbA, gradA, maskB, rgbB, gradB]);

  const groundMaterial = useMemo(
    () => makeGroundMaterial(u.surface, new THREE.Color("#444444")),
    [u],
  );
  useEffect(() => {
    groundMaterial.wireframe = wireframe;
  }, [groundMaterial, wireframe]);
  useEffect(() => () => groundMaterial.dispose(), [groundMaterial]);

  /** Root that owns every chunk group. */
  const root = useMemo(() => new THREE.Group(), []);
  const chunks = useRef(new Map<string, Chunk>());
  const loadedFired = useRef(false);

  // Everything that forces a full re-generation when it changes.
  const rebuildKey = JSON.stringify([
    t.tChunkSize,
    t.tChunkSegs,
    t.tGrassDensity,
    t.tMaxBladesPerChunk,
    t.tFlowerDensity,
    t.tHeightScale,
    grass.grMinWidth,
    grass.grMaxWidth,
    grass.grMinLength,
    grass.grMaxLength,
    grass.grTiltMax,
    grass.grSegments,
    flowers.flEnabled,
    flowers.flSize,
    flowers.flMixA,
  ]);
  const activeRebuildKey = useRef(rebuildKey);

  // ── Movement (WASD / arrows + Shift; Space/E climb, C/Q descend) ───────────
  const keys = useRef<Record<string, boolean>>({});
  /** Rig height above the terrain (or the water, whichever is higher). */
  const flyOffset = useRef(1.0);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space") e.preventDefault(); // keep the page from scrolling
      keys.current[e.code] = true;
    };
    const up = (e: KeyboardEvent) => {
      keys.current[e.code] = false;
    };
    const blur = () => {
      keys.current = {};
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  // ── Chunk building ──────────────────────────────────────────────────────────

  const heightAt = (x: number, z: number) =>
    terrainHeight(x, z) * t.tHeightScale;

  function buildGroundMesh(ix: number, iz: number): THREE.Mesh {
    const size = t.tChunkSize;
    const segs = t.tChunkSegs;
    const ccx = (ix + 0.5) * size;
    const ccz = (iz + 0.5) * size;

    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    geo.translate(ccx, 0, ccz); // WORLD coordinates: mesh stays at the origin

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const nrm = geo.attributes.normal as THREE.BufferAttribute;
    const n = { x: 0, y: 1, z: 0 };
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, heightAt(x, z));
      terrainNormal(x, z, n, t.tHeightScale);
      nrm.setXYZ(i, n.x, n.y, n.z);
    }
    geo.computeBoundingSphere();

    const mesh = new THREE.Mesh(geo, groundMaterial);
    mesh.receiveShadow = true;
    return mesh;
  }

  /** World-space triangles of a chunk that can carry vegetation: above the
   *  water line and not too steep. Returned as a throwaway mesh for the
   *  area-weighted scatter samplers. */
  function buildScatterProxy(
    ground: THREE.Mesh,
    minY: number,
  ): THREE.Mesh | null {
    const src = ground.geometry;
    const pos = src.attributes.position as THREE.BufferAttribute;
    const idx = src.index!;
    const out: number[] = [];

    const ax = new THREE.Vector3();
    const bx = new THREE.Vector3();
    const cx = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const fn = new THREE.Vector3();

    for (let f = 0; f < idx.count; f += 3) {
      ax.fromBufferAttribute(pos, idx.getX(f));
      bx.fromBufferAttribute(pos, idx.getX(f + 1));
      cx.fromBufferAttribute(pos, idx.getX(f + 2));
      if (ax.y < minY || bx.y < minY || cx.y < minY) continue;
      fn.crossVectors(ab.subVectors(bx, ax), ac.subVectors(cx, ax)).normalize();
      if (fn.y < GRASS_MAX_SLOPE_NY) continue;
      out.push(ax.x, ax.y, ax.z, bx.x, bx.y, bx.z, cx.x, cx.y, cx.z);
    }
    if (out.length === 0) return null;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
    const mesh = new THREE.Mesh(geo);
    mesh.updateMatrixWorld();
    return mesh;
  }

  /** Bounding sphere covering a chunk column — lets the world-space instanced
   *  meshes frustum-cull per chunk (scatterBlades disables culling because it
   *  can't know the instance bounds; we can). */
  function chunkBounds(ix: number, iz: number): THREE.Sphere {
    const size = t.tChunkSize;
    return new THREE.Sphere(
      new THREE.Vector3((ix + 0.5) * size, 4 * t.tHeightScale, (iz + 0.5) * size),
      size * 0.71 + 18 * t.tHeightScale,
    );
  }

  function addGrassToChunk(chunk: Chunk, band: number) {
    const ground = chunk.group.children[0] as THREE.Mesh;
    // The outer ring carries ~30% density: at that distance individual blades
    // stop being readable, but the color/wind motion still has to be there.
    const sparse = band > 0;

    const bladeProxy = buildScatterProxy(ground, GRASS_MIN_Y);
    if (bladeProxy) {
      const blades = scatterBlades(bladeProxy, {
        uniforms: u.surface,
        density: t.tGrassDensity * (sparse ? 0.3 : 1),
        maxCount: Math.round(t.tMaxBladesPerChunk * (sparse ? 0.3 : 1)),
        minWidth: grass.grMinWidth,
        maxWidth: grass.grMaxWidth,
        minLength: grass.grMinLength,
        maxLength: grass.grMaxLength,
        tiltMax: grass.grTiltMax,
        segments: grass.grSegments,
      });
      blades.geometry.boundingSphere = chunkBounds(chunk.ix, chunk.iz);
      blades.frustumCulled = true;
      chunk.group.add(blades);
      chunk.grassObjects.push(blades);
      bladeProxy.geometry.dispose();
    }

    if (!sparse && flowers.flEnabled && t.tFlowerDensity > 0) {
      const flowerProxy = buildScatterProxy(ground, FLOWER_MIN_Y);
      if (flowerProxy) {
        const meshes = scatterFlowers(flowerProxy, {
          uniforms: u.flower,
          texA: u.flowerTexA,
          texB: u.flowerTexB,
          dirt: u.surface,
          density: t.tFlowerDensity,
          maxCount: 4000,
          size: flowers.flSize,
          mixA: flowers.flMixA,
        });
        for (const m of meshes) {
          m.geometry.boundingSphere = chunkBounds(chunk.ix, chunk.iz);
          m.frustumCulled = true;
          chunk.group.add(m);
          chunk.grassObjects.push(m);
        }
        flowerProxy.geometry.dispose();
      }
    }
    chunk.grassBand = band;
  }

  function removeGrassFromChunk(chunk: Chunk) {
    for (const obj of chunk.grassObjects) {
      chunk.group.remove(obj);
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) m?.dispose();
      (mesh.customDepthMaterial as THREE.Material | undefined)?.dispose();
    }
    chunk.grassObjects.length = 0;
    chunk.grassBand = -1;
  }

  function buildChunk(ix: number, iz: number, band: number): Chunk {
    const group = new THREE.Group();
    const ground = buildGroundMesh(ix, iz);
    group.add(ground);
    const chunk: Chunk = {
      ix,
      iz,
      group,
      groundGeometry: ground.geometry,
      grassObjects: [],
      grassBand: -1,
    };
    if (band >= 0) addGrassToChunk(chunk, band);
    root.add(group);
    return chunk;
  }

  function disposeChunk(chunk: Chunk) {
    removeGrassFromChunk(chunk);
    root.remove(chunk.group);
    chunk.groundGeometry.dispose(); // ground material is shared — never disposed here
  }

  function disposeAll() {
    for (const chunk of chunks.current.values()) disposeChunk(chunk);
    chunks.current.clear();
  }

  useEffect(() => () => disposeAll(), []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Per-frame: move, stream, sync uniforms ──────────────────────────────────

  const sun = useMemo(
    () => ({
      light: null as THREE.DirectionalLight | null,
      pos: new THREE.Vector3(),
      target: new THREE.Vector3(),
    }),
    [],
  );
  const anchor = useMemo(() => new THREE.Vector3(), []);
  const moveVec = useMemo(() => new THREE.Vector3(), []);
  const fwd = useMemo(() => new THREE.Vector3(), []);
  const right = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);

    // ── Movement: WASD pans the orbit target (and camera) across the world;
    //    the rig then eases to terrain height so you glide over hills & water.
    const k = keys.current;
    const mf = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
    const mr = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    const sprint = k.ShiftLeft || k.ShiftRight ? 3 : 1;
    const climb =
      (k.Space || k.KeyE ? 1 : 0) - (k.KeyC || k.KeyQ ? 1 : 0);
    if (climb !== 0) {
      flyOffset.current = THREE.MathUtils.clamp(
        flyOffset.current + climb * t.tMoveSpeed * sprint * 0.75 * dt,
        1.0,
        400,
      );
    }
    const target = controls?.target;
    if (target) {
      if (mf !== 0 || mr !== 0) {
        fwd.subVectors(target, camera.position);
        fwd.y = 0;
        if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
        fwd.normalize();
        right.crossVectors(fwd, THREE.Object3D.DEFAULT_UP).normalize();
        moveVec
          .copy(fwd)
          .multiplyScalar(mf)
          .addScaledVector(right, mr)
          .normalize()
          .multiplyScalar(t.tMoveSpeed * sprint * dt);
        target.add(moveVec);
        camera.position.add(moveVec);
      }
      const groundY =
        Math.max(heightAt(target.x, target.z), WATER_LEVEL) + flyOffset.current;
      const dy = (groundY - target.y) * Math.min(1, dt * 3);
      target.y += dy;
      camera.position.y += dy;
      anchor.copy(target);
    } else {
      anchor.copy(camera.position);
    }

    // ── Streaming ────────────────────────────────────────────────────────────
    if (activeRebuildKey.current !== rebuildKey) {
      activeRebuildKey.current = rebuildKey;
      disposeAll();
    }

    const size = t.tChunkSize;
    const R = t.tViewRadius;
    const aix = Math.floor(anchor.x / size);
    const aiz = Math.floor(anchor.z / size);

    const centerDist = (ix: number, iz: number) => {
      const dx = (ix + 0.5) * size - anchor.x;
      const dz = (iz + 0.5) * size - anchor.z;
      return Math.sqrt(dx * dx + dz * dz);
    };

    // Missing chunks inside the view circle, nearest first.
    const wanted: { ix: number; iz: number; d: number }[] = [];
    for (let dx = -R; dx <= R; dx++) {
      for (let dz = -R; dz <= R; dz++) {
        if (dx * dx + dz * dz > R * R + 0.5) continue;
        const ix = aix + dx;
        const iz = aiz + dz;
        if (chunks.current.has(`${ix},${iz}`)) continue;
        wanted.push({ ix, iz, d: centerDist(ix, iz) });
      }
    }
    wanted.sort((a, b) => a.d - b.d);

    // Two grass rings: full density (+flowers) near the camera, ~30% density
    // out to the grass radius, bare ground beyond. The ±hysteresis margins keep
    // chunks from rebuilding back and forth while hovering on a boundary.
    const nearR = t.tGrassRadius * 0.55;
    const bandFor = (d: number) => (d < nearR ? 0 : d < t.tGrassRadius ? 1 : -1);

    // Budget: grass chunks are ~10× the build cost of bare ground, so one
    // grassy chunk OR a couple of bare ones per frame keeps the frame steady.
    let grassBudget = 1;
    let groundBudget = 2;
    for (const w of wanted) {
      const band = bandFor(w.d);
      if (band >= 0) {
        if (grassBudget <= 0) continue;
        grassBudget--;
      } else {
        if (groundBudget <= 0) break;
        groundBudget--;
      }
      chunks.current.set(`${w.ix},${w.iz}`, buildChunk(w.ix, w.iz, band));
    }

    // Upgrade / downgrade grass on existing chunks; drop out-of-range chunks.
    const dropDist = (R + 1.5) * size;
    const margin = 8;
    for (const [key, chunk] of chunks.current) {
      const d = centerDist(chunk.ix, chunk.iz);
      if (d > dropDist) {
        disposeChunk(chunk);
        chunks.current.delete(key);
        continue;
      }
      if (chunk.grassBand >= 0 && d > t.tGrassRadius + margin) {
        removeGrassFromChunk(chunk); // dropping instances is cheap — no budget
        continue;
      }
      if (grassBudget <= 0) continue;
      if (chunk.grassBand === -1 && d < t.tGrassRadius - margin) {
        grassBudget--;
        addGrassToChunk(chunk, bandFor(d));
      } else if (chunk.grassBand === 1 && d < nearR - margin) {
        grassBudget--;
        removeGrassFromChunk(chunk);
        addGrassToChunk(chunk, 0);
      } else if (chunk.grassBand === 0 && d > nearR + margin) {
        grassBudget--;
        removeGrassFromChunk(chunk);
        addGrassToChunk(chunk, 1);
      }
    }

    if (!loadedFired.current && wanted.length === 0 && chunks.current.size > 0) {
      loadedFired.current = true;
      onLoaded?.();
    }

    // ── Uniform sync (same contract as ProceduralGrassField) ────────────────
    const s = u.surface;
    const f = u.flower;

    s.uTime.value = (s.uTime.value + delta) % 3600;

    if (!sun.light) {
      state.scene.traverse((o) => {
        if (!sun.light && (o as THREE.DirectionalLight).isDirectionalLight) {
          sun.light = o as THREE.DirectionalLight;
        }
      });
    }
    if (sun.light) {
      sun.light.getWorldPosition(sun.pos);
      sun.light.target.getWorldPosition(sun.target);
      s.uSunDir.value.subVectors(sun.pos, sun.target).normalize();
      s.uSunColor.value.copy(sun.light.color).multiplyScalar(sun.light.intensity);
    }

    const rad = grass.grWindDir * (Math.PI / 180);
    s.uWindDir.value.set(Math.cos(rad), Math.sin(rad));
    s.uWindStrength.value = grass.grWindStrength;
    s.uWindSpeed.value = grass.grWindSpeed;
    s.uWindFreq.value = grass.grWindFreq;
    s.uWindTurb.value = grass.grWindTurb;
    s.uWindLean.value = grass.grWindLean;

    s.uGrassBottom.value.set(grass.grColorBottom);
    s.uGrassTop.value.set(grass.grColorTop);
    s.uGradStart.value = grass.grGradStart;
    s.uGradEnd.value = grass.grGradEnd;
    s.uGradPower.value = grass.grGradPower;
    s.uBrightness.value = grass.grBrightness;

    if (grass.grPatchLinkColors) {
      s.uPatchLush.value.set(grass.grColorBottom);
      s.uPatchDry.value.set(grass.grColorTop);
    } else {
      s.uPatchLush.value.set(grass.grPatchLush);
      s.uPatchDry.value.set(grass.grPatchDry);
    }
    s.uPatchStrength.value = grass.grPatchStrength;
    s.uPatchScale.value = grass.grPatchScale;
    s.uPatchBias.value = grass.grPatchBias;

    s.uShadowStrength.value = grass.grShadowStrength;
    s.uShadowSamples.value = grass.grShadowSamples;
    s.uShadowSampleY.value = grass.grShadowSampleY;
    s.uShadowRadius.value = grass.grShadowRadius;

    s.uTransColor.value.set(grass.grTransColor);
    s.uTransStrength.value = grass.grTransStrength;
    s.uTransPower.value = grass.grTransPower;
    s.uTransTip.value = grass.grTransTip;
    s.uTransShadow.value = grass.grTransShadow;

    s.uDebugChannel.value = grass.grDebugChannel;
    s.uWindFixLocal.value = grass.grWindFixLocal ? 1 : 0;

    s.uTintFloor.value = grass.grTintFloor ? 1 : 0;
    s.uFlatFloorNormal.value = grass.grFlatFloorNormal;
    s.uDirtColor.value.set(grass.grDirtColor);
    s.uDirtCoverage.value = grass.grDirtCoverage;
    s.uDirtScale.value = grass.grDirtScale;
    s.uDirtSoftness.value = grass.grDirtSoftness;
    s.uDirtWarp.value = grass.grDirtWarp;
    s.uDirtCut.value = grass.grDirtCut;
    s.uDirtBlend.value = grass.grDirtBlend;
    s.uGndVarColor.value.set(grass.grGndVarColor);
    s.uGndVarScale.value = grass.grGndVarScale;
    s.uGndVarStrength.value = grass.grGndVarStrength;
    s.uGndGrainScale.value = grass.grGndGrainScale;
    s.uGndGrainStrength.value = grass.grGndGrainStrength;
    s.uGndReliefScale.value = grass.grGndReliefScale;
    s.uGndReliefStrength.value = grass.grGndReliefStrength;

    s.uRockFlatten.value = grass.grRockFlatten;
    s.uRockBend.value = grass.grRockBend;
    s.uRockRadiusMul.value = grass.grRockRadiusMul;
    s.uRockFalloff.value = grass.grRockFalloff;

    f.uTime.value = s.uTime.value;
    f.uWindDir.value.copy(s.uWindDir.value);
    f.uGrassColor.value.copy(s.uGrassBottom.value);
    f.uColorR.value.set(flowers.flColorR);
    f.uColorG.value.set(flowers.flColorG);
    f.uColorB.value.set(flowers.flColorB);
    f.uColorStem.value.set(flowers.flColorStem);
    f.uBrightness.value = flowers.flBrightness;
    f.uWindStrength.value = flowers.flWindStrength;
    f.uWindSpeed.value = flowers.flWindSpeed;
    f.uWindFreq.value = flowers.flWindFreq;
    f.uWindTurb.value = flowers.flWindTurb;
    f.uWindLean.value = flowers.flWindLean;
    f.uBendAmp.value = flowers.flBendAmp;
    f.uBendFreq.value = flowers.flBendFreq;
    f.uFlDirtMax.value = flowers.flDirtMax;
  });

  return (
    <>
      <primitive object={root} />
      <PropsLayer heightScale={t.tHeightScale} uniforms={u} />
    </>
  );
}
