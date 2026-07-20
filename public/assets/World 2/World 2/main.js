import './style.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// --- Debug & On-Screen Status HUD ---
// Create a status panel in the HTML DOM for visual diagnostics
const statusDiv = document.createElement('div');
statusDiv.id = 'status-hud';
statusDiv.style.position = 'fixed';
statusDiv.style.bottom = '20px';
statusDiv.style.left = '20px';
statusDiv.style.zIndex = '9999';
statusDiv.style.background = 'rgba(12, 17, 24, 0.75)';
statusDiv.style.backdropFilter = 'blur(10px)';
statusDiv.style.border = '1px solid rgba(255, 255, 255, 0.1)';
statusDiv.style.borderRadius = '12px';
statusDiv.style.padding = '15px';
statusDiv.style.fontFamily = 'monospace';
statusDiv.style.fontSize = '12px';
statusDiv.style.color = '#e2e8f0';
statusDiv.style.boxShadow = '0 10px 30px rgba(0,0,0,0.5)';
statusDiv.style.pointerEvents = 'none';
statusDiv.innerHTML = `
  <div style="font-weight: bold; margin-bottom: 8px; color: #10b981;">🛰️ SYSTEM DIAGNOSTICS</div>
  <div id="status-fps" style="font-weight: bold; color: #fbbf24; margin-bottom: 8px;">⚡ Frame Rate: Calculating...</div>
  <div id="status-renderer">🖥️ WebGL Renderer: <span style="color: #ef4444;">Inactive</span></div>
  <div id="status-terrain">🏞️ Terrain: <span style="color: #fbbf24;">Loading...</span></div>
  <div id="status-water">💧 Water: <span style="color: #fbbf24;">Loading...</span></div>
  <div id="status-trees">🌲 Trees & Rocks: <span style="color: #fbbf24;">Loading...</span></div>
  <div id="status-camera-pos" style="border-top: 1px solid rgba(255,255,255,0.1); margin-top: 8px; padding-top: 8px; font-size: 10px; color: #94a3b8;">Camera XYZ: 0, 0, 0</div>
  <div id="status-control-mode" style="font-size: 10px; color: #38bdf8;">Mode: Free Fly [Press F to Walk]</div>
`;
document.body.appendChild(statusDiv);

// Render errors directly to screen for easy troubleshooting
window.addEventListener('error', (event) => {
  const errDiv = document.createElement('div');
  errDiv.style.position = 'fixed';
  errDiv.style.top = '20px';
  errDiv.style.right = '20px';
  errDiv.style.backgroundColor = 'rgba(239, 68, 68, 0.95)';
  errDiv.style.color = 'white';
  errDiv.style.padding = '15px 20px';
  errDiv.style.borderRadius = '10px';
  errDiv.style.zIndex = '10000';
  errDiv.style.fontFamily = 'monospace';
  errDiv.style.fontSize = '12px';
  errDiv.style.boxShadow = '0 10px 30px rgba(0,0,0,0.5)';
  errDiv.style.maxWidth = '400px';
  errDiv.style.whiteSpace = 'pre-wrap';
  errDiv.innerText = `⚠️ Runtime Error:\n${event.message}\nAt: ${event.filename}:${event.lineno}`;
  document.body.appendChild(errDiv);
});

// Update status helper
function setStatus(id, text, color) {
  const el = document.getElementById(`status-${id}`);
  if (el) {
    el.innerHTML = `${el.innerHTML.split(':')[0]}: <span style="color: ${color};">${text}</span>`;
  }
}

// --- Application Config & State ---
const state = {
  zoom: 55, 
  targetZoom: 55,
  moveSpeed: 2.5,
  keys: { w: false, a: false, s: false, d: false, space: false, shift: false },
  mouse: { x: 0, y: 0, isDown: false },
  cameraRotation: { yaw: 0, pitch: -0.3 },
  isFirstPerson: false // Toggleable walking mode
};

// FPS Counter state
let lastFpsTime = performance.now();
let frameCount = 0;
let currentFps = 0;

// --- Scene Initialization ---
const canvas = document.getElementById('canvas');
const scene = new THREE.Scene();

const bgColor = new THREE.Color(0xfad3b2); // Warm peach sunset background
scene.background = bgColor;
// Removed scene fog for crystal clear view

// --- Camera ---
const camera = new THREE.PerspectiveCamera(state.zoom, window.innerWidth / window.innerHeight, 0.1, 20000);
camera.position.set(0, 300, 800); // Start closer to the ground to see the forest and river

