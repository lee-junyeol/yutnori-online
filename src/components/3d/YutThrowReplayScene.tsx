import React, { useMemo } from 'react';
import { Canvas, useLoader } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { STLLoader } from 'three-stdlib';
import * as THREE from 'three';
import type { ThrowStateFrame } from '../../types/throw';
import {
  THROW_CAMERA_FOV,
  THROW_CAMERA_MAX_DISTANCE,
  THROW_CAMERA_MAX_POLAR,
  THROW_CAMERA_MIN_DISTANCE,
  THROW_CAMERA_MIN_POLAR,
  THROW_CAMERA_AUTO_ROTATE,
  THROW_CAMERA_AUTO_ROTATE_SPEED,
  THROW_CAMERA_POSITION,
  THROW_CAMERA_TARGET,
} from './throwCameraPreset';
import { ThrowSceneLighting } from './ThrowSceneLighting';

interface YutThrowReplaySceneProps {
  frame: ThrowStateFrame | null;
  autoRotate?: boolean;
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
        <meshStandardMaterial color="#d2b48c" roughness={0.4} metalness={0.04} />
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

export const YutThrowReplayScene: React.FC<YutThrowReplaySceneProps> = ({
  frame,
  autoRotate = THROW_CAMERA_AUTO_ROTATE,
  isDarkMode = false,
  className,
}) => {
  const fallbackPositions: [number, number, number][] = [
    [-1.2, 0.78, 0],
    [-0.4, 0.78, 0],
    [0.4, 0.78, 0],
    [1.2, 0.78, 0],
  ];

  const fallbackQuaternion: [number, number, number, number] = [0, 0, 0, 1];
  const containerClass = `squircle-inner ${className ?? 'h-64 w-full'} overflow-hidden rounded-[10px] border ${isDarkMode ? 'bg-slate-900' : 'bg-slate-100'}`;

  return (
    <div className={containerClass}>
      <Canvas shadows camera={{ position: THROW_CAMERA_POSITION, fov: THROW_CAMERA_FOV }} style={{ touchAction: 'none' }}>
        <ThrowSceneLighting isDarkMode={isDarkMode} />
        <OrbitControls
          makeDefault
          target={THROW_CAMERA_TARGET}
          enablePan={false}
          minDistance={THROW_CAMERA_MIN_DISTANCE}
          maxDistance={THROW_CAMERA_MAX_DISTANCE}
          minPolarAngle={THROW_CAMERA_MIN_POLAR}
          maxPolarAngle={THROW_CAMERA_MAX_POLAR}
          autoRotate={autoRotate}
          autoRotateSpeed={autoRotate ? THROW_CAMERA_AUTO_ROTATE_SPEED : 0}
          enableDamping
          dampingFactor={0.08}
        />

        <mesh position={[0, -2, 0]} receiveShadow>
          <boxGeometry args={[26, 4, 26]} />
          <meshStandardMaterial color={isDarkMode ? '#c4cad0' : '#d1d8e3'} roughness={0.9} />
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
