import React from 'react';

interface ThrowSceneLightingProps {
  isDarkMode?: boolean;
}

export const ThrowSceneLighting: React.FC<ThrowSceneLightingProps> = ({ isDarkMode = false }) => {
  return (
    <>
      <ambientLight intensity={isDarkMode ? 0.2 : 0.18} />
      <hemisphereLight args={[isDarkMode ? '#cbd5e1' : '#f8fafc', isDarkMode ? '#0f172a' : '#94a3b8', isDarkMode ? 0.24 : 0.32]} />

      {/* Key light: creates strong shape contrast and a readable cast shadow. */}
      <directionalLight
        position={[14, 18, 10]}
        intensity={isDarkMode ? 1.3 : 1.1}
        color={isDarkMode ? '#dbeafe' : '#ffffff'}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={1}
        shadow-camera-far={70}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
      />

      {/* Fill light: keeps dark side visible without flattening the key-light contrast. */}
      <directionalLight
        position={[-12, 8, -14]}
        intensity={isDarkMode ? 0.34 : 0.26}
        color={isDarkMode ? '#93c5fd' : '#cbd5e1'}
      />
    </>
  );
};