// --- Renderer ---
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
setStatus('renderer', 'Active', '#10b981');

// --- Lighting ---
const hemiLight = new THREE.HemisphereLight(0xfff9e6, 0x2d3b25, 0.95); // Warm cream sky light, soft green bounce
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xffecd2, 1.8); // Golden sun rays
sunLight.position.set(400, 800, 300);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 2048;
sunLight.shadow.mapSize.height = 2048;
sunLight.shadow.camera.near = 0.5;
sunLight.shadow.camera.far = 2500;
const d = 1000;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
scene.add(sunLight);

// --- Visual Sky Dome ---
const skyVertexShader = `
  varying vec3 vWorldPosition;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const skyFragmentShader = `
  varying vec3 vWorldPosition;
  void main() {
    float h = normalize(vWorldPosition).y;
    // Interpolate between a warm peach horizon and a clean soft cream sky
    vec3 horizonColor = vec3(0.98, 0.75, 0.55); // Peach (fad3b2)
    vec3 skyColor = vec3(0.99, 0.96, 0.90);     // Cream (fef5e7)
    vec3 col = mix(horizonColor, skyColor, clamp(h, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
  }
`;

const skyGeom = new THREE.SphereGeometry(8000, 32, 15);
const skyMat = new THREE.ShaderMaterial({
  vertexShader: skyVertexShader,
  fragmentShader: skyFragmentShader,
  side: THREE.BackSide
});
const skyMesh = new THREE.Mesh(skyGeom, skyMat);
scene.add(skyMesh);

// --- Visual Sun ---
const sunGeom = new THREE.SphereGeometry(150, 32, 32);
const sunMat = new THREE.MeshBasicMaterial({ color: 0xfffbd3 });
const sunMesh = new THREE.Mesh(sunGeom, sunMat);
sunMesh.position.set(1200, 1500, 800);
scene.add(sunMesh);

// --- Textures Loading ---
const textureLoader = new THREE.TextureLoader();

const textures = {
  birchTrunk: textureLoader.load('/textures/birch_trunk.webp'),
  birchLeaves: textureLoader.load('/textures/birch_leaves_alpha.webp'),
  pineTrunk: textureLoader.load('/textures/pine_trunk.webp'),
  pineLeaves: textureLoader.load('/textures/pine_leaves_alpha.webp'),
  rockDetail: textureLoader.load('/textures/rock_detail.webp'),
  waterFoam: textureLoader.load('/textures/water_foam_noise.webp'),
  grassAlpha: textureLoader.load('/textures/grass_alpha.webp'),
  terrainMask: textureLoader.load('/textures/terrain_mask.webp'),
  cloudNoise: textureLoader.load('/textures/cloud_noise.webp')
};

Object.values(textures).forEach(t => {
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
});
textures.birchTrunk.repeat.set(2, 5);
textures.pineTrunk.repeat.set(2, 5);

// --- Material Definitions ---
const materials = {
  birchTrunk: new THREE.MeshStandardMaterial({
    map: textures.birchTrunk,
    color: 0xfffbf7,
    roughness: 0.9
  }),
  birchLeavesYellow: new THREE.MeshStandardMaterial({
    color: 0xffa966, // Warm Ghibli orange/yellow leaves
    alphaMap: textures.birchLeaves,
    transparent: true,
    alphaTest: 0.5,
    side: THREE.DoubleSide
  }),
  birchLeavesGreen: new THREE.MeshStandardMaterial({
    color: 0x386641, // Stylized Ghibli green leaves
    alphaMap: textures.birchLeaves,
    transparent: true,
    alphaTest: 0.5,
    side: THREE.DoubleSide
  }),
  pineTrunk: new THREE.MeshStandardMaterial({
    map: textures.pineTrunk,
    color: 0x7a5c43,
    roughness: 0.9
  }),
  pineLeaves: new THREE.MeshStandardMaterial({
    color: 0x1b4332, // Dark forest pine needles
    alphaMap: textures.pineLeaves,
    transparent: true,
    alphaTest: 0.5,
    side: THREE.DoubleSide
  }),
  rocks: new THREE.MeshStandardMaterial({
    map: textures.rockDetail,
    color: 0x8c8f86,
    roughness: 0.85
  }),
  terrain: (() => {
    const mat = new THREE.MeshStandardMaterial({
      roughness: 0.95,
      metalness: 0.0,
      vertexColors: true
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.grassColor = { value: new THREE.Color(0x386641) }; // Vibrant forest green
      shader.uniforms.beachColor = { value: new THREE.Color(0xd5bdaf) }; // Warm beach sand
      
      shader.fragmentShader = `
        uniform vec3 grassColor;
        uniform vec3 beachColor;
      ` + shader.fragmentShader;
      
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #ifdef USE_COLOR
          // Blend grass and beach sand based on vertex color red channel mask
          diffuseColor.rgb *= mix(beachColor, grassColor, smoothstep(0.15, 0.85, vColor.r));
        #endif
        `
      );
    };
    return mat;
  })(),
  water: new THREE.MeshStandardMaterial({
    color: 0x48cae4, // Vibrant Ghibli turquoise river water
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.7,
    map: textures.waterFoam,
    side: THREE.DoubleSide,
    emissive: 0x0077b6, // Light ambient glow in shaded parts
    emissiveIntensity: 0.4
  }),
  grass: new THREE.MeshStandardMaterial({
    map: textures.grassAlpha, // Grayscale cutout texture used as diffuse map to show detailed blades
    alphaMap: textures.grassAlpha, // Uses details for cutouts
    color: 0x76c893, // Vibrant green tint
    transparent: true,
    alphaTest: 0.55,
    side: THREE.DoubleSide
  })
};

