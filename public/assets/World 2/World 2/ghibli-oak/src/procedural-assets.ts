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
        tangent.set(0, 1, 0); 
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
    const normalizedHeight = Math.max(0, pt.pos.y) / 10.0;
    
    const waveFreq = 8.0;
    const wave = Math.cos(normalizedHeight * Math.PI * waveFreq);
    const finalRadius = pt.radius * (1.0 + wave * 0.15 * pt.flareIntensity);

    for (let j = 0; j <= radialSegments; j++) {
      const twistModifier = pt.twistIntensity * normalizedHeight * Math.PI * 2.0;
      const angle = (j / radialSegments) * Math.PI * 2 + pt.baseTwist + twistModifier;
      
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      const v = new THREE.Vector3();
      v.copy(pt.pos);
      v.addScaledVector(frame.normal, finalRadius * cos);
      v.addScaledVector(frame.binormal, finalRadius * sin);
      
      const gnarlX = (Math.sin(normalizedHeight * 12.0) + Math.cos(normalizedHeight * 18.0)) * 0.5;
      const gnarlZ = (Math.cos(normalizedHeight * 14.0) + Math.sin(normalizedHeight * 20.0)) * 0.5;
      
      const heightDampen = Math.max(0.0, 1.0 - Math.pow(normalizedHeight, 2.0));
      const tipDampen = 1.0 - Math.pow(i / segments, 2.0);
      const totalDampen = heightDampen * tipDampen;
      
      v.x += gnarlX * pt.gnarliness * 0.4 * totalDampen;
      v.z += gnarlZ * pt.gnarliness * 0.4 * totalDampen;
      
      const maxSprawl = treeHeight * 0.6;
      const horizontalDist = Math.sqrt(v.x * v.x + v.z * v.z);
      if (horizontalDist > maxSprawl && maxSprawl > 0) {
        const scale = maxSprawl / horizontalDist;
        v.x *= scale;
        v.z *= scale;
      }
      
      if (v.y < 0) {
        const depth = -v.y;
        v.y = 0;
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

const getCustomGradientColor = (y: number, minY: number, maxY: number, highlightSat: number, shadowDepth: number) => {
  const t = Math.max(0, Math.min(1, (y - minY) / (maxY - minY)));
  
  const shadowHSL = { h: 0.45, s: 0.5, l: 0.12 };
  const midHSL = { h: 0.33, s: 0.6, l: 0.35 };
  const highHSL = { h: 0.25, s: 0.6, l: 0.60 };
  
  const c1 = new THREE.Color().setHSL(shadowHSL.h, shadowHSL.s, shadowHSL.l);
  const c2 = new THREE.Color().setHSL(midHSL.h, midHSL.s, midHSL.l);
  const c3 = new THREE.Color().setHSL(highHSL.h, highHSL.s, highHSL.l);
  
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

const applyFoliageColorsLocal = (geometry: THREE.BufferGeometry, minY: number, maxY: number, highlightSat: number, shadowDepth: number) => {
  const pos = geometry.attributes.position;
  if (!pos) return;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  
  for (let i = 0; i < count; i++) {
    const y = pos.getY(i);
    const aoFactor = Math.min(1.0, Math.max(0.0, (y - minY) / ((maxY - minY) || 1)));
    const baseColor = getCustomGradientColor(y, minY, maxY, highlightSat, shadowDepth);
    
    baseColor.multiplyScalar(0.7 + 0.3 * aoFactor);

    colors[i * 3] = baseColor.r;
    colors[i * 3 + 1] = baseColor.g;
    colors[i * 3 + 2] = baseColor.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
};

function createTreeTier(
  rawParams: TreeParams,
  createMaterial: (colorHex: number, isFoliage: boolean, useVertexColors?: boolean) => THREE.Material,
  lodLevel: number
): THREE.Group {

  const treeHeight = rawParams.treeHeight ?? (rawParams.height * 0.8);
  const tipHeight = rawParams.tipHeight ?? (rawParams.height * 0.2);
  const totalHeight = rawParams.totalHeight ?? (treeHeight + tipHeight);

  const maxRadius = totalHeight * 0.12;
  const safeRadius = Math.min(rawParams.radius, maxRadius);
  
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

  const group = new THREE.Group();
  const rand = createPRNG(params.seed);
  
  const trunkMat = createMaterial(0x5c4033, false);
  const leafMat = createMaterial(0x2e8b57, true, true);
  
  let trunkSegments = Math.max(12, Math.floor(12 + params.polygonWeight * 16));
  if (lodLevel === 1) trunkSegments = 6;
  const trunkHeight = params.height * 0.4;
  const segHeight = trunkHeight / trunkSegments;
  let radialSegments = Math.max(5, Math.floor(5 + params.polygonWeight * 11));
  if (lodLevel === 1) {
    radialSegments = Math.min(radialSegments, 5);
  }
  
  if (lodLevel === 2) {
    const rBottom = params.radius * params.rootFlare;
    const rTop = params.radius * 0.3;
    const trunkHeight = params.height * 0.6;
    
    const pts = [
      { pos: new THREE.Vector3(0, 0, 0), radius: rBottom, twistIntensity: 0, baseTwist: 0, gnarliness: 0, flareIntensity: 0 },
      { pos: new THREE.Vector3(0, trunkHeight, 0), radius: rTop, twistIntensity: 0, baseTwist: 0, gnarliness: 0, flareIntensity: 0 }
    ];
    const segGeom = createContinuousBranch(pts, 4, params.height);
    segGeom.computeVertexNormals();
    const seg = new THREE.Mesh(segGeom, trunkMat);
    seg.castShadow = true;
    seg.receiveShadow = true;
    group.add(seg);
    
    const canopySize = params.branchLength * 1.5;
    const geom = new THREE.IcosahedronGeometry(canopySize, 0);
    geom.scale(1.0, params.foliageFlattening, 1.0);
    geom.translate(0, trunkHeight + canopySize * 0.3, 0);
    
    const colors = new Float32Array(geom.attributes.position.count * 3);
    for (let i = 0; i < geom.attributes.position.count; i++) {
       const y = geom.attributes.position.getY(i);
       const baseColor = getCustomGradientColor(y, trunkHeight, trunkHeight + canopySize, params.highlightSaturation, params.shadowDepth);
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
      const tipRadius = type === 'primary' ? baseRadius * 0.45 : 0.02;
      const radius = baseRadius * (1.0 - t) + tipRadius * t;
      
      let stepPos = currentPos.clone();
      
      if (params.gnarliness > 0) {
        const noiseX = (Math.sin(stepPos.y * 3.0) + Math.cos(stepPos.z * 2.0)) * 0.08 * params.gnarliness;
        const noiseZ = (Math.cos(stepPos.x * 3.0) + Math.sin(stepPos.y * 2.0)) * 0.08 * params.gnarliness;
        stepPos.x += noiseX;
        stepPos.z += noiseZ;
      }
      
      points.push({
        pos: stepPos,
        radius,
        twistIntensity: params.twistIntensity,
        baseTwist: 0,
        gnarliness: params.gnarliness,
        flareIntensity: params.jointFlaring
      });
      
      currentPos.addScaledVector(currentDir, stepLen);
    }
    
    return {
      type,
      points
    };
  }

  const trunkPoints: SkeletonPoint[] = [];
  const trunkSegmentsCount = lodLevel === 1 ? Math.max(6, Math.floor(trunkSegments * 0.5)) : trunkSegments;

  const stepHeight = totalHeight / trunkSegmentsCount;
  for (let i = 0; i <= trunkSegmentsCount; i++) {
    const t = i / trunkSegmentsCount;
    
    let taper = 1.0 - t * 0.85;
    const rootFlareFactor = Math.pow(Math.max(0, 1 - t * 2.5), 2.0);
    const flareMultiplier = 1.0 + (rootFlareFactor * (params.rootFlare - 1.0));
    const radius = params.radius * taper * flareMultiplier;
    
    let y = t * totalHeight;
    const baseBending = Math.pow(Math.max(0, Math.min(1.0, (t - 0.05) * 4.0)), 2.0);
    let x = Math.sin(t * Math.PI * params.gnarliness * 2.0) * params.gnarliness * baseBending * 0.5;
    let z = Math.cos(t * Math.PI * params.gnarliness * 2.5) * params.gnarliness * baseBending * 0.5;
    
    const trunkTwist = params.twistIntensity * Math.min(1.0, t * 3.0);
    const trunkFlare = params.jointFlaring * Math.min(1.0, t * 3.0);
    
    trunkPoints.push({
      pos: new THREE.Vector3(x, y, z),
      radius,
      twistIntensity: trunkTwist,
      baseTwist: 0,
      gnarliness: params.gnarliness,
      flareIntensity: trunkFlare
    });
  }

  const trunkSegment: SkeletonSegment = {
    type: 'trunk',
    points: trunkPoints
  };
  allSegments.push(trunkSegment);

  const numPrimaryBranches = lodLevel === 1 ? 3 : 5;
  const startIdx = Math.floor(trunkSegmentsCount * 0.6);
  const endIdx = trunkSegmentsCount;
  
  for (let b = 0; b < numPrimaryBranches; b++) {
    const splitIdx = Math.round(startIdx + (b / (numPrimaryBranches - 1)) * (endIdx - startIdx));
    const angle = (b / numPrimaryBranches) * Math.PI * 2 + (rand() - 0.5) * 0.3;
    const bDir = new THREE.Vector3(Math.cos(angle) * 0.7, 0.7, Math.sin(angle) * 0.7).normalize();
    const branchLen = params.branchLength * (0.9 + rand() * 0.3);
    
    const primaryBranch = createChildSegment(trunkPoints, splitIdx, branchLen, bDir, 'primary', params, rand);
    allSegments.push(primaryBranch);
    
    const splitIdxMid = 2;
    const twig1 = createChildSegment(primaryBranch.points, splitIdxMid, branchLen * 0.6, new THREE.Vector3(Math.cos(angle + 0.5), 0.5, Math.sin(angle + 0.5)), 'secondary', params, rand);
    allSegments.push(twig1);
    
    const splitIdxTip = primaryBranch.points.length - 1;
    const twig2 = createChildSegment(primaryBranch.points, splitIdxTip, branchLen * 0.6, new THREE.Vector3(Math.cos(angle - 0.5), 0.5, Math.sin(angle - 0.5)), 'secondary', params, rand);
    allSegments.push(twig2);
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
      mergedTrunkGeom.computeVertexNormals();
      const trunkMesh = new THREE.Mesh(mergedTrunkGeom, trunkMat);
      trunkMesh.castShadow = true;
      trunkMesh.receiveShadow = true;
      group.add(trunkMesh);
    }
  }

  const foliageGeometries: THREE.BufferGeometry[] = [];
  
  const terminalTips: THREE.Vector3[] = [];
  allSegments.forEach(segment => {
    if (segment.type === 'secondary') {
      terminalTips.push(segment.points[segment.points.length - 1].pos.clone());
    }
  });

  if (terminalTips.length > 0) {
    terminalTips.forEach(tip => {
      const puffballCount = Math.max(2, Math.floor(params.puffballCount));
      
      for (let i = 0; i < puffballCount; i++) {
        const phi = i * 1.6180339887 * Math.PI * 2 + (rand() - 0.5) * 0.5;
        const isMain = i === 0;
        
        let sizeBase = isMain ? 1.2 : (0.7 + rand() * 0.3);
        const size = params.puffballSize * sizeBase * (lodLevel === 1 ? 1.2 : 1.0);
        
        let geom;
        if (lodLevel === 1) {
          geom = new THREE.IcosahedronGeometry(size, 0);
        } else {
          const detail = Math.max(0, Math.min(2, Math.round(params.polygonWeight * 2.0)));
          geom = new THREE.IcosahedronGeometry(size, detail);
        }
        
        const flattening = params.foliageFlattening;
        geom.scale(1.0, flattening, 1.0);
        if (lodLevel === 0) applyLeafJitter(geom, params.leafJitter * size, rand);
        
        const rOffset = params.puffballSize * 0.6;
        let dx = Math.cos(phi) * rOffset;
        let dz = Math.sin(phi) * rOffset;
        let dy = (rand() - 0.5) * size * 0.3;
        
        let finalX = tip.x + dx;
        let finalY = tip.y + dy;
        let finalZ = tip.z + dz;
        
        const maxSprawl = params.height * 0.6;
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
    applyFoliageColorsLocal(geom, minY, maxY, params.highlightSaturation, params.shadowDepth);
    tagFoliageLocal(geom, 1.0);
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
  
  const lod0 = createTreeTier(params, createMaterial, 0);
  lod.addLevel(lod0, 0);
  
  const lod1 = createTreeTier(params, createMaterial, 1);
  lod.addLevel(lod1, 150 * params.lodMultiplier);
  
  const lod2 = createTreeTier(params, createMaterial, 2);
  lod.addLevel(lod2, 400 * params.lodMultiplier);
  
  return lod;
}
