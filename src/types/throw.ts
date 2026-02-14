export interface StickLaunchConfig {
  offsetX: number;
  offsetZ: number;
  rotation: [number, number, number];
  impulseX: number;
  impulseZ: number;
}

export interface ThrowLaunchConfig {
  sticks: [StickLaunchConfig, StickLaunchConfig, StickLaunchConfig, StickLaunchConfig];
}

export interface StickTransformFrame {
  position: [number, number, number];
  quaternion: [number, number, number, number];
}

export interface ThrowStateFrame {
  t: number;
  sticks: [StickTransformFrame, StickTransformFrame, StickTransformFrame, StickTransformFrame];
  done?: boolean;
}
