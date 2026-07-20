import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TreeParams } from './types';

export function createPRNG(seed: number) {
  let h = 1540483477 ^ seed;
  return function() {
    h = Math.imul(h ^ (h >>> 15), h | 1);
    h ^= h + Math.imul(h ^ (h >>> 7), h | 61);
    return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
  };
}

// Geometric helpers inside procedural-assets.ts
const tagFoliageLocal = (geometry: THREE.BufferGeometry, isFoliage: number) => {
  const count = geometry.attributes.position.count;
  const arr = new Float32Array(count);
  arr.fill(isFoliage);
  geometry.setAttribute('isFoliage', new THREE.BufferAttribute(arr, 1));
};

const averageNormalsLocal = (geometry: THREE.BufferGeometry, center: THREE.Vector3) => {
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  if (!pos || !norm) return;
  for (let i = 0; i < pos.count; i++) {
    const dx = pos.getX(i) - center.x;
    const dy = pos.getY(i) - center.y;
    const dz = pos.getZ(i) - center.z;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len > 0) {
      norm.setXYZ(i, dx / len, dy / len, dz / len);
    }
  }
  norm.needsUpdate = true;
};

const applyLeafJitter = (geometry: THREE.BufferGeometry, jitterAmount: number, rand: () => number) => {
  if (jitterAmount <= 0) return;
  const pos = geometry.attributes.position;
  if (!pos) return;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    
    // Low-frequency Simplex-like noise displacement
    const noiseX = (Math.sin(x*4.0 + y*2.0) + Math.cos(z*4.0)) * 0.5;
    const noiseY = (Math.sin(y*4.0 + z*2.0) + Math.cos(x*4.0)) * 0.5;
    const noiseZ = (Math.sin(z*4.0 + x*2.0) + Math.cos(y*4.0)) * 0.5;
    
    pos.setXYZ(i, x + noiseX * jitterAmount, y + noiseY * jitterAmount, z + noiseZ * jitterAmount);
  }
  pos.needsUpdate = true;
};

const createContinuousBranch = (
  points: { pos: THREE.Vector3, radius: number, twistIntensity: number, baseTwist: number, gnarliness: number, flareIntensity: number }[],
  radialSegments: number,
  treeHeight: number
) => {
  const geom = new THREE.BufferGeometry();
  const vertices: number[] = [];
  const indices: number[] = [];
  const segments = points.length - 1;
  if (segments < 1) return geom;
  
  const frames: { normal: THREE.Vector3, binormal: THREE.Vector3, tangent: THREE.Vector3 }[] = [];
  
  for (let i = 0; i <= segments; i++) {
    const tangent = new THREE.Vector3();
    if (i === 0) {
      tangent.subVectors(points[1].pos, points[0].pos).normalize();
      if (points[0].pos.y < 0.01) {
        tangent.set(0, 1, 0); // Keep root explicitly vertical to avoid leaning bottom edge
      }
    } else if (i === segments) {
      tangent.subVectors(points[i].pos, points[i-1].pos).normalize();
    } else {
      tangent.subVectors(points[i+1].pos, points[i-1].pos).normalize();
    }
    
    let normal = new THREE.Vector3();
    let binormal = new THREE.Vector3();
    
    if (i === 0) {
      let up = new THREE.Vector3(0, 1, 0);
      if (Math.abs(tangent.y) > 0.99) up.set(1, 0, 0);
      binormal.crossVectors(tangent, up).normalize();
      normal.crossVectors(binormal, tangent).normalize();
    } else {
      const prevNormal = frames[i-1].normal;
      const prevTangent = frames[i-1].tangent;
      const axis = new THREE.Vector3().crossVectors(prevTangent, tangent);
      const angle = prevTangent.angleTo(tangent);
      
      if (axis.lengthSq() > 1e-6) {
        axis.normalize();
        normal.copy(prevNormal).applyAxisAngle(axis, angle);
      } else {
        normal.copy(prevNormal);
      }
      binormal.crossVectors(tangent, normal).normalize();
    }
    frames.push({ tangent, normal, binormal });
  }
  
  for (let i = 0; i <= segments; i++) {
    const pt = points[i];
    const frame = frames[i];
    const normalizedHeight = Math.max(0, pt.pos.y) / 10.0; // approximate overall tree height reference
    
    // Joint Flaring as a continuous cosine wave mapped globally
    const waveFreq = 8.0;
    const wave = Math.cos(normalizedHeight * Math.PI * waveFreq);
    // Base radius + continuous flaring wave
    const finalRadius = pt.radius * (1.0 + wave * 0.15 * pt.flareIntensity);

    for (let j = 0; j <= radialSegments; j++) {
      // Twist intensity scaled by absolute height
      const twistModifier = pt.twistIntensity * normalizedHeight * Math.PI * 2.0;
      const angle = (j / radialSegments) * Math.PI * 2 + pt.baseTwist + twistModifier;
      
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      const v = new THREE.Vector3();
      v.copy(pt.pos);
      v.addScaledVector(frame.normal, finalRadius * cos);
      v.addScaledVector(frame.binormal, finalRadius * sin);
      
      // Gnarliness noise based on absolute height
      const gnarlX = (Math.sin(normalizedHeight * 12.0) + Math.cos(normalizedHeight * 18.0)) * 0.5;
      const gnarlZ = (Math.cos(normalizedHeight * 14.0) + Math.sin(normalizedHeight * 20.0)) * 0.5;
      
      // 3. Gnarliness & Bending Dampening
      // Dampen gnarliness at the top of the tree (normalizedHeight near 1) and branch tips (i / segments near 1)
      const heightDampen = Math.max(0.0, 1.0 - Math.pow(normalizedHeight, 2.0));
      const tipDampen = 1.0 - Math.pow(i / segments, 2.0);
      const totalDampen = heightDampen * tipDampen;
      
      v.x += gnarlX * pt.gnarliness * 0.4 * totalDampen;
      v.z += gnarlZ * pt.gnarliness * 0.4 * totalDampen;
      
      // 1. Strict Spatial Bounding Box (XYZ Cut-offs)
      // Clamp absolute horizontal sprawl to max radius 60% of tree height
      const maxSprawl = treeHeight * 0.6;
      const horizontalDist = Math.sqrt(v.x * v.x + v.z * v.z);
      if (horizontalDist > maxSprawl && maxSprawl > 0) {
        const scale = maxSprawl / horizontalDist;
        v.x *= scale;
        v.z *= scale;
      }
      
      // Soft bottom clip to prevent clipping through the floor and create a natural ground anchor
      if (v.y < 0) {
        // Ground anchor effect: convert underground depth into outward root spread
        const depth = -v.y;
        v.y = 0; // Lock perfectly to the ground plane
        
        // Push outward based on how deep it was trying to go
        const hDir = new THREE.Vector3(v.x, 0, v.z).normalize();
        v.addScaledVector(hDir, depth * 0.8);
      }
      
      vertices.push(v.x, v.y, v.z);
    }
  }
  
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const v0 = i * (radialSegments + 1) + j;
      const v1 = i * (radialSegments + 1) + j + 1;
      const v2 = (i + 1) * (radialSegments + 1) + j;
      const v3 = (i + 1) * (radialSegments + 1) + j + 1;
      
      // Standard CCW winding for exterior normals
      indices.push(v0, v1, v3);
      indices.push(v0, v3, v2);
    }
  }
  
  geom.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  tagFoliageLocal(geom, 0.0);
  return geom;
};