// --- Visual Clouds ---
const cloudGeom = new THREE.PlaneGeometry(16000, 16000);
const cloudMat = new THREE.MeshBasicMaterial({
  map: textures.cloudNoise,
  transparent: true,
  opacity: 0.25,
  side: THREE.DoubleSide
});
const cloudMesh = new THREE.Mesh(cloudGeom, cloudMat);
cloudMesh.rotation.x = -Math.PI / 2;
cloudMesh.position.set(0, 1200, 0);
scene.add(cloudMesh);

// --- Asset Loader (GLTF) ---
const loader = new GLTFLoader();
const raycaster = new THREE.Raycaster();
const downDir = new THREE.Vector3(0, -1, 0);

// Load Terrain first, then load the others inside its success callback
// Generate Procedural Low-Poly Terrain Mesh
const terrainGeom = new THREE.PlaneGeometry(8000, 8000, 180, 180);
terrainGeom.rotateX(-Math.PI / 2); // Rotate flat on XZ plane

function calculateProceduralHeight(x, z) {
  // Winding river channel path
  const riverX = Math.sin(z * 0.0015) * 500 + Math.cos(z * 0.0007) * 300;
  const distToRiver = Math.abs(x - riverX);
  
  // Continent slope (high on left, slopes down to the right)
  let base = - (x / 2500) * 150; 
  
  // 3 distinct island peaks on the right side of the river
  const island1 = Math.exp(- (Math.pow(x - 1800, 2) + Math.pow(z - 1000, 2)) / 500000) * 200;
  const island2 = Math.exp(- (Math.pow(x - 2200, 2) + Math.pow(z + 1500, 2)) / 400000) * 170;
  const island3 = Math.exp(- (Math.pow(x - 1400, 2) + Math.pow(z + 200, 2)) / 300000) * 140;
  
  // Layered rolling hills
  const f1 = 0.001;
  const hills = Math.sin(x * f1) * Math.cos(z * f1) * 110 + Math.sin(z * f1 * 1.8) * 60;
  
  let height = 75 + base + hills + island1 + island2 + island3;
  
  // Carve out a winding river channel (drops below water Y = 69.5)
  const riverDepth = Math.max(0, 1.0 - (distToRiver / 450)); 
  height = height - riverDepth * 180;
  
  // Add Ghibli low-poly ripples
  const f2 = 0.006;
  const ripples = Math.sin(x * f2) * Math.sin(z * f2) * 12;
  height += ripples;
  
  return height;
}

const posAttr = terrainGeom.attributes.position;
const colors = [];

for (let i = 0; i < posAttr.count; i++) {
  const vx = posAttr.getX(i);
  const vz = posAttr.getZ(i);
  
  const height = calculateProceduralHeight(vx, vz);
  posAttr.setY(i, height); // Displace height
  
  // Grass vs Beach Sand vertex color mask
  const isBeach = height < 82 ? (height - 69.5) / 12.5 : 1.0;
  const clampBeach = Math.max(0, Math.min(1.0, isBeach));
  colors.push(clampBeach, 0, 0);
}

terrainGeom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
terrainGeom.computeVertexNormals();

const terrainMesh = new THREE.Mesh(terrainGeom, materials.terrain);
terrainMesh.receiveShadow = true;
terrainMesh.castShadow = true;
scene.add(terrainMesh);
terrainMesh.updateMatrixWorld(true);
setStatus('terrain', 'Generated ✅', '#10b981');

