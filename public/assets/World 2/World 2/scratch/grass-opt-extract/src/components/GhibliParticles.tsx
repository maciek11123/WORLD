import React, { useRef, useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

interface Props {
  count: number;
  color: string;
  windSpeed: number;
  windStrength: number;
  radius: number;
}

export default function GhibliParticles({ count, color, windSpeed, windStrength, radius }: Props) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const shaderRef = useRef<any>(null);

  // Standard Plane Geometry for cheap visual quads
  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(0.12, 0.12);
    return geo;
  }, []);

  // Position instances randomly initially
  useEffect(() => {
    if (!meshRef.current) return;
    const dummy = new THREE.Object3D();
    
    for (let i = 0; i < count; i++) {
      const r = radius * Math.sqrt(Math.random());
      const theta = Math.random() * 2 * Math.PI;
      const x = r * Math.cos(theta);
      const z = r * Math.sin(theta);
      const y = Math.random() * 6; // height dispersion from 0 to 6 meters

      dummy.position.set(x, y, z);
      dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      dummy.scale.setScalar(0.4 + Math.random() * 1.6);
      dummy.updateMatrix();
      
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [count, radius]);

  useFrame((state) => {
    if (shaderRef.current) {
      shaderRef.current.uniforms.time.value = state.clock.elapsedTime;
    }
  });

  const onBeforeCompile = (shader: any) => {
    shader.uniforms.time = { value: 0 };
    shader.uniforms.windSpeed = { value: windSpeed };
    shader.uniforms.windStrength = { value: windStrength };
    shaderRef.current = shader;

    shader.vertexShader = `
      uniform float time;
      uniform float windSpeed;
      uniform float windStrength;
      ` + shader.vertexShader;

    // Inject drift, upward rising, and flutter animations directly into the GPU pipeline
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      vec3 transformed = vec3( position );
      
      // Extract instance initial world coordinate
      vec4 ip = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      
      // Calculate slow drift over time
      float driftSpeed = windSpeed * 0.4;
      float driftX = time * driftSpeed * (1.0 + windStrength * 0.5) + sin(time * 0.5 + ip.z * 0.1) * 1.0;
      float driftY = time * 0.2 + cos(time * 0.3 + ip.x * 0.2) * 0.5;
      float driftZ = sin(time * 0.8 + ip.y * 0.1) * 1.2;
      
      // Modulo-wrap coordinates to keep particles flowing infinitely inside bounds
      float maxRange = 30.0;
      float halfRange = maxRange * 0.5;
      
      transformed.x += mod(ip.x + driftX + halfRange, maxRange) - halfRange - ip.x;
      transformed.y += mod(ip.y + driftY, 6.0) - ip.y;
      transformed.z += mod(ip.z + driftZ + halfRange, maxRange) - halfRange - ip.z;
      
      // Flutter rotation animation on the corners
      float flutter = sin(time * 4.0 + ip.x * 10.0 + ip.z * 5.0) * 0.2;
      transformed.x += flutter;
      transformed.y += cos(time * 2.0 + ip.y) * 0.05;
      `
    );
  };

  return (
    <instancedMesh ref={meshRef} args={[geometry, undefined, count]}>
      <meshBasicMaterial
        color={color}
        side={THREE.DoubleSide}
        transparent
        opacity={0.8}
        onBeforeCompile={onBeforeCompile}
      />
    </instancedMesh>
  );
}