const getCustomGradientColor = (y: number, minY: number, maxY: number, highlightSat: number, shadowDepth: number, species: string) => {
  const t = Math.max(0, Math.min(1, (y - minY) / (maxY - minY)));
  
  let shadowHSL = { h: 0.55, s: 0.4, l: Math.max(0.05, 0.2 - shadowDepth * 0.15) };
  let midHSL = { h: 0.33, s: 0.65, l: 0.45 };
  let highHSL = { h: 0.22, s: Math.min(1.0, 0.4 * highlightSat), l: 0.75 };
  
  if (species === 'birch') {
    // Birch: Bright, airy spring-green with a slight yellow gradient toward the top
    shadowHSL = { h: 0.35, s: 0.7, l: 0.25 }; 
    midHSL = { h: 0.28, s: 0.8, l: 0.55 }; 
    highHSL = { h: 0.18, s: 0.9, l: 0.75 }; 
  } else if (species === 'pine' || species === 'windswept_pine') {
    // Pine: Deep forest-green
    shadowHSL = { h: 0.40, s: 0.6, l: 0.10 };
    midHSL = { h: 0.38, s: 0.5, l: 0.25 };
    highHSL = { h: 0.35, s: 0.4, l: 0.40 };
  } else {
    // Default (Oak/Bush): Rich layered green and deep green
    shadowHSL = { h: 0.45, s: 0.5, l: 0.12 };
    midHSL = { h: 0.33, s: 0.6, l: 0.35 };
    highHSL = { h: 0.25, s: 0.6, l: 0.60 };
  }
  
  const c1 = new THREE.Color().setHSL(shadowHSL.h, shadowHSL.s, shadowHSL.l);
  const c2 = new THREE.Color().setHSL(midHSL.h, midHSL.s, midHSL.l);
  const c3 = new THREE.Color().setHSL(highHSL.h, highHSL.s, highHSL.l);
  
  // Procedural AO baked into vertex colors: darken bottom slightly more
  const finalColor = new THREE.Color();
  const smoothT = t * t * (3 - 2 * t);
  if (smoothT < 0.4) {
    const factor = smoothT / 0.4;
    finalColor.lerpColors(c1, c2, factor);
  } else {
    const factor = (smoothT - 0.4) / 0.6;
    finalColor.lerpColors(c2, c3, factor);
  }
  return finalColor;
};