// Trigger loading of subsequent assets immediately using our procedural terrain mesh
loadWater();
loadTreesAndRocks(terrainMesh);

// Function to load Water
function loadWater() {
  loader.load(
    '/models/water.glb',
    (gltf) => {
      gltf.scene.traverse((child) => {
        if (child.isMesh) {
          child.material = materials.water;
          child.receiveShadow = true;
          
          // Scale up by 4500 so the water sheet spans the entire procedural valley
          child.scale.set(4500, 4500, 4500);
          child.position.set(0, 69.5, 0);
          child.rotation.set(0, 0, 0);
        }
      });
      gltf.scene.updateMatrixWorld(true);
      scene.add(gltf.scene);
      setStatus('water', 'Loaded ✅', '#10b981');
    },
    undefined,
    (err) => {
      console.error(err);
      setStatus('water', 'Error ❌', '#ef4444');
    }
  );
}


// Function to load Trees & Rocks and scatter them procedurally using Raycasting
function loadTreesAndRocks(terrainMesh) {
  loader.load(
    '/models/trees_and_rocks.glb',
    (gltf) => {
      const meshes = {};
      
      gltf.scene.traverse((child) => {
        if (child.isMesh) {
          const name = child.name;
          
          // Assign Ghibli materials
          if (name.includes('Birch') && name.includes('Branch')) {
            child.material = materials.birchTrunk;
          } else if (name.includes('Birch') && name.includes('Leaves')) {
            // Randomly mix yellow/orange and green leaves across birch trees
            child.material = Math.random() > 0.45 ? materials.birchLeavesYellow : materials.birchLeavesGreen;
          } else if (name.includes('Pine') && name.includes('Branch')) {
            child.material = materials.pineTrunk;
          } else if (name.includes('Pine') && name.includes('Leaves')) {
            child.material = materials.pineLeaves;
          } else if (name.includes('Rock') || name.includes('Boulder')) {
            child.material = materials.rocks;
          }
          child.castShadow = true;
          child.receiveShadow = true;
          
          meshes[name] = child;
        }
      });

      const createTreeAsset = (branchName, leavesName) => {
        const group = new THREE.Group();
        if (meshes[branchName]) group.add(meshes[branchName].clone());
        if (meshes[leavesName]) group.add(meshes[leavesName].clone());
        return group;
      };

      const assetTypes = [];
      
      // Birch tree setups
      if (meshes['IL3DN_Tree_Birch_01_Branch_LOD1'] && meshes['IL3DN_Tree_Birch_01_Leaves_LOD1']) {
        assetTypes.push(createTreeAsset('IL3DN_Tree_Birch_01_Branch_LOD1', 'IL3DN_Tree_Birch_01_Leaves_LOD1'));
      }
      if (meshes['IL3DN_Tree_Birch_02_Branch_LOD1'] && meshes['IL3DN_Tree_Birch_02_Leaves_LOD1']) {
        assetTypes.push(createTreeAsset('IL3DN_Tree_Birch_02_Branch_LOD1', 'IL3DN_Tree_Birch_02_Leaves_LOD1'));
      }
      if (meshes['IL3DN_Tree_Birch_03_Branch_LOD1'] && meshes['IL3DN_Tree_Birch_03_Leaves_LOD1']) {
        assetTypes.push(createTreeAsset('IL3DN_Tree_Birch_03_Branch_LOD1', 'IL3DN_Tree_Birch_03_Leaves_LOD1'));
      }
      
      // Pine tree setups
      if (meshes['IL3DN_Tree_Pine_01_Branch_LOD0'] && meshes['IL3DN_Tree_Pine_01_Leaves']) {
        assetTypes.push(createTreeAsset('IL3DN_Tree_Pine_01_Branch_LOD0', 'IL3DN_Tree_Pine_01_Leaves'));
      }
      if (meshes['IL3DN_Tree_Pine_02_Branch_LOD0'] && meshes['IL3DN_Tree_Pine_02_Leaves']) {
        assetTypes.push(createTreeAsset('IL3DN_Tree_Pine_02_Branch_LOD0', 'IL3DN_Tree_Pine_02_Leaves'));
      }
      if (meshes['IL3DN_Tree_Pine_03_Branch_LOD0'] && meshes['IL3DN_Tree_Pine_03_Leaves']) {
        assetTypes.push(createTreeAsset('IL3DN_Tree_Pine_03_Branch_LOD0', 'IL3DN_Tree_Pine_03_Leaves'));
      }
      
      // Rock boulders
      if (meshes['IL3DN_Rock_Boulder_01']) assetTypes.push(meshes['IL3DN_Rock_Boulder_01']);
      if (meshes['IL3DN_Rock_Boulder_02']) assetTypes.push(meshes['IL3DN_Rock_Boulder_02']);
      if (meshes['IL3DN_Rock_Boulder_03']) assetTypes.push(meshes['IL3DN_Rock_Boulder_03']);
      
      // Flowers
      if (meshes['IL3DN_Plant_Flower_01']) assetTypes.push(meshes['IL3DN_Plant_Flower_01']);
      if (meshes['IL3DN_Plant_Flower_02']) assetTypes.push(meshes['IL3DN_Plant_Flower_02']);
      if (meshes['IL3DN_Plant_Flower_03']) assetTypes.push(meshes['IL3DN_Plant_Flower_03']);

      if (assetTypes.length > 0 && terrainMesh) {
        const count = 900; // Lush covering
        for (let i = 0; i < count; i++) {
          const randomAsset = assetTypes[Math.floor(Math.random() * assetTypes.length)];
          const clone = randomAsset.clone();
          
          // Scatter across the active 7000x7000 map area
          const x = (Math.random() - 0.5) * 7000;
          const z = (Math.random() - 0.5) * 7000;
          
          // Downward raycasting to align to the procedural height map
          raycaster.set(new THREE.Vector3(x, 2000, z), downDir);
          const intersects = raycaster.intersectObject(terrainMesh);
          if (intersects.length > 0) {
            const y = intersects[0].point.y;
            
            const isTree = clone.isGroup;
            const isFlower = clone.name.includes('Plant');
            
            // Keep heavy assets out of deep water beds
            if (y < 70 && (isTree || clone.name.includes('Rock'))) continue;
            
            clone.position.set(x, y, z);
            clone.rotation.y = Math.random() * Math.PI * 2;
            
            let scale = 1.0;
            if (isTree) {
              scale = 12 + Math.random() * 10;
            } else if (isFlower) {
              scale = 3 + Math.random() * 4;
            } else {
              scale = 8 + Math.random() * 12;
            }
            
            clone.scale.set(scale, scale, scale);
            scene.add(clone);
          }
        }
      }
      setStatus('trees', 'Loaded ✅', '#10b981');
    },
    undefined,
    (err) => {
      console.error(err);
      setStatus('trees', 'Error ❌', '#ef4444');
    }
  );
}

