import type { StickLaunchConfig, ThrowLaunchConfig } from '../types/throw';

const FORCE = 22;
const HORIZONTAL_RANDOMNESS = 0.005;

const createStickLaunchConfig = (): StickLaunchConfig => ({
  offsetX: (Math.random() - 0.5) * 0.2,
  offsetZ: (Math.random() - 0.5) * 0.2,
  rotation: [
    Math.random() * Math.PI,
    Math.random() * Math.PI,
    Math.random() * Math.PI,
  ],
  impulseX: (Math.random() - 0.5) * FORCE * HORIZONTAL_RANDOMNESS,
  impulseZ: (Math.random() - 0.5) * FORCE * HORIZONTAL_RANDOMNESS,
});

export const createThrowLaunchConfig = (): ThrowLaunchConfig => {
  return {
    sticks: [
      createStickLaunchConfig(),
      createStickLaunchConfig(),
      createStickLaunchConfig(),
      createStickLaunchConfig(),
    ],
  };
};