const applyFoliageColorsLocal = (geometry: THREE.BufferGeometry, minY: number, maxY: number, highlightSat: number, shadowDepth: number, species: string) => {
  const pos = geometry.attributes.position;
  if (!pos) return;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  
  for (let i = 0; i < count; i++) {
    const y = pos.getY(i);
    // Bake AO: lower y values get darker
    const aoFactor = Math.min(1.0, Math.max(0.0, (y - minY) / ((maxY - minY) || 1)));
    const baseColor = getCustomGradientColor(y, minY, maxY, highlightSat, shadowDepth, species);
    
    // Apply slight AO darkening based on vertical position within the whole canopy
    baseColor.multiplyScalar(0.7 + 0.3 * aoFactor);

    colors[i * 3] = baseColor.r;
    colors[i * 3 + 1] = baseColor.g;
    colors[i * 3 + 2] = baseColor.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
};

const getPineLean = (t: number, height: number) => {
  const leanX = Math.pow(t, 1.2) * height * 0.45;
  const leanZ = Math.pow(t, 1.2) * height * 0.15;
  return new THREE.Vector3(leanX, 0, leanZ);
};

function createTreeTier(
  rawParams: TreeParams,
  createMaterial: (colorHex: number, isFoliage: boolean, useVertexColors?: boolean) => THREE.Material,
  lodLevel: number
): THREE.Group {
  const species = rawParams.species || 'default';

  const treeHeight = rawParams.treeHeight ?? (rawParams.height * 0.8);
  const tipHeight = rawParams.tipHeight ?? (rawParams.height * 0.2);
  const totalHeight = rawParams.totalHeight ?? (treeHeight + tipHeight);

  // Proportional Radius-to-Height Caps
  const maxRadius = totalHeight * 0.12;
  const safeRadius = Math.min(rawParams.radius, maxRadius);
  
  // Ensure the flared base at Y = 0 never exceeds a maximum radius of 3.0 units.
  const maxBaseRadius = 3.0;
  let safeRootFlare = rawParams.rootFlare;
  if (safeRadius * safeRootFlare > maxBaseRadius) {
    safeRootFlare = maxBaseRadius / safeRadius;
  }

  const params: TreeParams = {
    ...rawParams,
    height: totalHeight,
    radius: safeRadius,
    rootFlare: safeRootFlare
  };

  if (species === 'pine') {
    params.gnarliness = 0.0; // Perfectly straight
    params.twistIntensity = 0.0;
    params.jointFlaring = 0.0;
  } else if (species === 'windswept_pine') {
    params.twistIntensity *= 0.5; // Gnarly but balanced
  } else if (species === 'birch') {
    params.radius *= 0.4;
    params.gnarliness *= 0.3;
    params.branchLength *= 0.5;
  } else if (species === 'bush') {
    params.height = Math.min(totalHeight, 4.0);
  }

  const group = new THREE.Group();
  
  const rand = createPRNG(params.seed);
  
  // Trunk and Branch materials
  const trunkMat = species === 'birch' ? createMaterial(0xffffff, false, true) : createMaterial(0x5c4033, false);
  const leafMat = createMaterial(0x2e8b57, true, true); // foliage uses vertex colors!
  
  // 1. Primary Trunk (The Wood Structure)
  let trunkSegments = Math.max(12, Math.floor(12 + params.polygonWeight * 16));
  if (lodLevel === 1) trunkSegments = 6;
  const trunkHeight = (species === 'pine' || species === 'windswept_pine') ? (treeHeight * 0.5) : (params.height * 0.4); // Trunk splits at 40% height (or 50% treeHeight for pine)
  const segHeight = trunkHeight / trunkSegments;
  let radialSegments = Math.max(5, Math.floor(5 + params.polygonWeight * 11));
  if (lodLevel === 1) {
    radialSegments = Math.min(radialSegments, 5);
  }
  
  if (lodLevel === 2) {
    if (species !== 'bush') {
      const rBottom = params.radius * params.rootFlare;
      const rTop = params.radius * 0.3;
      const trunkHeight = params.height * 0.6;
      
      const pts = [
        { pos: new THREE.Vector3(0, 0, 0), radius: rBottom, twistIntensity: 0, baseTwist: 0, gnarliness: 0, flareIntensity: 0 },
        { pos: new THREE.Vector3(0, trunkHeight, 0), radius: rTop, twistIntensity: 0, baseTwist: 0, gnarliness: 0, flareIntensity: 0 }
      ];
      const segGeom = createContinuousBranch(pts, 4, params.height);
      if (species === 'birch') {
        const trunkColors = new Float32Array(segGeom.attributes.position.count * 3);
        for (let i = 0; i < segGeom.attributes.position.count; i++) {
           const y = segGeom.attributes.position.getY(i);
           const isBand = (Math.sin(y * 15.0) + Math.cos(y * 25.0)) > 1.2;
           const c = isBand ? new THREE.Color(0x444444) : new THREE.Color(0xf0f0f0);
           trunkColors[i*3] = c.r; trunkColors[i*3+1] = c.g; trunkColors[i*3+2] = c.b;
        }
        segGeom.setAttribute('color', new THREE.BufferAttribute(trunkColors, 3));
      }
      segGeom.computeVertexNormals();
      const seg = new THREE.Mesh(segGeom, trunkMat);
      seg.castShadow = true;
      seg.receiveShadow = true;
      if (species !== 'pine') {
        group.add(seg);
      }
    }
    
    const canopySize = params.branchLength * 1.5;
    const geom = new THREE.IcosahedronGeometry(canopySize, 0);
    geom.scale(1.0, params.foliageFlattening, 1.0);
    geom.translate(0, species === 'bush' ? canopySize * 0.5 : trunkHeight + canopySize * 0.3, 0);
    
    const colors = new Float32Array(geom.attributes.position.count * 3);
    for (let i = 0; i < geom.attributes.position.count; i++) {
       const y = geom.attributes.position.getY(i);
       const baseColor = getCustomGradientColor(y, species === 'bush' ? 0 : trunkHeight, species === 'bush' ? canopySize : trunkHeight + canopySize, params.highlightSaturation, params.shadowDepth, species);
       colors[i * 3] = baseColor.r;
       colors[i * 3 + 1] = baseColor.g;
       colors[i * 3 + 2] = baseColor.b;
    }
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    tagFoliageLocal(geom, 1.0);
    
    const mesh = new THREE.Mesh(geom, leafMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    
    const box = new THREE.Box3().setFromObject(group);
    if (box.min.y !== 0 && box.min.y !== Infinity) {
      group.position.y = -box.min.y;
    }
    return group;
  }
  
  interface SkeletonPoint {
    pos: THREE.Vector3;
    radius: number;
    twistIntensity: number;
    baseTwist: number;
    gnarliness: number;
    flareIntensity: number;
  }

  interface SkeletonSegment {
    type: 'trunk' | 'primary' | 'secondary';
    points: SkeletonPoint[];
  }

  const allSegments: SkeletonSegment[] = [];

  function createChildSegment(
    parentPoints: SkeletonPoint[],
    splitIndex: number,
    length: number,
    direction: THREE.Vector3,
    type: 'primary' | 'secondary',
    species: string,
    params: TreeParams,
    rand: () => number
  ): SkeletonSegment {
    const startPoint = parentPoints[splitIndex];
    const startPos = startPoint.pos.clone();
    const baseRadius = startPoint.radius;
    
    const points: SkeletonPoint[] = [];
    const segCount = type === 'primary' ? 4 : 3;
    const stepLen = length / segCount;
    
    let currentPos = startPos.clone();
    let currentDir = direction.clone().normalize();
    
    for (let s = 0; s <= segCount; s++) {
      const t = s / segCount;
      // Branch Junction Tapering: Child branches inherit base radius from exact local radius of parent at split point
      // Taper formula: R(t) = R_base * (1.0 - t) + R_tip * t
      const tipRadius = type === 'primary' ? baseRadius * 0.45 : 0.02;
      const radius = baseRadius * (1.0 - t) + tipRadius * t;
      
      let stepPos = currentPos.clone();
      
      // Weeping branch ends: Invert the growth vector's vertical component slightly on the outermost twigs (birch secondary twigs)
      if (species === 'birch' && type === 'secondary') {
        const weepIntensity = 0.8 * Math.pow(t, 1.5);
        const targetDir = currentDir.clone();
        targetDir.y = -0.4; // arch gracefully downward
        targetDir.normalize();
        currentDir.lerp(targetDir, weepIntensity).normalize();
      }
      
      // Add noise-based displacement to branches (bypass for Pine)
      const gnarlinessVal = species === 'pine' ? 0.0 : params.gnarliness;
      if (gnarlinessVal > 0) {
        const noiseX = (Math.sin(stepPos.y * 3.0) + Math.cos(stepPos.z * 2.0)) * 0.08 * gnarlinessVal;
        const noiseZ = (Math.cos(stepPos.x * 3.0) + Math.sin(stepPos.y * 2.0)) * 0.08 * gnarlinessVal;
        stepPos.x += noiseX;
        stepPos.z += noiseZ;
      }
      
      points.push({
        pos: stepPos,
        radius,
        twistIntensity: species === 'pine' ? 0.0 : params.twistIntensity,
        baseTwist: 0,
        gnarliness: gnarlinessVal,
        flareIntensity: species === 'pine' ? 0.0 : params.jointFlaring
      });
      
      currentPos.addScaledVector(currentDir, stepLen);
    }
    
    return {
      type,
      points
    };
  }

  // 1. Trunk Segment
  const trunkPoints: SkeletonPoint[] = [];
  const trunkSegmentsCount = lodLevel === 1 ? Math.max(6, Math.floor(trunkSegments * 0.5)) : trunkSegments;
  let currentPosLocal = new THREE.Vector3(0, 0, 0);

  if (species === 'bush') {
    trunkPoints.push({
      pos: new THREE.Vector3(0, 0, 0),
      radius: params.radius,
      twistIntensity: 0, baseTwist: 0, gnarliness: 0, flareIntensity: 0
    });
    trunkPoints.push({
      pos: new THREE.Vector3(0, params.height * 0.1, 0),
      radius: params.radius * 0.5,
      twistIntensity: 0, baseTwist: 0, gnarliness: 0, flareIntensity: 0
    });
  } else {
    const stepHeight = totalHeight / trunkSegmentsCount;
    for (let i = 0; i <= trunkSegmentsCount; i++) {
      const t = i / trunkSegmentsCount;
      
      let radius;
      if (species === 'pine') {
        // Continuous linear taper: R(y) = R_base * (1.0 - y / H)
        radius = params.radius * (1.0 - t);
      } else {
        let taper = 1.0 - t * 0.85;
        if (species === 'birch') {
          taper = 1.0 - t * 0.75;
        }
        const rootFlareFactor = Math.pow(Math.max(0, 1 - t * 2.5), 2.0);
        const flareMultiplier = 1.0 + (rootFlareFactor * (params.rootFlare - 1.0));
        radius = params.radius * taper * flareMultiplier;
      }
      
      let x = 0;
      let y = t * totalHeight;
      let z = 0;
      
      if (species === 'pine') {
        // Absolute Apical Dominance: Force X and Z to remain exactly 0.0 at every step
        x = 0;
        z = 0;
      } else if (species === 'windswept_pine') {
        const lean = getPineLean(t * 0.4, totalHeight);
        x = lean.x;
        z = lean.z;
      } else if (species === 'birch') {
        // Slender natural trunk curving sweep: cap maximum step deviation to prevent zig-zags
        if (i === 0) {
          currentPosLocal.set(0, 0, 0);
        } else {
          const angleX = Math.sin(t * Math.PI * 1.5) * 0.12;
          const angleZ = Math.cos(t * Math.PI * 2.0) * 0.12;
          const dir = new THREE.Vector3(angleX, 1.0, angleZ).normalize();
          currentPosLocal.addScaledVector(dir, stepHeight);
        }
        x = currentPosLocal.x;
        y = currentPosLocal.y;
        z = currentPosLocal.z;
      } else {
        const baseBending = Math.pow(Math.max(0, Math.min(1.0, (t - 0.05) * 4.0)), 2.0);
        x = Math.sin(t * Math.PI * params.gnarliness * 2.0) * params.gnarliness * baseBending * 0.5;
        z = Math.cos(t * Math.PI * params.gnarliness * 2.5) * params.gnarliness * baseBending * 0.5;
      }
      
      // Bypass gnarliness, twist, flare for Standard Pine trunk
      const trunkGnarliness = species === 'pine' ? 0.0 : params.gnarliness;
      const trunkTwist = species === 'pine' ? 0.0 : params.twistIntensity * Math.min(1.0, t * 3.0);
      const trunkFlare = species === 'pine' ? 0.0 : params.jointFlaring * Math.min(1.0, t * 3.0);
      
      trunkPoints.push({
        pos: new THREE.Vector3(x, y, z),
        radius,
        twistIntensity: trunkTwist,
        baseTwist: 0,
        gnarliness: trunkGnarliness,
        flareIntensity: trunkFlare
      });
    }
  }

  const trunkSegment: SkeletonSegment = {
    type: 'trunk',
    points: trunkPoints
  };
  allSegments.push(trunkSegment);

  if (species === 'pine' || species === 'windswept_pine') {
    // Tiered Whorl Branching
    const numTiers = lodLevel === 1 ? 4 : 6;
    const startIdx = Math.floor(trunkSegmentsCount * 0.15);
    const endIdx = Math.floor(trunkSegmentsCount * 0.92); // Raised from 0.85 to reduce bare top gap
    const indexStep = numTiers > 1 ? (endIdx - startIdx) / (numTiers - 1) : 0;
    
    const yMin = trunkPoints[startIdx].pos.y;
    const yMax = trunkPoints[endIdx].pos.y;
    const tierOffsetPhase = rand() * Math.PI * 2;
    
    for (let t = 0; t < numTiers; t++) {
      const splitIdx = Math.round(startIdx + t * indexStep);
      const trunkPt = trunkPoints[splitIdx];
      const y = trunkPt.pos.y;
      
      // Scale branch length down linearly based on y to form a perfect cone
      const yRel = (yMax - yMin > 0) ? (y - yMin) / (yMax - yMin) : 0;
      const lMax = params.branchLength * 1.5;
      const branchLen = lMax * (1.0 - Math.min(0.9, yRel));
      
      const numBranches = lodLevel === 1 ? 3 : 5;
      for (let b = 0; b < numBranches; b++) {
        let angleJitter = (rand() - 0.5) * 0.15;
        let bLen = branchLen;
        if (species === 'windswept_pine') {
          angleJitter = (rand() - 0.5) * 1.0; // Inject angular jitter to break symmetry
          bLen = branchLen * (0.7 + rand() * 0.6); // Vary the radial distance / length
        }
        const angle = tierOffsetPhase + (b / numBranches) * Math.PI * 2 + angleJitter;
        
        let bDir = new THREE.Vector3(Math.cos(angle), species === 'pine' ? -0.15 : 0.1, Math.sin(angle)).normalize();
        if (species === 'windswept_pine') {
          const windDir = new THREE.Vector3(1, 0, 0.3).normalize();
          bDir.lerp(windDir, 0.4).normalize();
        }
        
        const primaryBranch = createChildSegment(trunkPoints, splitIdx, bLen, bDir, 'primary', species, params, rand);
        allSegments.push(primaryBranch);
        
        // Spawn secondary twigs along the outer part of the primary branch
        const splitIdxMid = 2;
        const tAngleLeft = angle + Math.PI / 4;
        const tDirLeft = new THREE.Vector3(Math.cos(tAngleLeft), species === 'pine' ? -0.25 : 0.2, Math.sin(tAngleLeft)).normalize();
        const twig1 = createChildSegment(primaryBranch.points, splitIdxMid, bLen * 0.4, tDirLeft, 'secondary', species, params, rand);
        allSegments.push(twig1);
        
        const splitIdxTip = primaryBranch.points.length - 1;
        const tAngleRight = angle - Math.PI / 4;
        const tDirRight = new THREE.Vector3(Math.cos(tAngleRight), species === 'pine' ? -0.25 : 0.2, Math.sin(tAngleRight)).normalize();
        const twig2 = createChildSegment(primaryBranch.points, splitIdxTip, bLen * 0.4, tDirRight, 'secondary', species, params, rand);
        allSegments.push(twig2);
      }
    }
  } else if (species === 'birch') {
    // Ghibli Birch - Slender, upper 70% canopy branching
    const numPrimaryBranches = lodLevel === 1 ? 5 : 8;
    const startIdx = Math.floor(trunkSegmentsCount * 0.3); // leaving lower 30% trunk completely clear
    const endIdx = Math.floor(trunkSegmentsCount * 0.95);
    
    for (let b = 0; b < numPrimaryBranches; b++) {
      const splitIdx = Math.round(startIdx + (b / (numPrimaryBranches - 1)) * (endIdx - startIdx));
      const angle = rand() * Math.PI * 2;
      const bDir = new THREE.Vector3(Math.cos(angle) * 0.8, 0.5, Math.sin(angle) * 0.8).normalize();
      const branchLen = params.branchLength * (0.9 + rand() * 0.3);
      
      const primaryBranch = createChildSegment(trunkPoints, splitIdx, branchLen, bDir, 'primary', species, params, rand);
      allSegments.push(primaryBranch);
      
      // Spawn weeping twigs on the upper part of primary branch
      const splitIndices = lodLevel === 1 ? [2, 4] : [2, 3, 4];
      splitIndices.forEach((sIdx, i) => {
        const tAngle = angle + (i - 1) * 0.5 + (rand() - 0.5) * 0.15;
        const tDir = new THREE.Vector3(Math.cos(tAngle) * 0.9, 0.3, Math.sin(tAngle) * 0.9).normalize();
        const twig = createChildSegment(primaryBranch.points, sIdx, branchLen * 0.5, tDir, 'secondary', species, params, rand);
        allSegments.push(twig);
      });
    }
  } else if (species === 'bush') {
    const numPrimaryBranches = lodLevel === 1 ? 5 : 8;
    for (let b = 0; b < numPrimaryBranches; b++) {
      const angle = (b / numPrimaryBranches) * Math.PI * 2 + (rand() - 0.5) * 0.2;
      const bDir = new THREE.Vector3(Math.cos(angle), 0.3 + rand() * 0.4, Math.sin(angle)).normalize();
      const branchLen = params.branchLength * (1.2 + rand() * 0.5);
      
      const primaryBranch = createChildSegment(trunkPoints, 1, branchLen, bDir, 'primary', species, params, rand);
      allSegments.push(primaryBranch);
      
      const twig = createChildSegment(primaryBranch.points, primaryBranch.points.length - 1, branchLen * 0.5, bDir, 'secondary', species, params, rand);
      allSegments.push(twig);
    }
  } else {
    // Default (Oak/Others)
    const numPrimaryBranches = lodLevel === 1 ? 3 : 5;
    const startIdx = Math.floor(trunkSegmentsCount * 0.6); // upper 40%
    const endIdx = trunkSegmentsCount;
    
    for (let b = 0; b < numPrimaryBranches; b++) {
      const splitIdx = Math.round(startIdx + (b / (numPrimaryBranches - 1)) * (endIdx - startIdx));
      const angle = (b / numPrimaryBranches) * Math.PI * 2 + (rand() - 0.5) * 0.3;
      const bDir = new THREE.Vector3(Math.cos(angle) * 0.7, 0.7, Math.sin(angle) * 0.7).normalize();
      const branchLen = params.branchLength * (0.9 + rand() * 0.3);
      
      const primaryBranch = createChildSegment(trunkPoints, splitIdx, branchLen, bDir, 'primary', species, params, rand);
      allSegments.push(primaryBranch);
      
      const splitIdxMid = 2;
      const twig1 = createChildSegment(primaryBranch.points, splitIdxMid, branchLen * 0.6, new THREE.Vector3(Math.cos(angle + 0.5), 0.5, Math.sin(angle + 0.5)), 'secondary', species, params, rand);
      allSegments.push(twig1);
      
      const splitIdxTip = primaryBranch.points.length - 1;
      const twig2 = createChildSegment(primaryBranch.points, splitIdxTip, branchLen * 0.6, new THREE.Vector3(Math.cos(angle - 0.5), 0.5, Math.sin(angle - 0.5)), 'secondary', species, params, rand);
      allSegments.push(twig2);
    }
  }

  const trunkGeometries: THREE.BufferGeometry[] = [];
  allSegments.forEach(segment => {
    let radSegs = radialSegments;
    if (segment.type !== 'trunk') {
      radSegs = Math.max(3, Math.floor(radialSegments * 0.75));
    }
    const geom = createContinuousBranch(segment.points, radSegs, params.height);
    trunkGeometries.push(geom);
  });

  if (trunkGeometries.length > 0) {
    let mergedTrunkGeom = BufferGeometryUtils.mergeGeometries(trunkGeometries, false);
    if (mergedTrunkGeom) {
      mergedTrunkGeom = BufferGeometryUtils.mergeVertices(mergedTrunkGeom, 0.01);
      if (species === 'birch') {
        const trunkColors = new Float32Array(mergedTrunkGeom.attributes.position.count * 3);
        for (let i = 0; i < mergedTrunkGeom.attributes.position.count; i++) {
           const x = mergedTrunkGeom.attributes.position.getX(i);
           const y = mergedTrunkGeom.attributes.position.getY(i);
           const z = mergedTrunkGeom.attributes.position.getZ(i);
           const angle = Math.atan2(z, x);
           
           // Noise combination for organic peeling and lenticels
           const noise1 = Math.sin(y * 18.0 + Math.sin(angle * 2.0));
           const noise2 = Math.cos(y * 7.0 + angle * 4.0);
           const comb = noise1 + noise2;
           
           // Dark horizontal streaks (lenticels)
           const isLenticel = comb > 1.4 && Math.sin(y * 40.0 + angle) > 0.0;
           // Charcoal grey peeling
           const isPeel = comb < -1.1;
           
           let c = new THREE.Color(0xf0f4f0); // Pale white base
           if (isLenticel) c = new THREE.Color(0x2a2a2a);
           else if (isPeel) c = new THREE.Color(0x5a5e60);
           
           trunkColors[i*3] = c.r; trunkColors[i*3+1] = c.g; trunkColors[i*3+2] = c.b;
        }
        mergedTrunkGeom.setAttribute('color', new THREE.BufferAttribute(trunkColors, 3));
      }
      mergedTrunkGeom.computeVertexNormals();
      const trunkMesh = new THREE.Mesh(mergedTrunkGeom, trunkMat);
      trunkMesh.castShadow = true;
      trunkMesh.receiveShadow = true;
      if (species !== 'pine') {
        group.add(trunkMesh);
      }
    }
  }

  // 3. Foliage Clumping with Sky Holes & Jitter at Terminal Nodes
  const foliageGeometries: THREE.BufferGeometry[] = [];
  
  // Collect all terminal tips of the twigs with directions
  const terminalTips: { pos: THREE.Vector3, dir: THREE.Vector3 }[] = [];
  allSegments.forEach(segment => {
    if (segment.type === 'secondary') {
      const len = segment.points.length;
      if (len >= 2) {
        const pos = segment.points[len - 1].pos.clone();
        const dir = new THREE.Vector3().subVectors(pos, segment.points[len - 2].pos).normalize();
        terminalTips.push({ pos, dir });
      }
    }
  });
  
  if (species === 'pine') {
    // 3. Replace Flat Discs with Sloped, Overlapping Foliage Tiers for Standard Pine
    const baseTiers = lodLevel === 1 ? 5 : 7;
    // Auto-reduce spacing by defaulting to 0.45 if tierSpacing is undefined (fixes HMR state preservation)
    const spacingVal = params.tierSpacing !== undefined ? params.tierSpacing : 0.45;
    const numTiers = Math.max(3, Math.round(baseTiers / spacingVal));
    const startIdx = Math.floor(trunkSegmentsCount * 0.15);
    const endIdx = trunkSegmentsCount; // Go all the way to the top of the trunk!
    const indexStep = numTiers > 1 ? (endIdx - startIdx) / (numTiers - 1) : 0;
    
    const yMin = trunkPoints[startIdx].pos.y;
    const yMax = trunkPoints[endIdx].pos.y; // the very top of the trunk
    
    for (let t = 0; t < numTiers; t++) {
      const splitIdx = Math.min(trunkSegmentsCount, Math.round(startIdx + t * indexStep));
      const trunkPt = trunkPoints[splitIdx];
      const y_center = trunkPt.pos.y;
      
      // Smooth Cone Silhouette: Enforce strict maximum radius constraint per tier based on height
      const relativeY = y_center / totalHeight;
      // Taper even less aggressively at the top (Math.min(0.75)) to increase tip size and close gaps
      const boughLen = params.branchLength * 1.5 * (1.0 - Math.min(0.75, relativeY));
      
      const numBoughs = lodLevel === 1 ? 5 : 8;
      const tierOffsetPhase = rand() * Math.PI * 2;
      
      for (let b = 0; b < numBoughs; b++) {
        const angle = tierOffsetPhase + (b / numBoughs) * Math.PI * 2 + (rand() - 0.5) * 0.1;
        
        // Add Vertical Thickness to Tiers: use Icosahedron with substantial thickness
        const detail = lodLevel === 1 ? 0 : Math.max(0, Math.min(2, Math.round(params.polygonWeight * 2)));
        const geom = new THREE.IcosahedronGeometry(1.0, detail);
        
        const len = boughLen * (1.3 + rand() * 0.4); // Scale up to cover branches
        const width = len * 0.85; // Wider to cover secondary twigs
        const thickness = len * 0.45; // Volumetric structural depth
        
        geom.scale(width, thickness, len);
        
        if (lodLevel === 0) applyLeafJitter(geom, params.leafJitter, rand);
        
        // Translate to align the start of the bough near the trunk center
        geom.translate(0, 0, len * 0.5);
        
        // Incorporate Downward Pitch: Slope vertices downward at 45 degrees
        const pos = geom.attributes.position;
        for (let k = 0; k < pos.count; k++) {
          const vx = pos.getX(k);
          const vy = pos.getY(k);
          const vz = pos.getZ(k);
          // vz is the radial distance from the trunk after translate(0, 0, len * 0.5)
          // To create a perfect 45 degree pitch, offset Y by -vz
          pos.setY(k, vy - vz);
        }
        
        // Rotate and translate to position on tree
        geom.rotateY(angle);
        geom.translate(0, y_center, 0);
        
        // Recalculate normals and smooth outwards
        geom.computeVertexNormals();
        averageNormalsLocal(geom, new THREE.Vector3(0, y_center - thickness * 2.0, 0));
        
        foliageGeometries.push(geom);
      }
    }
    
  } else if (species === 'windswept_pine') {
    // Generate foliage bough plates exactly anchored to the secondary twig tips for windswept pine
    terminalTips.forEach(tip => {
      const relativeY = tip.pos.y / totalHeight;
      // Scale less aggressively near the top (cap at 0.75 instead of 0.9) to match capping bough scale
      const boughLen = params.branchLength * 1.5 * (1.0 - Math.min(0.75, relativeY));
      
      const detail = lodLevel === 1 ? 0 : Math.max(0, Math.min(2, Math.round(params.polygonWeight * 2)));
      
      // Align foliage direction outwards based on twig's exact forward direction
      const hDir = new THREE.Vector3(tip.dir.x, 0, tip.dir.z).normalize();
      const angle = Math.atan2(hDir.x, hDir.z);
      const droop = -0.05 - (1.0 - relativeY) * 0.1;

      // End-Point Encapsulation: generate 3 overlapping puffballs per tip to wrap the branch skeleton
      for (let c = 0; c < 3; c++) {
        // Vary Radius and Scale: Apply randomized scale variance on X and Z axes to break symmetry
        const scaleXVar = (0.7 + rand() * 0.6) * 0.85;
        const scaleZVar = (0.7 + rand() * 0.6) * 0.85;
        const scaleYVar = (0.8 + rand() * 0.6) * 1.0; // thicker Y scale to prevent clipping protrusion
        
        const boughWidth = boughLen * 0.9 * scaleXVar;
        const boughThickness = boughLen * 0.25 * scaleYVar; // thicker/volumetric
        const boughLengthFinal = boughLen * scaleZVar;
        
        const geom = new THREE.IcosahedronGeometry(1.0, detail);
        geom.scale(boughWidth, boughThickness, boughLengthFinal);
        
        if (lodLevel === 0) applyLeafJitter(geom, params.leafJitter, rand);
        
        geom.rotateX(droop + (rand() - 0.5) * 0.25);
        geom.rotateY(angle + (rand() - 0.5) * 0.25);
        
        // Spherical Noise Injection: cluster local translations around the branch tip
        const noiseX = (rand() - 0.5) * boughLen * 0.3;
        const noiseY = (rand() - 0.5) * boughLen * 0.15;
        const noiseZ = (rand() - 0.5) * boughLen * 0.3;
        
        geom.translate(tip.pos.x + noiseX, tip.pos.y + noiseY, tip.pos.z + noiseZ);
        
        averageNormalsLocal(geom, new THREE.Vector3(tip.pos.x, tip.pos.y - boughThickness, tip.pos.z));
        foliageGeometries.push(geom);
      }
    });

    // Capping puffball for Windswept Pine trunk tip to prevent protrusion
    const tipBoughLen = params.branchLength * 0.32; // smaller, neat cap
    const topDetail = lodLevel === 1 ? 0 : Math.max(0, Math.min(1, Math.round(params.polygonWeight * 2)));
    const trunkTipPos = trunkPoints[trunkPoints.length - 1].pos;
    
    const boughWidth = tipBoughLen * 1.25;
    const boughThickness = tipBoughLen * 0.38; // flatter to match the pancake style of lower boughs
    const boughLengthFinal = tipBoughLen * 1.25;
    
    const geom = new THREE.IcosahedronGeometry(1.0, topDetail);
    geom.scale(boughWidth, boughThickness, boughLengthFinal);
    
    if (lodLevel === 0) applyLeafJitter(geom, params.leafJitter, rand);
    
    // Translate directly to trunk tip (pull down slightly so it engulfs the trunk tip)
    geom.translate(trunkTipPos.x, trunkTipPos.y - boughThickness * 0.45, trunkTipPos.z);
    
    averageNormalsLocal(geom, new THREE.Vector3(trunkTipPos.x, trunkTipPos.y - boughThickness, trunkTipPos.z));
    foliageGeometries.push(geom);
  } else if (species === 'bush') {
    const numSpheres = params.puffballCount * 3 + 10;
    for (let i = 0; i < numSpheres; i++) {
      const size = params.puffballSize * (0.8 + rand() * 0.6);
      const detail = lodLevel === 1 ? 0 : Math.max(0, Math.min(2, Math.round(params.polygonWeight * 2)));
      const geom = new THREE.IcosahedronGeometry(size, detail);
      geom.scale(1.0, params.foliageFlattening, 1.0);
      if (lodLevel === 0) applyLeafJitter(geom, params.leafJitter * size, rand);
      
      const phi = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * params.branchLength * 1.5;
      
      const x = Math.cos(phi) * r;
      const z = Math.sin(phi) * r;
      const domeHeight = Math.max(0, 1 - (r / (params.branchLength * 1.5))) * params.branchLength;
      const y = size * params.foliageFlattening * 0.5 + rand() * domeHeight * 0.5;
      
      geom.translate(x, y, z);
      averageNormalsLocal(geom, new THREE.Vector3(x, y, z));
      foliageGeometries.push(geom);
    }
  } else {
    // Birch, Default (Oak), etc.
    const validTips = terminalTips;
    if (validTips.length > 0) {
      validTips.forEach(tip => {
        const isBirch = species === 'birch';
        // Spawn small tight puffballs per twig tip to group them tightly into distinct outer tufts
        const puffballCount = isBirch ? 3 : Math.max(2, Math.floor(params.puffballCount));
        
        for (let i = 0; i < puffballCount; i++) {
          const phi = i * 1.6180339887 * Math.PI * 2 + (rand() - 0.5) * 0.5;
          const isMain = i === 0;
          
          let sizeBase = (0.7 + rand() * 0.3);
          if (isMain && !isBirch) sizeBase = 1.2;
          if (isBirch) sizeBase *= 0.45; // small tight Ghibli tufts
          
          const size = params.puffballSize * sizeBase * (lodLevel === 1 ? 1.2 : 1.0);
          
          let geom;
          if (lodLevel === 1) {
            geom = new THREE.IcosahedronGeometry(size, 0);
          } else {
            const detail = Math.max(0, Math.min(isBirch ? 1 : 2, Math.round(params.polygonWeight * (isBirch ? 1.5 : 2.0))));
            geom = new THREE.IcosahedronGeometry(size, detail);
          }
          
          const flattening = isBirch ? params.foliageFlattening * 0.7 : params.foliageFlattening;
          geom.scale(1.0, flattening, 1.0);
          if (lodLevel === 0) applyLeafJitter(geom, params.leafJitter * size * (isBirch ? 1.2 : 1.0), rand);
          
          // Tight grouping: keep offset small
          const rOffset = isBirch ? size * 0.5 : params.puffballSize * 0.6;
          let dx = Math.cos(phi) * rOffset;
          let dz = Math.sin(phi) * rOffset;
          let dy = (rand() - 0.5) * size * 0.3;
          
          let finalX = tip.pos.x + dx;
          let finalY = tip.pos.y + dy;
          let finalZ = tip.pos.z + dz;
          
          const maxSprawl = params.height * (isBirch ? 0.25 : 0.6);
          const dist = Math.sqrt(finalX * finalX + finalZ * finalZ);
          if (dist > maxSprawl && maxSprawl > 0) {
            const scale = maxSprawl / dist;
            finalX *= scale;
            finalZ *= scale;
          }
          
          geom.translate(finalX, finalY, finalZ);
          
          const normalTargetY = finalY - size * 0.5;
          averageNormalsLocal(geom, new THREE.Vector3(finalX, normalTargetY, finalZ));
          foliageGeometries.push(geom);
        }
      });
    }
  }
  
  let minY = Infinity;
  let maxY = -Infinity;
  foliageGeometries.forEach((geom) => {
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  });
  
  foliageGeometries.forEach((geom) => {
    applyFoliageColorsLocal(geom, minY, maxY, params.highlightSaturation, params.shadowDepth, species);
    tagFoliageLocal(geom, 1.0);
    
    // Clamp all foliage vertices to be above ground plane (y >= 0.0) to prevent clipping in ground
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < 0.0) {
        pos.setY(i, 0.0);
      }
    }
    
    const mesh = new THREE.Mesh(geom, leafMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  });
  
  return group;
}

export function generateCustomTree(
  params: TreeParams,
  createMaterial: (colorHex: number, isFoliage: boolean, useVertexColors?: boolean) => THREE.Material
): THREE.LOD {
  const lod = new THREE.LOD();
  
  // LOD 0: High detail (0-150)
  const lod0 = createTreeTier(params, createMaterial, 0);
  lod.addLevel(lod0, 0);
  
  // LOD 1: Medium detail (150-400)
  const lod1 = createTreeTier(params, createMaterial, 1);
  lod.addLevel(lod1, 150 * params.lodMultiplier);
  
  // LOD 2: Low detail (400+)
  const lod2 = createTreeTier(params, createMaterial, 2);
  lod.addLevel(lod2, 400 * params.lodMultiplier);
  
  return lod;
}