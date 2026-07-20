"use client";

import { useEffect, useMemo, useState } from "react";
import { useGLTF, useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import { createGrassFieldUniforms } from "./uniforms";
import { GRASS_PRESETS } from "./presets";
import { makeGroundMaterial } from "./materials/groundMaterial";
import { makePineLeafMaterial, makePineLeafDepthMaterial } from "./materials/pineLeafMaterial";
import { makeBarkMaterial } from "./materials/barkMaterial";
import { MAX_ROCKS } from "./shaders/grassBlade";
import { scatterBlades, scatterFlowers } from "./utils/scatter";
import {
  useGrassControls,
  useFlowerControls,
  useGrassSceneControls,
} from "./utils/controls";

function fract(n: number) { return n - Math.floor(n); }
function hash(x: number, y: number) {
  return fract(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453);
}
function noise2D(x: number, y: number) {
  const ix = Math.floor(x); const iy = Math.floor(y);
  const fx = fract(x); const fy = fract(y);
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + ux * (b - a) + uy * (c - a) + ux * uy * (a - b - c + d);
}
function fbm(x: number, y: number) {
  let v = 0.0; let a = 0.5; let sx = x; let sy = y;
  for (let i = 0; i < 4; i++) {
    v += a * noise2D(sx, sy);
    sx *= 2.0; sy *= 2.0; a *= 0.5;
  }
  return v;
}

export interface ProceduralGrassFieldProps {
  preset?: string;
  wireframe?: boolean;
  onLoaded?: () => void;
}

const DEFAULTS = {
  flowerTexturesA: [
    "/assets/textures/flower/flowers.png",
    "/assets/textures/flower/flowersRGB.png",
    "/assets/textures/flower/flowersGradient.png",
  ] as [string, string, string],
  flowerTexturesB: [
    "/assets/textures/flower3/flowers.png",
    "/assets/textures/flower3/flowersRGB.png",
    "/assets/textures/flower3/flowersGradient.png",
  ] as [string, string, string],
  barkTextures: [
    "/assets/textures/bark/bark_color.png",
    "/assets/textures/bark/bark_AO.png",
    "/assets/textures/bark/bark_height.png",
  ] as [string, string, string],
  url: "/assets/grass-scene.glb",
  rockMaterial: "RocksStylized_M",
  trunkMaterial: "Material.011",
  leafMaterial: "2237f4d60830642a24d65276e7abe1e6",
};

export default function ProceduralGrassField({
  preset = "default",
  wireframe = false,
  onLoaded,
}: ProceduralGrassFieldProps) {
  const { scene: glbScene } = useGLTF(DEFAULTS.url);

  const [maskA, rgbA, gradA] = useTexture(DEFAULTS.flowerTexturesA);
  const [maskB, rgbB, gradB] = useTexture(DEFAULTS.flowerTexturesB);
  const [barkColor, barkAO, barkHeight] = useTexture(DEFAULTS.barkTextures);

  const [grass, setGrass] = useGrassControls();
  const flowers = useFlowerControls();
  const sceneCtl = useGrassSceneControls();

  useEffect(() => {
    const p = GRASS_PRESETS[preset];
    if (!p) {
      console.warn(`[ProceduralGrassField] unknown preset "${preset}".`);
      return;
    }
    setGrass({ ...GRASS_PRESETS.default.values, ...p.values });
  }, [preset, setGrass]);

  const u = useMemo(() => createGrassFieldUniforms(), []);

  const sun = useMemo(
    () => ({
      light: null as THREE.DirectionalLight | null,
      pos: new THREE.Vector3(),
      target: new THREE.Vector3(),
    }),
    [],
  );

  useEffect(() => {
    for (const t of [barkColor, barkAO, barkHeight]) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.needsUpdate = true;
    }
    barkColor.colorSpace = THREE.SRGBColorSpace;
    barkAO.colorSpace = THREE.NoColorSpace;
    barkHeight.colorSpace = THREE.NoColorSpace;
  }, [barkColor, barkAO, barkHeight]);

  useEffect(() => {
    u.bark.uBarkColorMap.value = barkColor;
    u.bark.uBarkAOMap.value = barkAO;
    u.bark.uBarkHeightMap.value = barkHeight;
    u.flowerTexA.uFlowerMask.value = maskA;
    u.flowerTexA.uFlowerRGB.value = rgbA;
    u.flowerTexA.uFlowerGradient.value = gradA;
    u.flowerTexB.uFlowerMask.value = maskB;
    u.flowerTexB.uFlowerRGB.value = rgbB;
    u.flowerTexB.uFlowerGradient.value = gradB;
  }, [u, maskA, rgbA, gradA, maskB, rgbB, gradB, barkColor, barkAO, barkHeight]);

  const { root, groundMeshRef, pbrMaterials } = useMemo(() => {
    const pbrMaterials: THREE.MeshStandardMaterial[] = [];
    const geometry = new THREE.PlaneGeometry(150, 150, 150, 150);
    geometry.rotateX(-Math.PI / 2);
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const n = fbm(x * 0.03, z * 0.03);
      // Islands shaping
      let y = (n - 0.5) * 15;
      y -= (Math.abs(x) + Math.abs(z)) * 0.04; 
      pos.setY(i, y);
    }
    geometry.computeVertexNormals();

    const groundMesh = new THREE.Mesh(geometry);
    groundMesh.receiveShadow = true;
    groundMesh.castShadow = true;

    groundMesh.material = makeGroundMaterial(u.surface, new THREE.Color("#444444"));

    const clone = new THREE.Group();
    clone.add(groundMesh);

    // Integrate trees, rocks, and assets from the original GLTF
    const sceneAssets = glbScene.clone(true);
    sceneAssets.updateMatrixWorld(true);
    const rocks: THREE.Vector4[] = [];

    sceneAssets.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      
      if (mesh.name === "grass-floor") {
        mesh.visible = false;
        return;
      }
      
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      // Snap to procedural height based on center X/Z
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const bbox = mesh.geometry.boundingBox!;
      const cx = (bbox.min.x + bbox.max.x) / 2;
      const cz = (bbox.min.z + bbox.max.z) / 2;
      const n2 = fbm(cx * 0.03, cz * 0.03);
      let newBaseY = (n2 - 0.5) * 15;
      newBaseY -= (Math.abs(cx) + Math.abs(cz)) * 0.04;
      
      const originalBaseY = bbox.min.y;
      mesh.position.y += (newBaseY - originalBaseY) - 0.5; // push down slightly into terrain

      const src = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

      if (src.some((m) => m.name === DEFAULTS.rockMaterial)) {
        if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
        const bs = mesh.geometry.boundingSphere!;
        const center = bs.center.clone().applyMatrix4(mesh.matrixWorld);
        const sVec = new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld);
        const radius = bs.radius * Math.max(Math.abs(sVec.x), Math.abs(sVec.y), Math.abs(sVec.z));
        rocks.push(new THREE.Vector4(center.x, center.y, center.z, radius));
      }

      const swapped = src.map((m) => {
        if (m.name === DEFAULTS.leafMaterial) {
          const std = m as THREE.MeshStandardMaterial;
          mesh.customDepthMaterial = makePineLeafDepthMaterial(std);
          return makePineLeafMaterial(std, mesh, u.surface);
        }
        if (m.name === DEFAULTS.trunkMaterial) {
          return makeBarkMaterial(u.bark);
        }
        const c = (m as THREE.MeshStandardMaterial).clone();
        pbrMaterials.push(c);
        return c;
      });
      mesh.material = Array.isArray(mesh.material) ? swapped : swapped[0];
    });

    const slots = u.surface.uRocks.value;
    const numRocks = Math.min(rocks.length, MAX_ROCKS);
    for (let i = 0; i < numRocks; i++) slots[i].copy(rocks[i]);
    u.surface.uRockCount.value = numRocks;

    clone.add(sceneAssets);

    // Scatter Grass
    const grassMesh = scatterBlades(groundMesh, {
      uniforms: u.surface,
      density: grass.grDensity,
      maxCount: grass.grMaxCount,
      minWidth: grass.grMinWidth,
      maxWidth: grass.grMaxWidth,
      minLength: grass.grMinLength,
      maxLength: grass.grMaxLength,
      tiltMax: grass.grTiltMax,
      segments: grass.grSegments,
    });

    // Remove underwater grass
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const q = new THREE.Quaternion();
    for (let i = 0; i < grassMesh.count; i++) {
      grassMesh.getMatrixAt(i, m);
      m.decompose(p, q, s);
      if (p.y < 0.2) { // Just above water
        s.set(0, 0, 0);
        m.compose(p, q, s);
        grassMesh.setMatrixAt(i, m);
      }
    }
    grassMesh.instanceMatrix.needsUpdate = true;
    clone.add(grassMesh);

    // Scatter Flowers
    if (flowers.flEnabled) {
      const flowerMeshes = scatterFlowers(groundMesh, {
        uniforms: u.flower,
        texA: u.flowerTexA,
        texB: u.flowerTexB,
        dirt: u.surface,
        density: flowers.flDensity,
        maxCount: flowers.flMaxCount,
        size: flowers.flSize,
        mixA: flowers.flMixA,
      });

      for (const f of flowerMeshes) {
        for (let i = 0; i < f.count; i++) {
          f.getMatrixAt(i, m);
          m.decompose(p, q, s);
          if (p.y < 0.2) {
            s.set(0, 0, 0);
            m.compose(p, q, s);
            f.setMatrixAt(i, m);
          }
        }
        f.instanceMatrix.needsUpdate = true;
        clone.add(f);
      }
    }

    return { root: clone, groundMeshRef: groundMesh, pbrMaterials };
  }, [
    glbScene,
    u,
    grass.grDensity,
    grass.grMaxCount,
    grass.grMinWidth,
    grass.grMaxWidth,
    grass.grMinLength,
    grass.grMaxLength,
    grass.grTiltMax,
    grass.grSegments,
    flowers.flEnabled,
    flowers.flDensity,
    flowers.flMaxCount,
    flowers.flSize,
    flowers.flMixA,
  ]);

  useEffect(() => {
    onLoaded?.();
  }, [root, onLoaded]);

  useEffect(() => {
    if (groundMeshRef) {
      (groundMeshRef.material as THREE.Material).wireframe = wireframe;
    }
  }, [groundMeshRef, wireframe]);

  useEffect(() => {
    for (const m of pbrMaterials) {
      if (sceneCtl.matOverride) {
        m.roughness = sceneCtl.roughness;
        m.metalness = sceneCtl.metalness;
        m.envMapIntensity = sceneCtl.envIntensity;
      }
      m.flatShading = sceneCtl.matOverride && sceneCtl.flatShading;
      m.needsUpdate = true;
    }
  }, [
    pbrMaterials,
    sceneCtl.matOverride,
    sceneCtl.roughness,
    sceneCtl.metalness,
    sceneCtl.envIntensity,
    sceneCtl.flatShading,
  ]);

  useFrame((state, delta) => {
    const s = u.surface;
    const f = u.flower;
    const b = u.bark;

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

    s.uLeafBottom.value.set(grass.grLeafBottom);
    s.uLeafTop.value.set(grass.grLeafTop);
    s.uLeafGradPower.value = grass.grLeafGradPower;
    s.uLeafBrightness.value = grass.grLeafBrightness;
    s.uLeafVarColor.value.set(grass.grLeafVarColor);
    s.uLeafVarStrength.value = grass.grLeafVarStrength;
    s.uLeafVarScale.value = grass.grLeafVarScale;
    s.uLeafWindStrength.value = grass.grLeafWindStrength;
    s.uLeafFlutterAmp.value = grass.grLeafFlutterAmp;
    s.uLeafFlutterSpeed.value = grass.grLeafFlutterSpeed;
    s.uLeafDip.value = grass.grLeafDip;

    b.uBarkScale.value = grass.grBarkScale;
    b.uBarkTint.value.set(grass.grBarkTint);
    b.uBarkTintStrength.value = grass.grBarkTintStrength;
    b.uBarkSaturation.value = grass.grBarkSaturation;
    b.uBarkBrightness.value = grass.grBarkBrightness;
    b.uBarkAOStrength.value = grass.grBarkAOStrength;
    b.uBarkRelief.value = grass.grBarkRelief;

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
    <group
      position={[sceneCtl.posX, sceneCtl.posY, sceneCtl.posZ]}
      rotation={[
        THREE.MathUtils.degToRad(sceneCtl.rotX),
        THREE.MathUtils.degToRad(sceneCtl.rotY),
        THREE.MathUtils.degToRad(sceneCtl.rotZ),
      ]}
    >
      <primitive object={root} scale={sceneCtl.scale} />
    </group>
  );
}

useGLTF.preload(DEFAULTS.url);
