import React, { useMemo } from 'react';
import { Canvas, useLoader } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { STLLoader } from 'three-stdlib';
import * as THREE from 'three';
import type { ThrowStateFrame } from '../../types/throw';

interface YutThrowReplaySceneProps {
  frame: ThrowStateFrame | null;
  isDarkMode?: boolean;
  className?: string;
}

const ReplayStick: React.FC<{
  position: [number, number, number];
  quaternion: [number, number, number, number];
  isBackDo?: boolean;
}> = ({ position, quaternion, isBackDo = false }) => {
  const baseUrl = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
  const modelPath = `${baseUrl}yut.stl`;
  const stlGeometryRaw = useLoader(STLLoader, modelPath);
  const geometry = useMemo(() => {
    const geo = stlGeometryRaw.clone();
    geo.center();
    geo.computeVertexNormals();
    return geo;
  }, [stlGeometryRaw]);

  return (
    <group position={position} quaternion={quaternion}>
      <mesh geometry={geometry} scale={[0.045, 0.075, 0.045]} rotation={[0, Math.PI / 2, 0]} position={[0, -0.052, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#d2b48c" roughness={0.6} />
      </mesh>
      {isBackDo && (
        <mesh position={[0, -0.512, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.15, 16]} />
          <meshBasicMaterial color="black" side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
};

export const YutThrowReplayScene: React.FC<YutThrowReplaySceneProps> = ({ frame, isDarkMode = false, className }) => {
  const fallbackPositions: [number, number, number][] = [
    [-1.2, 0.5, 0],
    [-0.4, 0.5, 0],
    [0.4, 0.5, 0],
    [1.2, 0.5, 0],
  ];

  const fallbackQuaternion: [number, number, number, number] = [0, 0, 0, 1];
  const containerClass = `squircle-inner ${className ?? 'h-64 w-full'} overflow-hidden rounded-[10px] border ${isDarkMode ? 'bg-slate-900' : 'bg-slate-100'}`;

  return (
    <div className={containerClass}>
      <Canvas shadows camera={{ position: [14.1, 7.3, 14.1], fov: 45 }} style={{ touchAction: 'none' }}>
        <ambientLight intensity={isDarkMode ? 0.8 : 1.0} />
        <directionalLight position={[10, 15, 10]} intensity={isDarkMode ? 1.5 : 1.2} castShadow />
        <pointLight position={[-10, 5, -10]} intensity={isDarkMode ? 0.5 : 0.35} color="#ffd700" />
        <OrbitControls makeDefault enablePan={false} enableDamping={false} />

        <mesh position={[0, -2, 0]} receiveShadow>
          <boxGeometry args={[26, 4, 26]} />
          <meshStandardMaterial color={isDarkMode ? '#1e293b' : '#e2e8f0'} />
        </mesh>

        {[0, 1, 2, 3].map((index) => (
          <ReplayStick
            key={index}
            position={frame?.sticks[index]?.position ?? fallbackPositions[index]}
            quaternion={frame?.sticks[index]?.quaternion ?? fallbackQuaternion}
            isBackDo={index === 3}
          />
        ))}
      </Canvas>
    </div>
  );
};