// --- Controls Setup (WASD + Mouse Drag + Scroll Zoom) ---

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'w' || key === 'arrowup') state.keys.w = true;
  if (key === 'a' || key === 'arrowleft') state.keys.a = true;
  if (key === 's' || key === 'arrowdown') state.keys.s = true;
  if (key === 'd' || key === 'arrowright') state.keys.d = true;
  if (e.code === 'Space') state.keys.space = true;
  if (e.key === 'Shift') state.keys.shift = true;
  
  if (key === 'f') {
    state.isFirstPerson = !state.isFirstPerson;
    const modeEl = document.getElementById('status-control-mode');
    if (modeEl) {
      modeEl.innerText = state.isFirstPerson 
        ? "Mode: 1st-Person Walk [Press F to Fly]" 
        : "Mode: Free Fly [Press F to Walk]";
    }
  }
});

window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'w' || key === 'arrowup') state.keys.w = false;
  if (key === 'a' || key === 'arrowleft') state.keys.a = false;
  if (key === 's' || key === 'arrowdown') state.keys.s = false;
  if (key === 'd' || key === 'arrowright') state.keys.d = false;
  if (e.code === 'Space') state.keys.space = false;
  if (e.key === 'Shift') state.keys.shift = false;
});

window.addEventListener('mousedown', (e) => {
  if (e.button === 0) { 
    state.mouse.isDown = true;
    state.mouse.x = e.clientX;
    state.mouse.y = e.clientY;
  }
});

window.addEventListener('mousemove', (e) => {
  if (state.mouse.isDown) {
    const deltaX = e.clientX - state.mouse.x;
    const deltaY = e.clientY - state.mouse.y;

    state.cameraRotation.yaw -= deltaX * 0.0025;
    state.cameraRotation.pitch -= deltaY * 0.0025;
    state.cameraRotation.pitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, state.cameraRotation.pitch));

    state.mouse.x = e.clientX;
    state.mouse.y = e.clientY;
  }
});

