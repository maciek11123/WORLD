/**
 * procedural-grass.js - Optimized Ghibli/BotW Procedural Grass System
 * Features:
 * - Concentric Ripple Wind waves & Noise Wind
 * - Distance-based LOD (Level-of-Detail) scaling/culling
 * - Distance-based Width & Height compensation (prevents aliasing, maintains lushness)
 * - Drifting cinematic cloud shadows
 * - Toon/Cell-shaded flat gradient steps
 * - Dual-mesh clumping via pseudo-2D noise
 */
import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';

// Simple smooth 2D pseudo-random noise for clumping
function simpleNoise2D(x, z) {
    return Math.sin(x * 0.12) * Math.cos(z * 0.12) + Math.sin(x * 0.05 + 1.2) * Math.cos(z * 0.05 + 0.8) * 0.5;
}

export function createGrassGeometry(width, height, bladeCurve) {
    // 1 segment horizontal, 2 segments vertical curves beautifully and is 33% faster than 3 segments
    const geo = new THREE.PlaneGeometry(width, height, 1, 2);
    geo.translate(0, height / 2, 0); // Move origin to bottom center of blade
    
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const ratio = y / height;
        const x = pos.getX(i);
        
        // Taper to a sharp point at the top
        pos.setX(i, x * (1.0 - ratio));
        
        // Curved face shape (V-shape cross section) for volume
        const curve = Math.sin(Math.PI * (x / width)) * width * 0.5;
        pos.setZ(i, curve * (1.0 - ratio));
    }
    geo.computeVertexNormals();
    
    // Override vertex normals to point mostly upwards for soft toon lighting
    const normals = geo.attributes.normal;
    for (let i = 0; i < normals.count; i++) {
        normals.setXYZ(i, pos.getX(i) * 0.5, 1.0, 0.0);
    }
    normals.needsUpdate = true;
    return geo;
}

