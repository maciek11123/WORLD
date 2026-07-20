import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TreeParams } from './types';
import { generateCustomTree } from './procedural-assets';

const createToonGradientMap = () => {
  const colors = new Uint8Array([70, 150, 255]);
  const gradientMap = new THREE.DataTexture(colors, 3, 1, THREE.RedFormat);
  gradientMap.needsUpdate = true;
  return gradientMap;
};

const toonGradient = createToonGradientMap();

const createMaterial = (colorHex: number, isFoliage: boolean, useVertexColors = false) => {
  const mat = new THREE.MeshToonMaterial({
    color: useVertexColors ? 0xffffff : colorHex,
    gradientMap: toonGradient,
    vertexColors: useVertexColors,
  });
  
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uWindEnabled = { value: 0 };
    mat.userData.shader = shader; 
    
    shader.vertexShader = `
      uniform float uTime;
      uniform float uWindEnabled;
      attribute float isFoliage;
      ${shader.vertexShader}
    `;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float t = uTime * 1.5;
      float heightFactor = max(0.0, position.y);
      float swayIntensity = pow(heightFactor * 0.1, 1.5) * 1.5 * uWindEnabled;
      float noise = sin(position.x * 1.5 + t) * cos(position.z * 1.5 + t * 0.8);
      float swayX = (sin(t + heightFactor * 0.5) + sin(t * 1.5 + position.z) * 0.5 + noise * 0.2) * swayIntensity;
      float swayZ = (cos(t + heightFactor * 0.5) + cos(t * 1.3 + position.x) * 0.5 + noise * 0.2) * swayIntensity;
      
      if (isFoliage > 0.5) {
        swayX += sin(t * 3.0 + position.x * 5.0) * 0.05 * uWindEnabled;
        swayZ += cos(t * 3.0 + position.z * 5.0) * 0.05 * uWindEnabled;
        transformed.y += sin(t * 2.5 + position.y * 5.0) * 0.02 * uWindEnabled;
      }
      
      transformed.x += swayX;
      transformed.z += swayZ;
      `
    );
  };
  return mat;
};

export default function App() {
  const canvasContainer = useRef<HTMLDivElement>(null);
  const [autoRotate, setAutoRotate] = useState(false);
  
  const [params, setParams] = useState<TreeParams>({
    seed: 1337,
    height: 7.0,
    treeHeight: 5.6,
    tipHeight: 1.4,
    totalHeight: 7.0,
    radius: 0.4,
    gnarliness: 0.4,
    rootFlare: 2.0,
    branchSplits: 3,
    branchLength: 2.5,
    branchAngle: 35,
    puffballCount: 12,
    puffballSize: 1.8,
    foliageFlattening: 1.0,
    twistIntensity: 1.0,
    jointFlaring: 1.5,
    leafJitter: 0.1,
    skyHolesDensity: 0.3,
    highlightSaturation: 1.0,
    shadowDepth: 0.5,
    enableWind: false,
    polygonWeight: 0.5,
    lodMultiplier: 1.5,
  });

  const handleParamChange = (key: keyof TreeParams, value: number | boolean | string) => {
    setParams(prev => {
      const next = { ...prev, [key]: value };
      
      if (key === 'height') {
        const h = value as number;
        next.totalHeight = h;
        const currentTree = prev.treeHeight ?? (prev.height * 0.8);
        const currentTip = prev.tipHeight ?? (prev.height * 0.2);
        const sum = currentTree + currentTip;
        const ratio = sum > 0 ? (currentTree / sum) : 0.8;
        next.treeHeight = h * ratio;
        next.tipHeight = h * (1 - ratio);
      } else if (key === 'treeHeight') {
        const th = value as number;
        const tip = prev.tipHeight ?? (prev.height * 0.2);
        next.totalHeight = th + tip;
        next.height = th + tip;
      } else if (key === 'tipHeight') {
        const tip = value as number;
        const th = prev.treeHeight ?? (prev.height * 0.8);
        next.totalHeight = th + tip;
        next.height = th + tip;
      } else if (key === 'totalHeight') {
        const tot = value as number;
        next.height = tot;
        const currentTree = prev.treeHeight ?? (prev.height * 0.8);
        const currentTip = prev.tipHeight ?? (prev.height * 0.2);
        const sum = currentTree + currentTip;
        const ratio = sum > 0 ? (currentTree / sum) : 0.8;
        next.treeHeight = tot * ratio;
        next.tipHeight = tot * (1 - ratio);
      }
      
      return next;
    });
  };

  const randomizeSeed = () => {
    const newHeight = 7.0 + Math.random() * 4.0;
    const newRadius = newHeight * (0.08 + Math.random() * 0.04);
    const newBranchLength = newHeight * (0.3 + Math.random() * 0.15);
    const newBranchAngle = 35 + Math.random() * 20;
    const newPuffballSize = newBranchLength * (0.6 + Math.random() * 0.3);
    const newFoliageFlattening = 0.8 + Math.random() * 0.2;
    const newGnarliness = 0.2 + Math.random() * 0.3;
    const newTreeHeight = newHeight * 0.8;
    const newTipHeight = newHeight * 0.2;

    setParams(prev => ({
      ...prev,
      seed: Math.floor(Math.random() * 1000000),
      height: newHeight,
      treeHeight: newTreeHeight,
      tipHeight: newTipHeight,
      totalHeight: newHeight,
      radius: newRadius,
      gnarliness: newGnarliness,
      rootFlare: 1.2 + Math.random() * 1.5,
      branchSplits: 3,
      branchLength: newBranchLength,
      branchAngle: newBranchAngle,
      puffballCount: 5 + Math.floor(Math.random() * 8),
      puffballSize: newPuffballSize,
      foliageFlattening: newFoliageFlattening,
      twistIntensity: Math.random() * 2.5,
      jointFlaring: 1.2 + Math.random() * 1.0,
      leafJitter: 0.05 + Math.random() * 0.15,
      skyHolesDensity: 0.2 + Math.random() * 0.4,
      highlightSaturation: 0.7 + Math.random() * 0.8,
      shadowDepth: 0.3 + Math.random() * 0.6,
      polygonWeight: 0.3 + Math.random() * 0.7
    }));
  };

  useEffect(() => {
    if (!canvasContainer.current) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf0f0f0); 

    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(8, 6, 8);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    canvasContainer.current.innerHTML = '';
    canvasContainer.current.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 2, 0);

    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
    dirLight.position.set(5, 10, 8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    scene.add(dirLight);

    const grid = new THREE.GridHelper(20, 20, 0x000000, 0xcccccc);
    scene.add(grid);

    const currentAsset = generateCustomTree(params, createMaterial);
    scene.add(currentAsset);

    const clock = new THREE.Clock();
    let frameId: number;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      
      if (currentAsset) {
        if (currentAsset instanceof THREE.LOD) {
          currentAsset.update(camera);
        }
        currentAsset.traverse(child => {
          if (child instanceof THREE.Mesh && child.material.onBeforeCompile) {
            const mat = child.material;
            if (mat.userData && mat.userData.shader) {
               mat.userData.shader.uniforms.uTime.value = params.enableWind ? elapsed : 0;
               mat.userData.shader.uniforms.uWindEnabled.value = params.enableWind ? 1.0 : 0.0;
            }
          }
        });
      }

      if (autoRotate) {
        controls.autoRotate = true;
        controls.autoRotateSpeed = 1.0;
      } else {
        controls.autoRotate = false;
      }
      
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!canvasContainer.current) return;
      const width = canvasContainer.current.clientWidth;
      const height = canvasContainer.current.clientHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    window.addEventListener('resize', handleResize);
    handleResize();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      
      if (currentAsset) {
        currentAsset.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            if (child.geometry) child.geometry.dispose();
            if (Array.isArray(child.material)) {
              child.material.forEach((mat) => mat.dispose());
            } else if (child.material) {
              child.material.dispose();
            }
          }
        });
      }
    };
  }, [autoRotate, params]);

  return (
    <div id="app-root">
      <div id="canvas-container" ref={canvasContainer} />
      
      <div id="editor-panel">
        <div style={{ marginBottom: '15px' }}>
          <h1 style={{ fontSize: '14px', margin: '0 0 5px 0', textTransform: 'uppercase', letterSpacing: '1px', color: '#00ffcc' }}>Procedural Assets</h1>
          <p style={{ fontSize: '10px', margin: 0, color: '#888', textTransform: 'uppercase' }}>WebGL Generative Engine: Ghibli Oak</p>
        </div>

        <div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', cursor: 'pointer', color: '#ddd', marginBottom: '8px' }}>
            <input 
              type="checkbox" 
              checked={autoRotate} 
              onChange={(e) => setAutoRotate(e.target.checked)} 
              style={{ width: 'auto', marginBottom: 0, cursor: 'pointer' }} 
            />
            AUTO-ROTATE SCENE
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', cursor: 'pointer', color: '#ddd' }}>
            <input 
              type="checkbox" 
              checked={params.enableWind} 
              onChange={(e) => handleParamChange('enableWind', e.target.checked)} 
              style={{ width: 'auto', marginBottom: 0, cursor: 'pointer' }} 
            />
            ENABLE WIND SWAY
          </label>
        </div>

        <div style={{ borderTop: '1px solid #2d2d2d', paddingTop: '12px', marginBottom: '12px', marginTop: '12px' }}>
          <label>PROCEDURAL SEED</label>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
            <input 
              type="number" 
              value={params.seed} 
              onChange={(e) => handleParamChange('seed', parseInt(e.target.value) || 0)} 
              style={{ flex: 1, margin: 0 }}
            />
            <button onClick={randomizeSeed} style={{ flex: '0 0 auto', width: 'auto', margin: 0, padding: '0 10px' }}>RANDOMIZE</button>
          </div>

          <div>
            <div className="slider-row">
              <label>POLYGON WEIGHT (DENSITY)</label>
              <span>{params.polygonWeight.toFixed(1)}</span>
            </div>
            <input 
              type="range" 
              min="0.0" 
              max="1.0" 
              step="0.1" 
              value={params.polygonWeight} 
              onChange={(e) => handleParamChange('polygonWeight', parseFloat(e.target.value))} 
            />
          </div>
        </div>

        <details open>
          <summary>SECTION A: TRUNK & STRUCTURE</summary>
          <div className="control-group">
            <div>
              <div className="slider-row">
                <label>BASE HEIGHT</label>
                <span>{params.height.toFixed(1)}m</span>
              </div>
              <input 
                type="range" 
                min="2.0" 
                max="15.0" 
                step="0.5" 
                value={params.height} 
                onChange={(e) => handleParamChange('height', parseFloat(e.target.value))} 
              />
            </div>

            <div>
              <div className="slider-row">
                <label>TREE HEIGHT</label>
                <span>{(params.treeHeight ?? (params.height * 0.8)).toFixed(1)}m</span>
              </div>
              <input 
                type="range" 
                min="1.0" 
                max="15.0" 
                step="0.1" 
                value={params.treeHeight ?? (params.height * 0.8)} 
                onChange={(e) => handleParamChange('treeHeight', parseFloat(e.target.value))} 
              />
            </div>

            <div>
              <div className="slider-row">
                <label>TIP HEIGHT</label>
                <span>{(params.tipHeight ?? (params.height * 0.2)).toFixed(1)}m</span>
              </div>
              <input 
                type="range" 
                min="0.1" 
                max="5.0" 
                step="0.1" 
                value={params.tipHeight ?? (params.height * 0.2)} 
                onChange={(e) => handleParamChange('tipHeight', parseFloat(e.target.value))} 
              />
            </div>

            <div>
              <div className="slider-row">
                <label>TOTAL HEIGHT</label>
                <span>{(params.totalHeight ?? params.height).toFixed(1)}m</span>
              </div>
              <input 
                type="range" 
                min="2.0" 
                max="20.0" 
                step="0.1" 
                value={params.totalHeight ?? params.height} 
                onChange={(e) => handleParamChange('totalHeight', parseFloat(e.target.value))} 
              />
            </div>

            <div>
              <div className="slider-row">
                <label>TRUNK RADIUS</label>
                <span>{params.radius.toFixed(2)}m</span>
              </div>
              <input 
                type="range" 
                min="0.1" 
                max="1.5" 
                step="0.05" 
                value={params.radius} 
                onChange={(e) => handleParamChange('radius', parseFloat(e.target.value))} 
              />
            </div>

            <div>
              <div className="slider-row">
                <label>GNARLINESS (BENDING)</label>
                <span>{params.gnarliness.toFixed(2)}</span>
              </div>
              <input 
                type="range" 
                min="0.0" 
                max="1.5" 
                step="0.05" 
                value={params.gnarliness} 
                onChange={(e) => handleParamChange('gnarliness', parseFloat(e.target.value))} 
              />
            </div>

            <div>
              <div className="slider-row">
                <label>ROOT FLARE</label>
                <span>x{params.rootFlare.toFixed(1)}</span>
              </div>
              <input 
                type="range" 
                min="1.0" 
                max="4.0" 
                step="0.1" 
                value={params.rootFlare} 
                onChange={(e) => handleParamChange('rootFlare', parseFloat(e.target.value))} 
              />
            </div>

            <div>
              <div className="slider-row">
                <label>TWIST INTENSITY</label>
                <span>{params.twistIntensity.toFixed(1)}</span>
              </div>
              <input 
                type="range" 
                min="0.0" 
                max="3.0" 
                step="0.1" 
                value={params.twistIntensity} 
                onChange={(e) => handleParamChange('twistIntensity', parseFloat(e.target.value))} 
              />
            </div>

            <div>
              <div className="slider-row">
                <label>JOINT FLARING</label>
                <span>{params.jointFlaring.toFixed(1)}</span>
              </div>
              <input 
                type="range" 
                min="1.0" 
                max="3.0" 
                step="0.1" 
                value={params.jointFlaring} 
                onChange={(e) => handleParamChange('jointFlaring', parseFloat(e.target.value))} 
              />
            </div>
          </div>
        </details>

        <details open>
          <summary>SECTION B: BRANCHES</summary>
          <div className="control-group">
            <div>
              <div className="slider-row">
                <label>BRANCH SPLITS</label>
                <span>{params.branchSplits}</span>
              </div>
              <input 
                type="range" 
                min="1" 
                max="4" 
                step="1" 
                value={params.branchSplits} 
                onChange={(e) => handleParamChange('branchSplits', parseInt(e.target.value))} 
              />
            </div>

            <div>
              <div className="slider-row">
                <label>BRANCH LENGTH</label>
                <span>{params.branchLength.toFixed(1)}m</span>
              </div>
              <input 
                type="range" 
                min="0.5" 
                max="5.0" 
                step="0.1" 
                value={params.branchLength} 
                onChange={(e) => handleParamChange('branchLength', parseFloat(e.target.value))} 
              />
            </div>

            <div>
              <div className="slider-row">
                <label>BRANCH ANGLE</label>
                <span>{params.branchAngle}°</span>
              </div>
              <input 
                type="range" 
                min="10" 
                max="75" 
                step="5" 
                value={params.branchAngle} 
                onChange={(e) => handleParamChange('branchAngle', parseInt(e.target.value))} 
              />
            </div>
          </div>
        </details>

        <details open>
          <summary>SECTION C: FOLIAGE (PUFFBALLS)</summary>
          <div className="control-group">
            <div>
              <div className="slider-row">
                <label>PUFFBALL COUNT</label>
                <span>{params.puffballCount}</span>
              </div>
              <input 
                type="range" 
                min="3" 
                max="25" 
                step="1" 
                value={params.puffballCount} 
                onChange={(e) => handleParamChange('puffballCount', parseInt(e.target.value))} 
              />
            </div>

            <div>
              <div className="slider-row">
                <label>PUFFBALL SIZE</label>
                <span>{params.puffballSize.toFixed(1)}m</span>
              </div>
              <input 
                type="range" 
                min="0.5" 
                max="4.0" 
                step="0.1" 
                value={params.puffballSize} 
                onChange={(e) => handleParamChange('puffballSize', parseFloat(e.target.value))} 
              />
            </div>

            <div>
              <div className="slider-row">
                <label>FOLIAGE FLATTENING</label>
                <span>{params.foliageFlattening.toFixed(1)}</span>
              </div>
              <input 
                type="range" 
                min="0.2" 
                max="1.5" 
                step="0.1" 
                value={params.foliageFlattening} 
                onChange={(e) => handleParamChange('foliageFlattening', parseFloat(e.target.value))} 
              />
            </div>

            <div>
              <div className="slider-row">
                <label>LEAF JITTER</label>
                <span>{params.leafJitter.toFixed(2)}</span>
              </div>
              <input 
                type="range" 
                min="0.0" 
                max="0.5" 
                step="0.02" 
                value={params.leafJitter} 
                onChange={(e) => handleParamChange('leafJitter', parseFloat(e.target.value))} 
              />
            </div>

            <div>
              <div className="slider-row">
                <label>SKY HOLES DENSITY</label>
                <span>{params.skyHolesDensity.toFixed(2)}</span>
              </div>
              <input 
                type="range" 
                min="0.1" 
                max="0.9" 
                step="0.05" 
                value={params.skyHolesDensity} 
                onChange={(e) => handleParamChange('skyHolesDensity', parseFloat(e.target.value))} 
              />
            </div>

            <div>
              <div className="slider-row">
                <label>LOD OPTIMIZATION MULTIPLIER</label>
                <span>x{params.lodMultiplier.toFixed(1)}</span>
              </div>
              <input 
                type="range" 
                min="0.5" 
                max="5.0" 
                step="0.5" 
                value={params.lodMultiplier} 
                onChange={(e) => handleParamChange('lodMultiplier', parseFloat(e.target.value))} 
              />
            </div>

            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontFamily: 'monospace', fontSize: '10px', fontWeight: 'bold' }}>
                <input 
                  type="checkbox" 
                  checked={params.enableWind} 
                  onChange={(e) => handleParamChange('enableWind', e.target.checked)} 
                />
                ENABLE WIND SWAY
              </label>
            </div>
          </div>
        </details>

        <details open>
          <summary>SECTION D: LIGHTING & COLOR</summary>
          <div className="control-group">
            <div>
              <div className="slider-row">
                <label>HIGHLIGHT SATURATION</label>
                <span>x{params.highlightSaturation.toFixed(1)}</span>
              </div>
              <input 
                type="range" 
                min="0.5" 
                max="2.0" 
                step="0.1" 
                value={params.highlightSaturation} 
                onChange={(e) => handleParamChange('highlightSaturation', parseFloat(e.target.value))} 
              />
            </div>

            <div>
              <div className="slider-row">
                <label>SHADOW DEPTH</label>
                <span>{params.shadowDepth.toFixed(2)}</span>
              </div>
              <input 
                type="range" 
                min="0.1" 
                max="1.0" 
                step="0.05" 
                value={params.shadowDepth} 
                onChange={(e) => handleParamChange('shadowDepth', parseFloat(e.target.value))} 
              />
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}
