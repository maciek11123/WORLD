"use client";

import { useEffect, useMemo, useRef } from "react";
import { useGLTF, useTexture } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useControls, folder } from "leva";
import * as THREE from "three";
import { makePineLeafMaterial, makePineLeafDepthMaterial } from "../grassField/materials/pineLeafMaterial";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

import { seededLcg } from "../grassField/utils/scatter";
import {
  terrainHeight,
  terrainNormal,
  forestNoise,
} from "./heightfield";

// ─────────────────────────────────────────────────────────────────────────────
// PropsLayer — instanced trees & rocks scattered over the infinite terrain.
//
// The GLB (IL3DN pack) carries three birches, three pines and three boulders,
// all vertex-colored with no materials — so everything renders through one
// vertex-color Lambert material and stays consistent with the scene's light.
//
// Placement is deterministic: each PROP-grid cell (its own grid, independent of
// the terrain chunks) seeds an RNG from its coordinates and rolls a fixed
// number of candidates. A candidate becomes a tree only where the forest-noise
// channel is high (clumps → woods with clearings), the ground is above the
// shore band and not too steep. Rocks are sparser and also allowed on beaches.
//
// Rendering is a fixed set of InstancedMeshes (two parts per tree type, one per
// boulder), refilled only when the set of in-range cells — or a tuning param —
// changes. ~15 draw calls total, no per-frame allocation.
// ─────────────────────────────────────────────────────────────────────────────

const PROPS_URL = "/assets/trees-rocks.glb";
const PROP_CELL = 48; // world units per placement cell
const TREE_CAP = 320; // per tree type (each type = branch + leaves mesh)
const ROCK_CAP = 220; // per boulder type

interface TreeTemplate {
  species: string;
  branch: THREE.BufferGeometry;
  leaves: THREE.BufferGeometry;
  height: number;
}
interface RockTemplate {
  geometry: THREE.BufferGeometry;
  baseScale: number;
}

interface Placement {
  type: number;
  matrix: THREE.Matrix4;
}
interface CellProps {
  trees: Placement[];
  rocks: Placement[];
}

/** Group the GLB's flat node list into usable templates. Trees keep their
 *  highest-detail LOD (LOD0 where present, else LOD1); flowers are skipped —
 *  the field already grows its own shader flowers. */
function parseTemplates(scene: THREE.Group) {
  const branches = new Map<string, Map<number, THREE.BufferGeometry>>();
  const leaves = new Map<string, Map<number, THREE.BufferGeometry>>();
  const speciesMap = new Map<string, string>();
  const rocks: RockTemplate[] = [];

  scene.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;

    const tree = mesh.name.match(
      /Tree_(Birch|Pine)_(\d+)_(Branch|Leaves)(?:_LOD(\d+))?/,
    );
    if (tree) {
      const species = tree[1];
      const num = tree[2];
      const part = tree[3];
      const lod = tree[4] === undefined ? 0 : parseInt(tree[4], 10);
      const key = `Tree_${species}_${num}`;
      speciesMap.set(key, species);

      const store = part === "Branch" ? branches : leaves;
      if (!store.has(key)) store.set(key, new Map());
      store.get(key)!.set(lod, mesh.geometry);
      return;
    }
    if (/Rock_Boulder_\d+/.test(mesh.name)) {
      rocks.push({ geometry: mesh.geometry, baseScale: mesh.scale.x || 1 });
    }
  });

  const trees: TreeTemplate[] = [];
  for (const [key, lods] of branches) {
    const leafLods = leaves.get(key);
    if (!leafLods) continue;
    const branch = lods.get(0) ?? lods.get(1) ?? [...lods.values()][0];
    const leaf = leafLods.get(0) ?? leafLods.get(1) ?? [...leafLods.values()][0];
    if (!branch || !leaf) continue;
    if (!branch.boundingBox) branch.computeBoundingBox();
    trees.push({ species: speciesMap.get(key)!, branch, leaves: leaf, height: branch.boundingBox!.max.y });
  }
  return { trees, rocks };
}

export interface PropsLayerProps {
  heightScale: number;
  uniforms?: any;
}

