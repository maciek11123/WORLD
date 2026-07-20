import React from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Sky, Environment } from '@react-three/drei';
import Grass from './Grass';
import { GrassSettings } from '../types';

interface Props {
  settings: GrassSettings;
}

export default function GrassScene({ settings }: Props) {
  return (
    <div className="w-full h-full">
      <Canvas camera={{ position: [0, 2, 8], fov: 60 }}>
        <ambientLight intensity={0.5} />
        <directionalLight position={[10, 10, 5]} intensity={1} castShadow />
        <Sky sunPosition={[100, 20, 100]} turbidity={0.3} rayleigh={0.5} />
        <Environment preset="park" />
        
        <Grass settings={settings} />
        
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[100, 100]} />
          <meshStandardMaterial color="#0b3a30" />
        </mesh>
        
        <OrbitControls 
          maxPolarAngle={Math.PI / 2 - 0.05} 
          minDistance={1} 
          maxDistance={30} 
        />
      </Canvas>
    </div>
  );
}