window.addEventListener('mouseup', () => {
  state.mouse.isDown = false;
});

window.addEventListener('wheel', (e) => {
  // Translate camera along look direction (Zoom)
  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  // Scroll down = zoom out (move back), Scroll up = zoom in (move forward)
  // Higher speed multiplier (10.0) allows 1000% zoom out power
  const zoomAmount = -e.deltaY * 10.0;
  camera.position.addScaledVector(dir, zoomAmount);
  
  // Clamp boundaries to prevent going below ground or past far plane
  camera.position.y = Math.max(10, Math.min(8000, camera.position.y));
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && e.target === document.body) {
    e.preventDefault();
  }
});

// --- Handle Resize ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Game Loop ---
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const delta = clock.getDelta();
  
  // Real-time FPS Calculation
  const now = performance.now();
  frameCount++;
  if (now - lastFpsTime >= 1000) {
    currentFps = Math.round((frameCount * 1000) / (now - lastFpsTime));
    frameCount = 0;
    lastFpsTime = now;
    const fpsEl = document.getElementById('status-fps');
    if (fpsEl) {
      fpsEl.innerHTML = `⚡ Frame Rate: <span style="color: #10b981;">${currentFps} FPS</span>`;
    }
  }

  // 1. Smooth Camera Zoom (FOV)
  state.zoom += (state.targetZoom - state.zoom) * 0.1;
  camera.fov = state.zoom;
  camera.updateProjectionMatrix();

  // 2. Camera Direction Vectors
  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const up = new THREE.Vector3(0, 1, 0);

  dir.y = 0;
  dir.normalize();
  right.y = 0;
  right.normalize();

  // 3. Movement speed & directions
  const moveDirection = new THREE.Vector3();
  if (state.keys.w) moveDirection.add(dir);
  if (state.keys.s) moveDirection.sub(dir);
  if (state.keys.a) moveDirection.sub(right);
  if (state.keys.d) moveDirection.add(right);
  
  // Fly controls only active in Free Fly mode
  if (!state.isFirstPerson) {
    if (state.keys.space) moveDirection.add(up);
    if (state.keys.shift) moveDirection.sub(up);
  }

  moveDirection.normalize();
  
  // Speed multiplier: slightly slower in first-person walking mode for realism
  const currentSpeed = state.isFirstPerson ? state.moveSpeed * 0.6 : state.moveSpeed;
  camera.position.addScaledVector(moveDirection, currentSpeed * 60 * delta);

  // First-Person Height snapping and boundary clamping
  if (state.isFirstPerson && terrainMesh) {
    // Raycast straight down from the camera's XZ location to snap height to terrain surface
    raycaster.set(new THREE.Vector3(camera.position.x, 2000, camera.position.z), downDir);
    const intersects = raycaster.intersectObject(terrainMesh);
    if (intersects.length > 0) {
      const terrainY = intersects[0].point.y;
      // Float 20 units (character eyes height) above the ground
      const targetY = Math.max(70, terrainY + 20); // Maintain at least water level height if swimming
      camera.position.y += (targetY - camera.position.y) * 0.2; // Smooth snap interpolation
    } else {
      camera.position.y = 70; // Fallback to water level
    }
  } else {
    // Normal Fly Mode height limits
    camera.position.y = Math.max(70, camera.position.y);
  }

  // Clamp camera distance from origin (stay inside sky dome radius 8000)
  const dist = camera.position.length();
  if (dist > 7500) {
    camera.position.setLength(7500);
  }

  // 4. Smooth Rotation
  const targetRotation = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(state.cameraRotation.pitch, state.cameraRotation.yaw, 0, 'YXZ')
  );
  camera.quaternion.slerp(targetRotation, 0.25);

  // 5. Foam & Cloud animations
  if (textures.waterFoam) {
    textures.waterFoam.offset.x += 0.02 * delta;
    textures.waterFoam.offset.y += 0.01 * delta;
  }
  if (textures.cloudNoise) {
    textures.cloudNoise.offset.x += 0.005 * delta;
    textures.cloudNoise.offset.y += 0.003 * delta;
  }

  // 6. Update Camera Position display in HUD
  const camPosEl = document.getElementById('status-camera-pos');
  if (camPosEl) {
    camPosEl.innerText = `Camera XYZ: ${Math.round(camera.position.x)}, ${Math.round(camera.position.y)}, ${Math.round(camera.position.z)}`;
  }

  renderer.render(scene, camera);
}

animate();