export default function PropsLayer({ heightScale, uniforms }: PropsLayerProps) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const { scene: propScene } = useGLTF(PROPS_URL);

  const p = useControls("Infinite Terrain", {
    "Trees & Rocks": folder(
      {
        tpRadius: { value: 170, min: 40, max: 400, step: 10, label: "Prop Radius" },
        tpTreeTries: { value: 12, min: 0, max: 40, step: 1, label: "Tree Tries / Cell" },
        tpForestCut: { value: 0.52, min: 0.3, max: 0.75, step: 0.01, label: "Forest Cut (higher = fewer)" },
        tpRockTries: { value: 3, min: 0, max: 12, step: 1, label: "Rock Tries / Cell" },
      },
      { collapsed: true },
    ),
  });

  const templates = useMemo(() => parseTemplates(propScene), [propScene]);

  const [
    pineTrunkTex,
    pineLeavesTex,
    birchTrunkTex,
    birchLeavesTex,
    rockDetailTex
  ] = useTexture([
    "/assets/tree_textures/pine_trunk.webp",
    "/assets/tree_textures/pine_leaves_alpha.webp",
    "/assets/tree_textures/birch_trunk.webp",
    "/assets/tree_textures/birch_leaves_alpha.webp",
    "/assets/tree_textures/rock_detail.webp"
  ]);

  useEffect(() => {
    const texs = [pineTrunkTex, pineLeavesTex, birchTrunkTex, birchLeavesTex, rockDetailTex];
    for (const t of texs) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.SRGBColorSpace;
    }
    birchTrunkTex.repeat.set(2, 5);
    pineTrunkTex.repeat.set(2, 5);
  }, [pineTrunkTex, pineLeavesTex, birchTrunkTex, birchLeavesTex, rockDetailTex]);

  const materials = useMemo(() => {
    return {
      birchTrunk: new THREE.MeshStandardMaterial({
        map: birchTrunkTex,
        color: 0xfffbf7,
        roughness: 0.9
      }),
      birchLeaves: new THREE.MeshStandardMaterial({
        color: 0x386641,
        alphaMap: birchLeavesTex,
        transparent: true,
        alphaTest: 0.5,
        side: THREE.DoubleSide
      }),
      pineTrunk: new THREE.MeshStandardMaterial({
        map: pineTrunkTex,
        color: 0x7a5c43,
        roughness: 0.9
      }),
      pineLeaves: new THREE.MeshStandardMaterial({
        color: 0x1b4332,
        alphaMap: pineLeavesTex,
        transparent: true,
        alphaTest: 0.5,
        side: THREE.DoubleSide
      }),
      rocks: new THREE.MeshStandardMaterial({
        map: rockDetailTex,
        color: 0x8c8f86,
        roughness: 0.85
      })
    };
  }, [pineTrunkTex, pineLeavesTex, birchTrunkTex, birchLeavesTex, rockDetailTex]);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach(m => m.dispose());
    };
  }, [materials]);

  // Fixed pool of instanced meshes — refilled in place, never reallocated.
  const { group, treeMeshes, rockMeshes } = useMemo(() => {
    const group = new THREE.Group();
    const treeMeshes = templates.trees.map((tpl) => {
      const isPine = tpl.species === "Pine";
      const branchMat = isPine ? materials.pineTrunk : materials.birchTrunk;
      const leafMat = isPine ? materials.pineLeaves : materials.birchLeaves;

      const branch = new THREE.InstancedMesh(tpl.branch, branchMat, TREE_CAP);
      
      let finalLeafMat: THREE.Material = leafMat;
      let finalDepthMat: THREE.Material | undefined;
      if (uniforms) {
        const dummyMesh = new THREE.Mesh(tpl.leaves);
        finalLeafMat = makePineLeafMaterial(leafMat as THREE.MeshStandardMaterial, dummyMesh, uniforms.surface);
        finalDepthMat = makePineLeafDepthMaterial(leafMat as THREE.MeshStandardMaterial);
      }

      const leaves = new THREE.InstancedMesh(tpl.leaves, finalLeafMat, TREE_CAP);
      if (finalDepthMat) leaves.customDepthMaterial = finalDepthMat;

      for (const m of [branch, leaves]) {
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;
        m.count = 0;
        group.add(m);
      }
      return { branch, leaves };
    });
    const rockMeshes = templates.rocks.map((tpl) => {
      const mesh = new THREE.InstancedMesh(tpl.geometry, materials.rocks, ROCK_CAP);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      group.add(mesh);
      return mesh;
    });
    return { group, treeMeshes, rockMeshes };
  }, [templates, materials]);

  const cache = useRef(new Map<string, CellProps>());
  const lastSig = useRef("");

  const paramSig = JSON.stringify([
    heightScale,
    p.tpTreeTries,
    p.tpForestCut,
    p.tpRockTries,
    templates.trees.length,
    templates.rocks.length,
  ]);

  function generateCell(kx: number, kz: number): CellProps {
    const rng = seededLcg((((kx * 73856093) ^ (kz * 19349663)) >>> 0) || 1);
    const trees: Placement[] = [];
    const rocks: Placement[] = [];
    const n = { x: 0, y: 1, z: 0 };
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    const euler = new THREE.Euler();

    for (let i = 0; i < p.tpTreeTries; i++) {
      const x = (kx + rng()) * PROP_CELL;
      const z = (kz + rng()) * PROP_CELL;
      const typeRoll = rng();
      const hRoll = rng();
      const rotRoll = rng();
      if (templates.trees.length === 0) continue;
      if (forestNoise(x, z) < p.tpForestCut) continue;
      const h = terrainHeight(x, z) * heightScale;
      if (h < 0.7) continue;
      terrainNormal(x, z, n, heightScale);
      if (n.y < 0.72) continue;

      const type = Math.floor(typeRoll * templates.trees.length);
      const tpl = templates.trees[type];
      const targetH = 5 + hRoll * 7;
      const scale = THREE.MathUtils.clamp(targetH / tpl.height, 0.35, 2.2);

      pos.set(x, h - 0.15 * scale, z);
      euler.set(0, rotRoll * Math.PI * 2, 0);
      quat.setFromEuler(euler);
      scl.setScalar(scale);
      trees.push({ type, matrix: new THREE.Matrix4().compose(pos, quat, scl) });
    }

    for (let i = 0; i < p.tpRockTries; i++) {
      const x = (kx + rng()) * PROP_CELL;
      const z = (kz + rng()) * PROP_CELL;
      const typeRoll = rng();
      const sRoll = rng();
      const rotRoll = rng();
      const tiltRoll = rng();
      if (templates.rocks.length === 0) continue;
      // Rocks are rarer than the tries suggest — most rolls miss on purpose.
      if (rng() > 0.4) continue;
      const h = terrainHeight(x, z) * heightScale;
      if (h < -1.0) continue;
      terrainNormal(x, z, n, heightScale);
      if (n.y < 0.6) continue;

      const type = Math.floor(typeRoll * templates.rocks.length);
      const tpl = templates.rocks[type];
      const scale = (0.35 + sRoll * 1.1) * tpl.baseScale;

      pos.set(x, h - 0.15 * scale, z);
      euler.set((tiltRoll - 0.5) * 0.3, rotRoll * Math.PI * 2, (rng() - 0.5) * 0.3);
      quat.setFromEuler(euler);
      scl.setScalar(scale);
      rocks.push({ type, matrix: new THREE.Matrix4().compose(pos, quat, scl) });
    }

    return { trees, rocks };
  }

  useFrame(() => {
    const anchor = controls?.target ?? camera.position;
    const R = Math.ceil(p.tpRadius / PROP_CELL);
    const cix = Math.floor(anchor.x / PROP_CELL);
    const ciz = Math.floor(anchor.z / PROP_CELL);

    const sig = `${cix},${ciz},${R},${paramSig}`;
    if (sig === lastSig.current) return;
    lastSig.current = sig;

    if (!sig.endsWith(paramSig) || cache.current.size > 600) cache.current.clear();

    const treeCounts = treeMeshes.map(() => 0);
    const rockCounts = rockMeshes.map(() => 0);

    for (let dx = -R; dx <= R; dx++) {
      for (let dz = -R; dz <= R; dz++) {
        if (dx * dx + dz * dz > R * R + 0.5) continue;
        const kx = cix + dx;
        const kz = ciz + dz;
        const key = `${kx},${kz}`;
        let cell = cache.current.get(key);
        if (!cell) {
          cell = generateCell(kx, kz);
          cache.current.set(key, cell);
        }
        for (const t of cell.trees) {
          const i = treeCounts[t.type];
          if (i >= TREE_CAP) continue;
          treeMeshes[t.type].branch.setMatrixAt(i, t.matrix);
          treeMeshes[t.type].leaves.setMatrixAt(i, t.matrix);
          treeCounts[t.type] = i + 1;
        }
        for (const r of cell.rocks) {
          const i = rockCounts[r.type];
          if (i >= ROCK_CAP) continue;
          rockMeshes[r.type].setMatrixAt(i, r.matrix);
          rockCounts[r.type] = i + 1;
        }
      }
    }

    treeMeshes.forEach((tm, i) => {
      tm.branch.count = treeCounts[i];
      tm.leaves.count = treeCounts[i];
      tm.branch.instanceMatrix.needsUpdate = true;
      tm.leaves.instanceMatrix.needsUpdate = true;
    });
    rockMeshes.forEach((rm, i) => {
      rm.count = rockCounts[i];
      rm.instanceMatrix.needsUpdate = true;
    });
  });

  return <primitive object={group} />;
}

useGLTF.preload(PROPS_URL);