export function createGrassMaterial(grassUniforms, gradientMap) {
    const mat = new THREE.MeshToonMaterial({
        side: THREE.DoubleSide,
        gradientMap: gradientMap,
        shadowSide: THREE.DoubleSide
    });
    
    mat.onBeforeCompile = (shader) => {
        // Bind uniforms from settings
        shader.uniforms.uTime = grassUniforms.uTime;
        shader.uniforms.windStrength = grassUniforms.windStrength;
        shader.uniforms.windSpeed = grassUniforms.windSpeed;
        shader.uniforms.windTurbulence = grassUniforms.windTurbulence;
        shader.uniforms.bladeCurve = grassUniforms.bladeCurve;
        
        shader.uniforms.colorBase = grassUniforms.colorBase;
        shader.uniforms.colorTip = grassUniforms.colorTip;
        shader.uniforms.colorBasePatch = grassUniforms.colorBasePatch;
        shader.uniforms.colorTipPatch = grassUniforms.colorTipPatch;
        shader.uniforms.colorNoiseScale = grassUniforms.colorNoiseScale;
        shader.uniforms.grassHeight = grassUniforms.grassHeight;
        
        // Optimized feature uniforms
        shader.uniforms.lodEnabled = grassUniforms.lodEnabled || { value: 1.0 };
        shader.uniforms.widthCompEnabled = grassUniforms.widthCompEnabled || { value: 1.0 };
        shader.uniforms.cloudShadowsEnabled = grassUniforms.cloudShadowsEnabled || { value: 1.0 };
        shader.uniforms.windHighlightEnabled = grassUniforms.windHighlightEnabled || { value: 1.0 };
        shader.uniforms.toonShadingEnabled = grassUniforms.toonShadingEnabled || { value: 1.0 };
        shader.uniforms.rippleWindEnabled = grassUniforms.rippleWindEnabled || { value: 0.0 };
        shader.uniforms.maxRadius = grassUniforms.maxRadius || { value: 150.0 };
        
        // Vertex Shader Modifications
        shader.vertexShader = `
          uniform float uTime;
          uniform float windStrength;
          uniform float windSpeed;
          uniform float windTurbulence;
          uniform float bladeCurve;
          uniform float grassHeight;
          uniform float colorNoiseScale;
          
          uniform float lodEnabled;
          uniform float widthCompEnabled;
          uniform float maxRadius;
          uniform float rippleWindEnabled;
          
          varying float vRatio;
          varying float vColorMix;
          varying vec4 vWorldPos;
          varying float vWindForce;
        ` + shader.vertexShader;
        
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          vec3 transformed = vec3( position );
          vRatio = position.y / grassHeight;
          
          // Calculate wind based on world position
          vec4 worldPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vWorldPos = worldPos;
          
          // Color variation noise
          float cx = worldPos.x * colorNoiseScale;
          float cz = worldPos.z * colorNoiseScale;
          float colorNoise = sin(cx) * cos(cz) + sin(cx * 2.1 + 1.5) * cos(cz * 2.3 + 0.5) * 0.5;
          vColorMix = smoothstep(-1.0, 1.0, colorNoise);
          
          float bend = 0.0;
          vec2 bendDir = vec2(1.0, 0.5);
          
          if (rippleWindEnabled > 0.5) {
            float d = length(worldPos.xz);
            float wave = sin((d * 0.35) - (uTime * windSpeed * 2.2)) * 0.5 + 0.5;
            bendDir = normalize(worldPos.xz + vec2(0.0001));
            bend = pow(vRatio, 1.5) * windStrength * wave * 0.8;
            vWindForce = bend;
          } else {
            float fx = 0.5;
            float fz = 0.5;
            float windNoise = sin((worldPos.x * fx) + (worldPos.z * fz) + (uTime * windSpeed));
            float turb = sin((worldPos.x * 2.0) + (worldPos.z * 2.0) + (uTime * windSpeed * 2.0)) * windTurbulence;
            windNoise += turb;
            bend = pow(vRatio, 1.5) * windStrength * windNoise;
            vWindForce = bend;
          }
          
          // Natural blade curve
          float natCurve = pow(vRatio, 2.0) * bladeCurve;
          
          // Distance optimizations (LOD)
          float dist = distance(worldPos.xyz, cameraPosition);
          float distScale = 1.0;
          if (lodEnabled > 0.5) {
            float startFade = maxRadius * 0.6;
            float endFade = maxRadius * 0.95;
            distScale = 1.0 - smoothstep(startFade, endFade, dist);
          }
          
          // Width & height compensation to prevent aliasing
          float widthMult = 1.0;
          float heightMult = 1.0;
          if (widthCompEnabled > 0.5) {
            widthMult = min(1.0 + (dist * 0.15), 10.0);
            heightMult = min(1.0 + (dist * 0.04), 3.0);
          }
          
          transformed.x *= widthMult * distScale;
          transformed.z *= widthMult * distScale;
          transformed.y *= heightMult * distScale;
          
          if (rippleWindEnabled > 0.5) {
            transformed.x += bendDir.x * bend + natCurve * 0.5;
            transformed.z += bendDir.y * bend + natCurve * 0.5;
          } else {
            transformed.x += bend + natCurve;
            transformed.z += bend * 0.5 + natCurve * 0.5;
          }
          `
        );
        
        // Fragment Shader Modifications
        shader.fragmentShader = `
          uniform vec3 colorBase;
          uniform vec3 colorTip;
          uniform vec3 colorBasePatch;
          uniform vec3 colorTipPatch;
          uniform float uTime;
          
          uniform float cloudShadowsEnabled;
          uniform float windHighlightEnabled;
          uniform float toonShadingEnabled;
          
          varying float vRatio;
          varying float vColorMix;
          varying vec4 vWorldPos;
          varying float vWindForce;
        ` + shader.fragmentShader;
        
        shader.fragmentShader = shader.fragmentShader.replace(
          'vec4 diffuseColor = vec4( diffuse, opacity );',
          `
          vec3 mixedBase = mix(colorBase, colorBasePatch, vColorMix);
          vec3 mixedTip = mix(colorTip, colorTipPatch, vColorMix);
          
          float mixFactor = smoothstep(0.1, 0.9, vRatio);
          vec3 mixedColor = mix(mixedBase, mixedTip, mixFactor);
          
          // Wind wave highlights
          if (windHighlightEnabled > 0.5 && vWindForce > 0.0) {
            float waveHighlight = max(0.0, vWindForce * 0.35) * smoothstep(0.4, 1.0, vRatio);
            mixedColor += vec3(0.12, 0.22, 0.08) * waveHighlight;
          }
          
          // Drifting cinematic clouds shadow
          if (cloudShadowsEnabled > 0.5) {
            float cloudTime = uTime * 0.12;
            float cloudNoise = sin(vWorldPos.x * 0.04 + cloudTime) * cos(vWorldPos.z * 0.04 + cloudTime * 0.7) +
                               sin(vWorldPos.x * 0.09 - cloudTime * 0.5) * cos(vWorldPos.z * 0.07 + cloudTime * 0.4) * 0.4;
            float shadowFactor = smoothstep(-0.4, 0.6, cloudNoise);
            mixedColor *= mix(0.68, 1.0, shadowFactor);
          }
          
          // Toon steps
          if (toonShadingEnabled > 0.5) {
            float steps = floor(vRatio * 4.0) / 4.0;
            mixedColor = mix(mixedColor, mixedColor * (0.85 + steps * 0.15), 0.35);
          }
          
          vec4 diffuseColor = vec4( mixedColor, opacity );
          `
        );
    };
    return mat;
}

export function updateGrass(instGrass, playerX, playerZ, grassRadius, grassCount, currentFrame, terrainHeightJS, getPathStrength, isFiller = false, settings = {}) {
    const dummy = new THREE.Object3D();
    const noiseScale = settings.noiseScale || 0.15;
    const noiseThreshold = settings.noiseThreshold !== undefined ? settings.noiseThreshold : 0.0;
    const fillerSpread = settings.fillerSpread !== undefined ? settings.fillerSpread : 0.08;
    const fillEmptySpaces = settings.fillEmptySpaces !== undefined ? settings.fillEmptySpaces : true;
    
    // Update 1/10th of instances per frame
    for (let i = currentFrame % 10; i < grassCount; i += 10) {
        instGrass.getMatrixAt(i, dummy.matrix);
        dummy.position.setFromMatrixPosition(dummy.matrix);
        
        const dx = dummy.position.x - playerX;
        const dz = dummy.position.z - playerZ;
        
        if (Math.abs(dx) > grassRadius || Math.abs(dz) > grassRadius || dummy.position.y < -500) {
            const r = grassRadius * Math.sqrt(Math.random());
            const theta = Math.random() * Math.PI * 2;
            const nx = playerX + r * Math.cos(theta);
            const nz = playerZ + r * Math.sin(theta);
            
            const h = terrainHeightJS(nx, nz);
            
            // Check terrain valid bounds
            if (h > 4.2 && h < 85.0 && getPathStrength(nx, nz) < 0.1) {
                // Apply clumping noise filter
                const noiseVal = simpleNoise2D(nx * noiseScale, nz * noiseScale);
                let valid = false;
                
                if (isFiller) {
                    if (fillEmptySpaces && noiseVal <= noiseThreshold + fillerSpread) {
                        valid = true;
                    }
                } else {
                    if (noiseVal > noiseThreshold) {
                        valid = true;
                    }
                }
                
                if (valid) {
                    dummy.position.set(nx, h - 0.05, nz);
                    dummy.rotation.set(0, Math.random() * Math.PI, 0);
                    
                    const scaleWidth = (isFiller ? 0.6 : 0.7) + Math.random() * 0.6;
                    const scaleHeight = (isFiller ? 0.5 : 0.6) + Math.random() * 0.8;
                    dummy.scale.set(scaleWidth, scaleHeight, scaleWidth);
                } else {
                    dummy.position.set(playerX + (Math.random() - 0.5) * grassRadius, -999.0, playerZ + (Math.random() - 0.5) * grassRadius);
                    dummy.scale.set(0, 0, 0);
                }
            } else {
                dummy.position.set(playerX + (Math.random() - 0.5) * grassRadius, -999.0, playerZ + (Math.random() - 0.5) * grassRadius);
                dummy.scale.set(0, 0, 0);
            }
            dummy.updateMatrix();
            instGrass.setMatrixAt(i, dummy.matrix);
        }
    }
}

export function prewarmGrass(instGrass, playerX, playerZ, grassRadius, grassCount, terrainHeightJS, getPathStrength, isFiller = false, settings = {}) {
    const dummy = new THREE.Object3D();
    const noiseScale = settings.noiseScale || 0.15;
    const noiseThreshold = settings.noiseThreshold !== undefined ? settings.noiseThreshold : 0.0;
    const fillerSpread = settings.fillerSpread !== undefined ? settings.fillerSpread : 0.08;
    const fillEmptySpaces = settings.fillEmptySpaces !== undefined ? settings.fillEmptySpaces : true;
    
    for (let i = 0; i < grassCount; i++) {
        const r = grassRadius * Math.sqrt(Math.random());
        const theta = Math.random() * Math.PI * 2;
        const nx = playerX + r * Math.cos(theta);
        const nz = playerZ + r * Math.sin(theta);
        
        const h = terrainHeightJS(nx, nz);
        if (h > 4.2 && h < 85.0 && getPathStrength(nx, nz) < 0.1) {
            const noiseVal = simpleNoise2D(nx * noiseScale, nz * noiseScale);
            let valid = false;
            
            if (isFiller) {
                if (fillEmptySpaces && noiseVal <= noiseThreshold + fillerSpread) {
                    valid = true;
                }
            } else {
                if (noiseVal > noiseThreshold) {
                    valid = true;
                }
            }
            
            if (valid) {
                dummy.position.set(nx, h - 0.05, nz);
                dummy.rotation.set(0, Math.random() * Math.PI, 0);
                
                const scaleWidth = (isFiller ? 0.6 : 0.7) + Math.random() * 0.6;
                const scaleHeight = (isFiller ? 0.5 : 0.6) + Math.random() * 0.8;
                dummy.scale.set(scaleWidth, scaleHeight, scaleWidth);
            } else {
                dummy.position.set(playerX + (Math.random() - 0.5) * grassRadius, -999.0, playerZ + (Math.random() - 0.5) * grassRadius);
                dummy.scale.set(0, 0, 0);
            }
        } else {
            dummy.position.set(playerX + (Math.random() - 0.5) * grassRadius, -999.0, playerZ + (Math.random() - 0.5) * grassRadius);
            dummy.scale.set(0, 0, 0);
        }
        dummy.updateMatrix();
        instGrass.setMatrixAt(i, dummy.matrix);
    }
    instGrass.instanceMatrix.needsUpdate = true;
}

export class GrassMaterial {
    constructor(grassProps) {
        this.grassColorProps = {
            baseColor: "#313f1b",
            tipColor1: "#9bd38d",
            tipColor2: "#1f352a",
        };

        this.uniforms = {
            uTime: { value: 0 },
            uEnableShadows: { value: true },
            uShadowDarkness: { value: 0.5 },
            uGrassLightIntensity: { value: 1 },
            uNoiseScale: { value: 1.5 },
            uPlayerPosition: { value: new THREE.Vector3() },
            baseColor: { value: new THREE.Color(this.grassColorProps.baseColor) },
            tipColor1: { value: new THREE.Color(this.grassColorProps.tipColor1) },
            tipColor2: { value: new THREE.Color(this.grassColorProps.tipColor2) },
            noiseTexture: { value: new THREE.Texture() },
            grassAlphaTexture: { value: new THREE.Texture() },
        };

        if (grassProps) {
            this.mergeUniforms(grassProps);
        }

        this.material = new THREE.MeshLambertMaterial({
            side: THREE.DoubleSide,
            color: 0x229944,
            transparent: true,
            alphaTest: 0.1,
            shadowSide: 1,
        });

        this.setupGrassMaterial(this.material);
    }

    mergeUniforms(newUniforms) {
        if (!newUniforms) return;
        for (const [key, value] of Object.entries(newUniforms)) {
            if (value !== undefined && this.uniforms.hasOwnProperty(key)) {
                this.uniforms[key].value = value;
            }
        }
    }

    updateGrassGraphicsChange(high = true) {
        if (!high) {
            this.uniforms.uEnableShadows.value = false;
        } else {
            this.uniforms.uEnableShadows.value = true;
        }
    }

    update(delta) {
        this.uniforms.uTime.value = delta;
    }

    setupGrassMaterial(material) {
        material.onBeforeCompile = (shader) => {
            shader.uniforms = {
                ...shader.uniforms,
                uTime: this.uniforms.uTime,
                uTipColor1: this.uniforms.tipColor1,
                uTipColor2: this.uniforms.tipColor2,
                uBaseColor: this.uniforms.baseColor,
                uEnableShadows: this.uniforms.uEnableShadows,
                uShadowDarkness: this.uniforms.uShadowDarkness,
                uGrassLightIntensity: this.uniforms.uGrassLightIntensity,
                uNoiseScale: this.uniforms.uNoiseScale,
                uNoiseTexture: this.uniforms.noiseTexture,
                uGrassAlphaTexture: this.uniforms.grassAlphaTexture,
            };

            shader.vertexShader = `
      // FOG
      #include <common>
      #include <fog_pars_vertex>
      // FOG
      #include <shadowmap_pars_vertex>
      uniform sampler2D uNoiseTexture;
      uniform float uNoiseScale;
      uniform float uTime;
      
      varying vec3 vColor;
      varying vec2 vGlobalUV;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPosition;
      varying vec2 vWindColor;
      void main() {
        #include <color_vertex>
        
        // FOG
        #include <begin_vertex>
        #include <project_vertex>
        #include <fog_vertex>
        // FOG
        
        // SHADOW
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        #include <worldpos_vertex>
        #include <shadowmap_vertex>
        // SHADOW

        // wind effect
        vec2 uWindDirection = vec2(1.0,1.0);
        float uWindAmp = 0.1;
        float uWindFreq = 50.;
        float uSpeed = 1.0;
        float uNoiseFactor = 5.50;
        float uNoiseSpeed = 0.001;

        vec2 windDirection = normalize(uWindDirection); // Normalize the wind direction
        vec4 modelPosition = modelMatrix * instanceMatrix * vec4(position, 1.0);

        float terrainSize = 100.;
        vGlobalUV = (terrainSize-vec2(modelPosition.xz))/terrainSize;

        vec4 noise = texture2D(uNoiseTexture,vGlobalUV+uTime*uNoiseSpeed);

        float sinWave = sin(uWindFreq*dot(windDirection, vGlobalUV) + noise.g*uNoiseFactor + uTime * uSpeed) * uWindAmp * (1.-uv.y);

        float xDisp = sinWave;
        float zDisp = sinWave;
        modelPosition.x += xDisp;
        modelPosition.z += zDisp;

        // use perlinNoise to vary the terrainHeight of the grass
        modelPosition.y += exp(texture2D(uNoiseTexture,vGlobalUV * uNoiseScale).r) * 0.5 * (1.-uv.y);

        vec4 viewPosition = viewMatrix * modelPosition;
        vec4 projectedPosition = projectionMatrix * viewPosition;
        gl_Position = projectedPosition;

        // assign varyings
        vUv = vec2(uv.x,1.-uv.y);
        vNormal = normalize(normalMatrix * normal);
        vWindColor = vec2(xDisp,zDisp);
        vViewPosition = mvPosition.xyz;
      }    
      `;

            shader.fragmentShader = `
      #include <alphatest_pars_fragment>
      #include <alphamap_pars_fragment>
      // FOG
      #include <fog_pars_fragment>
      // FOG

      #include <common>
      #include <packing>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      
      uniform float uTime;
      uniform vec3 uBaseColor;
      uniform vec3 uTipColor1;
      uniform vec3 uTipColor2;
      uniform sampler2D uGrassAlphaTexture;
      uniform sampler2D uNoiseTexture;
      uniform float uNoiseScale;
      uniform int uEnableShadows;
      
      uniform float uGrassLightIntensity;
      uniform float uShadowDarkness;
      varying vec3 vColor;
      
      varying vec2 vUv;
      varying vec2 vGlobalUV;
      varying vec3 vNormal;
      varying vec3 vViewPosition;
      varying vec2 vWindColor;
      
      void main() {
        vec4 grassAlpha = texture2D(uGrassAlphaTexture,vUv);

        vec4 grassVariation = texture2D(uNoiseTexture, vGlobalUV * uNoiseScale);
        vec3 tipColor = mix(uTipColor1,uTipColor2,grassVariation.r);
        
        vec4 diffuseColor = vec4( mix(uBaseColor,tipColor,vUv.y), step(0.1,grassAlpha.r) );
        vec3 grassFinalColor = diffuseColor.rgb * uGrassLightIntensity;
        
        // light calculation derived from <lights_fragment_begin>
        vec3 geometryPosition = vViewPosition;
        vec3 geometryNormal = vNormal;
        vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
        vec3 geometryClearcoatNormal;
          IncidentLight directLight;
          float shadow = 0.0;
          float currentShadow = 0.0;
          float NdotL;
          if(uEnableShadows == 1){
            #if ( NUM_DIR_LIGHTS > 0) 
              DirectionalLight directionalLight;
            #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
              DirectionalLightShadow directionalLightShadow;
            #endif
              #pragma unroll_loop_start
              for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
                directionalLight = directionalLights[ i ];
                getDirectionalLightInfo( directionalLight, directLight );
                directionalLightShadow = directionalLightShadows[ i ];
                currentShadow = getShadow( directionalShadowMap[ i ], 
                  directionalLightShadow.shadowMapSize, 
                  directionalLightShadow.shadowBias, 
                  directionalLightShadow.shadowRadius, 
                  vDirectionalShadowCoord[ i ] );
                currentShadow = all( bvec2( directLight.visible, receiveShadow ) ) ? currentShadow : 1.0;
                float weight = clamp( pow( length( vDirectionalShadowCoord[ i ].xy * 2. - 1. ), 4. ), .0, 1. );

                shadow += mix( currentShadow, 1., weight);
              }
              #pragma unroll_loop_end
            #endif
            grassFinalColor = mix(grassFinalColor , grassFinalColor * uShadowDarkness,  1.-shadow) ;
          } else{
            grassFinalColor = grassFinalColor ;
          }
        diffuseColor.rgb = clamp(diffuseColor.rgb*shadow,0.0,1.0);

        #include <alphatest_fragment>
        gl_FragColor = vec4(grassFinalColor ,1.0);

        #include <tonemapping_fragment>
        #include <colorspace_fragment>

        // FOG
        #include <fog_fragment>
        // FOG

      }
      
    `;
        };
    }

    setupTextures(grassAlphaTexture, noiseTexture) {
        this.uniforms.grassAlphaTexture.value = grassAlphaTexture;
        this.uniforms.noiseTexture.value = noiseTexture;
    }
}

export function generateGrass(surfaceMesh, grassGeometry, grassMaterial, grassCount) {
    const sampler = new MeshSurfaceSampler(surfaceMesh)
        .build();

    const grassInstancedMesh = new THREE.InstancedMesh(
        grassGeometry,
        grassMaterial.material,
        grassCount
    );
    grassInstancedMesh.receiveShadow = true;

    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3(1, 1, 1);

    const normal = new THREE.Vector3();
    const yAxis = new THREE.Vector3(0, 1, 0);
    const matrix = new THREE.Matrix4();

    for (let i = 0; i < grassCount; i++) {
        sampler.sample(position, normal);
        quaternion.setFromUnitVectors(yAxis, normal);
        const randomRotation = new THREE.Euler(0, Math.random() * Math.PI * 2, 0);
        const randomQuaternion = new THREE.Quaternion().setFromEuler(randomRotation);
        quaternion.multiply(randomQuaternion);
        matrix.compose(position, quaternion, scale);
        grassInstancedMesh.setMatrixAt(i, matrix);
    }

    return grassInstancedMesh;
}
