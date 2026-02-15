import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useLoader } from '@react-three/fiber';
import { Physics, useBox, useCompoundBody } from '@react-three/cannon';
import { OrbitControls } from '@react-three/drei';
import { STLLoader } from 'three-stdlib';
import * as THREE from 'three';
import { YutResult } from '../../logic/types';
import type { ThrowLaunchConfig, StickLaunchConfig, StickTransformFrame, ThrowStateFrame } from '../../types/throw';

type StickState = {
  stopped: boolean;
  isNak: boolean;
  isFlatUp: boolean;
};

interface YutThrowSceneProps {
  throwToken: number;
  launchConfig: ThrowLaunchConfig | null;
  onResult: (result: YutResult, finalFrame?: ThrowStateFrame) => void;
  onSettled: () => void;
  onFrame?: (frame: ThrowStateFrame) => void;
  isDarkMode?: boolean;
  showDebugVisuals?: boolean;
  className?: string;
}

interface ThrowingYutStickProps {
  position: [number, number, number];
  launch?: StickLaunchConfig;
  throwToken: number;
  onUpdate: (state: StickState) => void;
  onTransform?: (transform: StickTransformFrame) => void;
  isBackDo?: boolean;
  showDebugVisuals?: boolean;
}

type YutShape = {
  type: 'Box' | 'Sphere';
  args: [number, number, number] | [number];
  position: [number, number, number];
};

const YUT_SHAPES: YutShape[] = [
  { type: 'Box', args: [0.35, 0.1, 2.4], position: [0, -0.452, 0] },
  { type: 'Sphere', args: [0.45], position: [0, -0.002, -2.3] },
  { type: 'Sphere', args: [0.45], position: [0, -0.002, -1.4] },
  { type: 'Sphere', args: [0.45], position: [0, -0.002, -0.7] },
  { type: 'Sphere', args: [0.45], position: [0, -0.002, 0.0] },
  { type: 'Sphere', args: [0.45], position: [0, -0.002, 0.7] },
  { type: 'Sphere', args: [0.45], position: [0, -0.002, 1.4] },
  { type: 'Sphere', args: [0.45], position: [0, -0.002, 2.3] },
];

const THROW_POSITION_RANGE = 0.12;
const THROW_HORIZONTAL_RANDOMNESS = 0.003;
const THROW_POSITION_OFFSET = 0.006;
const IDLE_STICK_Y = 0.5;

