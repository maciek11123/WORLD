import React, { useRef, useEffect } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Sky, Environment } from '@react-three/drei';
import Grass from './Grass';
import GhibliParticles from './GhibliParticles';
import { GrassSettings } from '../types';

interface Props {
  settings: GrassSettings;
}

// Custom ground component that dynamically blends with the grass root color patches
function PainterlyGround({ settings }: { settings: GrassSettings }) {
  const materialRef = useRef<THREE.MeshStandardMaterial>(null);
  const shaderRef = useRef<any>(null);

  useEffect(() => {
    if (shaderRef.current) {
      shaderRef.current.uniforms.colorBase.value.set(settings.baseColor);
      shaderRef.current.uniforms.colorBasePatch.value.set(settings.baseColorPatch);
      shaderRef.current.uniforms.colorNoiseScale.value = settings.colorNoiseScale;
      shaderRef.current.uniforms.groundBlendingEnabled.value = settings.groundBlendingEnabled ? 1.0 : 0.0;
    }
  }, [settings.baseColor, settings.baseColorPatch, settings.colorNoiseScale, settings.groundBlendingEnabled]);

  const onBeforeCompile = (shader: any) => {
    shader.uniforms.colorBase = { value: new THREE.Color(settings.baseColor) };
    shader.uniforms.colorBasePatch = { value: new THREE.Color(settings.baseColorPatch) };
    shader.uniforms.colorNoiseScale = { value: settings.colorNoiseScale };
    shader.uniforms.groundBlendingEnabled = { value: settings.groundBlendingEnabled ? 1.0 : 0.0 };
    shaderRef.current = shader;

    shader.vertexShader = `
      varying vec3 vWorldPosition;
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      'void main() {',
      `void main() {
      vWorldPosition = (modelMatrix * vec4( position, 1.0 )).xyz;`
    );

    shader.fragmentShader = `
      uniform vec3 colorBase;
      uniform vec3 colorBasePatch;
      uniform float colorNoiseScale;
      uniform float groundBlendingEnabled;
      varying vec3 vWorldPosition;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      'vec4 diffuseColor = vec4( diffuse, opacity );',
      `
      vec3 finalColor = diffuse;
      if (groundBlendingEnabled > 0.5) {
        float cx = vWorldPosition.x * colorNoiseScale;
        float cz = vWorldPosition.z * colorNoiseScale;
        float colorNoise = sin(cx) * cos(cz) + sin(cx * 2.1 + 1.5) * cos(cz * 2.3 + 0.5) * 0.5;
        float colorMix = smoothstep(-1.0, 1.0, colorNoise);
        finalColor = mix(colorBase, colorBasePatch, colorMix);
      }
      vec4 diffuseColor = vec4( finalColor, opacity );
      `
    );
  };

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[100, 100]} />
      <meshStandardMaterial 
        ref={materialRef} 
        color="#0b3a30" 
        roughness={0.9}
        onBeforeCompile={onBeforeCompile}
      />
    </mesh>
  );
}

// Helper to dynamically scale fog bounds so the scene is never washed out at high altitudes
function DynamicFog({ settings }: { settings: GrassSettings }) {
  const { camera, scene } = useThree();
  useFrame(() => {
    if (scene.fog && (scene.fog as THREE.Fog).isFog) {
      const fog = scene.fog as THREE.Fog;
      const camDist = camera.position.length();
      fog.color.set(settings.fogColor);
      // Keep fog start and end proportional to camera distance so we never get fogged out
      fog.near = Math.max(5, camDist - settings.radius * 0.4);
      fog.far = Math.max(20, camDist + settings.radius * 1.8);
    }
  });
  return null;
}

export default function GrassScene({ settings }: Props) {
  // Compute initial distance fog based on grass radius to hide edge boundary perfectly
  const fogStart = Math.max(2, settings.radius * 0.4);
  const fogEnd = Math.max(10, settings.radius * 1.9);

  return (
    <div className="w-full h-full">
      <Canvas camera={{ position: [0, 4, 12], fov: 60 }}>
        {/* Soft dreamlike sky fog */}
        {settings.fogEnabled && (
          <fog attach="fog" args={[settings.fogColor, fogStart, fogEnd]} />
        )}
        <color attach="background" args={[settings.fogColor]} />
        
        {/* Prevent washing out of colors during high altitude zoom */}
        {settings.fogEnabled && <DynamicFog settings={settings} />}

        <ambientLight intensity={settings.preset === 'custom' ? 0.5 : 0.65} />
        <directionalLight 
          position={[12, 18, 8]} 
          intensity={settings.preset === 'custom' ? 1.0 : 1.35} 
          castShadow 
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <Sky sunPosition={[100, 40, 100]} turbidity={0.15} rayleigh={0.3} />
        <Environment preset="park" />
        
        <Grass settings={settings} />
        
        {/* Seamlessly blended ground */}
        <PainterlyGround settings={settings} />
        
        {/* Floating golden pollen / dandelion spores */}
        {settings.particlesEnabled && (
          <GhibliParticles 
            count={settings.particleCount}
            color={settings.particleColor}
            windSpeed={settings.windSpeed}
            windStrength={settings.windStrength}
            radius={settings.radius}
          />
        )}
        
        <OrbitControls 
          maxPolarAngle={Math.PI / 2 - 0.05} 
          minDistance={1.5} 
          maxDistance={45} 
        />
      </Canvas>
    </div>
  );
}