const ThrowingYutStick: React.FC<ThrowingYutStickProps> = ({
  position,
  launch,
  onUpdate,
  throwToken,
  onTransform,
  isBackDo = false,
  showDebugVisuals = false,
}) => {
  const baseUrl = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
  const modelPath = `${baseUrl}yut.stl`;
  const stlGeometryRaw = useLoader(STLLoader, modelPath);
  const stlGeometry = useMemo(() => {
    const geo = stlGeometryRaw.clone();
    geo.center();
    geo.computeVertexNormals();
    return geo;
  }, [stlGeometryRaw]);

  const [ref, api] = useCompoundBody(() => ({
    mass: 5,
    // Keep an on-screen idle pose; first-throw judgment is guarded by hasStartedThrowRef.
    position: [position[0], IDLE_STICK_Y, position[2]],
    allowSleep: true,
    sleepSpeedLimit: 0.5,
    linearDamping: 0.1,
    angularDamping: 0.1,
    shapes: YUT_SHAPES,
  }));

  const isHighDamping = useRef(false);
  const currentVelocity = useRef(0);
  const prevState = useRef<StickState>({ stopped: false, isNak: false, isFlatUp: false });
  const isFinalized = useRef(false);
  const isThrowingRef = useRef(false);
  const handledThrowTokenRef = useRef(0);
  const throwStartTime = useRef<number | null>(null);
  const stableTimer = useRef<number | null>(null);
  const maxTimeout = useRef<number | null>(null);
  const slowDownInterval = useRef<number | null>(null);
  const throwStateTimer = useRef<number | null>(null);
  const hasStartedThrowRef = useRef(false);
  const latestPositionRef = useRef<[number, number, number]>([position[0], IDLE_STICK_Y, position[2]]);
  const latestQuaternionRef = useRef<[number, number, number, number]>([0, 0, 0, 1]);

  const emitTransformSnapshot = useCallback(() => {
    if (!onTransform) return;
    onTransform({
      position: [...latestPositionRef.current] as [number, number, number],
      quaternion: [...latestQuaternionRef.current] as [number, number, number, number],
    });
  }, [onTransform]);

  const smoothStop = useCallback(() => {
    let steps = 0;
    const maxSteps = 10;

    slowDownInterval.current = window.setInterval(() => {
      steps += 1;
      const factor = Math.max(0, 1 - (steps / maxSteps));

      api.velocity.subscribe((v) => {
        api.velocity.set(v[0] * factor, v[1] * factor, v[2] * factor);
        api.angularVelocity.set(v[0] * factor, v[1] * factor, v[2] * factor);
      })();

      if (steps >= maxSteps) {
        if (slowDownInterval.current) {
          window.clearInterval(slowDownInterval.current);
          slowDownInterval.current = null;
        }
        api.velocity.set(0, 0, 0);
        api.angularVelocity.set(0, 0, 0);
        api.sleep();
      }
    }, 50);
  }, [api]);

  useEffect(() => {
    if (!throwToken || handledThrowTokenRef.current === throwToken) return;
    handledThrowTokenRef.current = throwToken;
    hasStartedThrowRef.current = true;

    api.linearDamping.set(0.1);
    api.angularDamping.set(0.1);
    isHighDamping.current = false;
    isThrowingRef.current = true;
    currentVelocity.current = 0;
    if (throwStateTimer.current) {
      window.clearTimeout(throwStateTimer.current);
      throwStateTimer.current = null;
    }

    throwStartTime.current = Date.now();
    isFinalized.current = false;
    if (stableTimer.current) window.clearTimeout(stableTimer.current);
    if (maxTimeout.current) window.clearTimeout(maxTimeout.current);
    if (slowDownInterval.current) window.clearInterval(slowDownInterval.current);

    prevState.current = { stopped: false, isNak: false, isFlatUp: false };
    onUpdate(prevState.current);

    api.wakeUp();
    const randX = position[0] + (launch?.offsetX ?? ((Math.random() - 0.5) * THROW_POSITION_RANGE));
    const randZ = position[2] + (launch?.offsetZ ?? ((Math.random() - 0.5) * THROW_POSITION_RANGE));
    const throwHeight = 3;
    api.position.set(randX, throwHeight, randZ);
    api.velocity.set(0, 0, 0);
    api.angularVelocity.set(0, 0, 0);
    api.rotation.set(
      launch?.rotation[0] ?? (Math.random() * Math.PI),
      launch?.rotation[1] ?? (Math.random() * Math.PI),
      launch?.rotation[2] ?? (Math.random() * Math.PI),
    );

    const force = 22;
    const impulseX = launch?.impulseX ?? ((Math.random() - 0.5) * force * THROW_HORIZONTAL_RANDOMNESS);
    const impulseZ = launch?.impulseZ ?? ((Math.random() - 0.5) * force * THROW_HORIZONTAL_RANDOMNESS);
    api.applyImpulse(
      [impulseX, force, impulseZ],
      [randX + THROW_POSITION_OFFSET, throwHeight - 0.5, randZ + THROW_POSITION_OFFSET],
    );

    maxTimeout.current = window.setTimeout(() => {
      if (!isFinalized.current && ref.current) {
        isFinalized.current = true;
        hasStartedThrowRef.current = false;

        const { y } = ref.current.position;
        const isNakPosition = y <= -0.5;

        let isFlatUp = false;
        if (!isNakPosition) {
          const quat = new THREE.Quaternion();
          ref.current.getWorldQuaternion(quat);
          const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
          isFlatUp = localUp.y < 0;
        }

        const finalState: StickState = { stopped: true, isNak: isNakPosition, isFlatUp };
        prevState.current = finalState;
        onUpdate(finalState);
        smoothStop();
      }
    }, 10000);
    throwStateTimer.current = window.setTimeout(() => {
      isThrowingRef.current = false;
      throwStateTimer.current = null;
    }, 500);
  }, [throwToken, api, position, launch, onUpdate, smoothStop]);

  useEffect(() => {
    const unsubscribe = api.velocity.subscribe((v) => {
      const speedSq = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
      currentVelocity.current = speedSq;

      // Do not switch to high damping while the throw is actively launching.
      if (isThrowingRef.current) {
        return;
      }

      if (speedSq < 0.5 && !isHighDamping.current) {
        api.linearDamping.set(0.9);
        api.angularDamping.set(0.99);
        isHighDamping.current = true;
      }
    });

    return unsubscribe;
  }, [api]);

  useEffect(() => {
    const unsubscribe = api.position.subscribe(([x, y, z]) => {
      latestPositionRef.current = [x, y, z];
      emitTransformSnapshot();

      if (!hasStartedThrowRef.current) return;
      if (isThrowingRef.current || !ref.current || isFinalized.current) return;

      const isNakPosition = y <= -0.5;

      if (isNakPosition && !prevState.current.isNak) {
        isFinalized.current = true;
        hasStartedThrowRef.current = false;
        if (stableTimer.current) window.clearTimeout(stableTimer.current);
        if (maxTimeout.current) window.clearTimeout(maxTimeout.current);

        const finalState: StickState = { stopped: true, isNak: true, isFlatUp: false };
        prevState.current = finalState;
        onUpdate(finalState);
        smoothStop();
        return;
      }

      const speedSq = currentVelocity.current;
      const isPhysicallyStopped = speedSq < 0.005;

      if (isPhysicallyStopped) {
        if (!stableTimer.current) {
          stableTimer.current = window.setTimeout(() => {
            if (!isFinalized.current && ref.current) {
              isFinalized.current = true;
              hasStartedThrowRef.current = false;
              if (maxTimeout.current) window.clearTimeout(maxTimeout.current);

              const quat = new THREE.Quaternion();
              ref.current.getWorldQuaternion(quat);
              const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
              const isFlatUp = localUp.y < 0;

              const finalState: StickState = { stopped: true, isNak: false, isFlatUp };
              prevState.current = finalState;
              onUpdate(finalState);
              smoothStop();
            }
          }, 2000);
        }
      } else {
        if (stableTimer.current) window.clearTimeout(stableTimer.current);
        stableTimer.current = null;

        const newState: StickState = { stopped: false, isNak: false, isFlatUp: false };
        if (
          newState.stopped !== prevState.current.stopped
          || newState.isNak !== prevState.current.isNak
          || newState.isFlatUp !== prevState.current.isFlatUp
        ) {
          prevState.current = newState;
          onUpdate(newState);
        }
      }
    });

    return unsubscribe;
  }, [onUpdate, api, smoothStop, emitTransformSnapshot]);

  useEffect(() => {
    const unsubscribe = api.quaternion.subscribe(([x, y, z, w]) => {
      latestQuaternionRef.current = [x, y, z, w];
      emitTransformSnapshot();
    });
    return unsubscribe;
  }, [api, emitTransformSnapshot]);

  useEffect(() => {
    return () => {
      if (throwStateTimer.current) {
        window.clearTimeout(throwStateTimer.current);
      }
    };
  }, []);

  return (
    <group ref={ref}>
      <mesh geometry={stlGeometry} scale={[0.045, 0.075, 0.045]} rotation={[0, Math.PI / 2, 0]} position={[0, -0.052, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#d2b48c" roughness={0.6} />
      </mesh>
      {isBackDo && (
        <mesh position={[0, -0.512, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.15, 16]} />
          <meshBasicMaterial color="black" side={THREE.DoubleSide} />
        </mesh>
      )}
      {showDebugVisuals && (
        <group>
          {YUT_SHAPES.map((shape, idx) => (
            <mesh key={idx} position={shape.position}>
              {shape.type === 'Box'
                ? <boxGeometry args={[shape.args[0] * 2, (shape.args as [number, number, number])[1] * 2, (shape.args as [number, number, number])[2] * 2]} />
                : <sphereGeometry args={[(shape.args as [number])[0], 16, 16]} />}
              <meshBasicMaterial color="lime" wireframe />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
};

const Floor: React.FC<{ isDarkMode: boolean }> = ({ isDarkMode }) => {
  const [ref] = useBox(() => ({
    type: 'Static',
    position: [0, -2, 0],
    args: [26, 4, 26],
    material: { friction: 0.85, restitution: 0 },
  }));

  return (
    <mesh ref={ref} receiveShadow>
      <boxGeometry args={[26, 4, 26]} />
      <meshStandardMaterial color={isDarkMode ? '#1e293b' : '#e2e8f0'} />
    </mesh>
  );
};

const CatchFloor: React.FC<{ showDebugVisuals: boolean }> = ({ showDebugVisuals }) => {
  useBox(() => ({
    type: 'Static',
    position: [0, -20, 0],
    args: [100, 2, 100],
    material: { friction: 1.0, restitution: 0 },
  }));

  if (!showDebugVisuals) return null;
  return (
    <mesh position={[0, -20, 0]}>
      <boxGeometry args={[100, 2, 100]} />
      <meshStandardMaterial color="#ff0000" transparent opacity={0.3} />
    </mesh>
  );
};

const SceneLoader: React.FC = () => (
  <mesh>
    <boxGeometry args={[1, 1, 1]} />
    <meshStandardMaterial color="gray" />
  </mesh>
);

export const YutThrowScene: React.FC<YutThrowSceneProps> = ({
  throwToken,
  launchConfig,
  onResult,
  onSettled,
  onFrame,
  isDarkMode = false,
  showDebugVisuals = false,
  className,
}) => {
  const [isThrowing, setIsThrowing] = useState(false);
  const [isStreamingFrames, setIsStreamingFrames] = useState(false);
  const [sticks, setSticks] = useState<StickState[]>([
    { stopped: false, isNak: false, isFlatUp: false },
    { stopped: false, isNak: false, isFlatUp: false },
    { stopped: false, isNak: false, isFlatUp: false },
    { stopped: false, isNak: false, isFlatUp: false },
  ]);
  const handledTokenRef = useRef(0);
  const canJudgeRef = useRef(false);
  const settleEmitTimerRef = useRef<number | null>(null);
  const startAtRef = useRef<number>(0);
  const transformsRef = useRef<ThrowStateFrame['sticks']>([
    { position: [-1.2, 0.5, 0], quaternion: [0, 0, 0, 1] },
    { position: [-0.4, 0.5, 0], quaternion: [0, 0, 0, 1] },
    { position: [0.4, 0.5, 0], quaternion: [0, 0, 0, 1] },
    { position: [1.2, 0.5, 0], quaternion: [0, 0, 0, 1] },
  ]);

  useEffect(() => {
    if (!throwToken || !launchConfig) return;

    handledTokenRef.current = 0;
    canJudgeRef.current = false;
    if (settleEmitTimerRef.current) {
      window.clearTimeout(settleEmitTimerRef.current);
      settleEmitTimerRef.current = null;
    }
    startAtRef.current = Date.now();
    setSticks([
      { stopped: false, isNak: false, isFlatUp: false },
      { stopped: false, isNak: false, isFlatUp: false },
      { stopped: false, isNak: false, isFlatUp: false },
      { stopped: false, isNak: false, isFlatUp: false },
    ]);
    setIsStreamingFrames(true);
    setIsThrowing(true);
    const timer = window.setTimeout(() => {
      setIsThrowing(false);
      canJudgeRef.current = true;
    }, 500);
    return () => window.clearTimeout(timer);
  }, [throwToken, launchConfig]);

  useEffect(() => {
    return () => {
      if (settleEmitTimerRef.current) {
        window.clearTimeout(settleEmitTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isStreamingFrames || !onFrame) return;

    const interval = window.setInterval(() => {
      onFrame({
        t: Date.now() - startAtRef.current,
        sticks: transformsRef.current,
      });
    }, 50);

    return () => window.clearInterval(interval);
  }, [isStreamingFrames, onFrame]);

  const updateStick = useCallback((index: number, state: StickState) => {
    setSticks((prev) => {
      if (
        prev[index].stopped === state.stopped
        && prev[index].isNak === state.isNak
        && prev[index].isFlatUp === state.isFlatUp
      ) return prev;

      const next = [...prev];
      next[index] = state;
      return next;
    });
  }, []);

  useEffect(() => {
    if (!throwToken || !launchConfig || isThrowing || handledTokenRef.current === throwToken || !canJudgeRef.current) return;

    const isAllStopped = sticks.every((s) => s.stopped);
    const hasNak = sticks.some((s) => s.isNak);
    if (!hasNak && !isAllStopped) return;

    handledTokenRef.current = throwToken;
    canJudgeRef.current = false;

    let result: YutResult;
    if (hasNak) {
      result = YutResult.NAK;
    } else {
      const flatCount = sticks.filter((s) => s.isFlatUp).length;
      const isBackDo = sticks[3]?.isFlatUp ?? false;
      if (flatCount === 1 && isBackDo) result = YutResult.BACK_DO;
      else if (flatCount === 1) result = YutResult.DO;
      else if (flatCount === 2) result = YutResult.GAE;
      else if (flatCount === 3) result = YutResult.GEOL;
      else if (flatCount === 4) result = YutResult.YUT;
      else result = YutResult.MO;
    }

    settleEmitTimerRef.current = window.setTimeout(() => {
      const finalFrame: ThrowStateFrame = {
        t: Date.now() - startAtRef.current,
        sticks: transformsRef.current.map((stick) => ({
          position: [...stick.position] as [number, number, number],
          quaternion: [...stick.quaternion] as [number, number, number, number],
        })) as ThrowStateFrame['sticks'],
        done: true,
      };
      onResult(result, finalFrame);
      onSettled();
      setIsStreamingFrames(false);
      settleEmitTimerRef.current = null;
    }, 500);
  }, [isThrowing, launchConfig, onResult, onSettled, sticks, throwToken]);

  const containerClass = `squircle-inner ${className ?? 'h-64 w-full'} overflow-hidden rounded-[10px] border ${isDarkMode ? 'bg-slate-900' : 'bg-slate-100'}`;
  const physicsProps = { gravity: [0, -28, 0], step: 1 / 120 } as any;

  return (
    <div className={containerClass}>
      <Canvas shadows camera={{ position: [14.1, 7.3, 14.1], fov: 45 }} style={{ touchAction: 'none' }}>
        <ambientLight intensity={0.8} />
        <directionalLight position={[10, 15, 10]} intensity={1.5} castShadow />
        <pointLight position={[-10, 5, -10]} intensity={0.5} color="#ffd700" />
        <OrbitControls />
        <Suspense fallback={<SceneLoader />}>
          <Physics {...physicsProps}>
            <Floor isDarkMode={isDarkMode} />
            <CatchFloor showDebugVisuals={showDebugVisuals} />

            <ThrowingYutStick
              position={[-1.2, 5, 0]}
              launch={launchConfig?.sticks[0]}
              throwToken={throwToken}
              onUpdate={(s) => updateStick(0, s)}
              onTransform={(tr) => { transformsRef.current[0] = tr; }}
              showDebugVisuals={showDebugVisuals}
            />
            <ThrowingYutStick
              position={[-0.4, 5, 0]}
              launch={launchConfig?.sticks[1]}
              throwToken={throwToken}
              onUpdate={(s) => updateStick(1, s)}
              onTransform={(tr) => { transformsRef.current[1] = tr; }}
              showDebugVisuals={showDebugVisuals}
            />
            <ThrowingYutStick
              position={[0.4, 5, 0]}
              launch={launchConfig?.sticks[2]}
              throwToken={throwToken}
              onUpdate={(s) => updateStick(2, s)}
              onTransform={(tr) => { transformsRef.current[2] = tr; }}
              showDebugVisuals={showDebugVisuals}
            />
            <ThrowingYutStick
              position={[1.2, 5, 0]}
              launch={launchConfig?.sticks[3]}
              throwToken={throwToken}
              isBackDo
              onUpdate={(s) => updateStick(3, s)}
              onTransform={(tr) => { transformsRef.current[3] = tr; }}
              showDebugVisuals={showDebugVisuals}
            />
          </Physics>
        </Suspense>
      </Canvas>
    </div>
  );
};
