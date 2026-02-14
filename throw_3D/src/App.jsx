import React, { useState, useEffect, useRef, Suspense, useMemo } from 'react';
import { Canvas, useLoader, useFrame } from '@react-three/fiber';
import { Physics, useCompoundBody, useBox } from '@react-three/cannon';
import { STLLoader } from 'three-stdlib';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import './App.css';

const ENABLE_DEBUG_UI = true;

// 윷 모양 (물리 충돌 감지용)
// ⚠️ 무게 중심 조정: 각 shape의 position [x, y, z] 중 y 값을 변경하세요
const YUT_SHAPES = [
  { type: 'Box', args: [0.35, 0.1, 2.4], position: [0, -0.452, 0] },      // ← y: 박스 높이
  { type: 'Sphere', args: [0.45], position: [0, -0.002, -2.3] },          // ← y: 구체 높이
  { type: 'Sphere', args: [0.45], position: [0, -0.002, -1.4] },          // ← y: 구체 높이
  { type: 'Sphere', args: [0.45], position: [0, -0.002, -0.7] },          // ← y: 구체 높이
  { type: 'Sphere', args: [0.45], position: [0, -0.002, 0.0] },           // ← y: 구체 높이
  { type: 'Sphere', args: [0.45], position: [0, -0.002, 0.7] },           // ← y: 구체 높이
  { type: 'Sphere', args: [0.45], position: [0, -0.002, 1.4] },           // ← y: 구체 높이
  { type: 'Sphere', args: [0.45], position: [0, -0.002, 2.3] },           // ← y: 구체 높이
];

// ============================================================
// YutStick Component - 개별 윷가락 물리 및 상태 관리
// ============================================================
const YutStick = ({ position, onUpdate, isThrowing, isBackDo = false }) => {
  const stlGeometryRaw = useLoader(STLLoader, '/yut.stl');
  const stlGeometry = useMemo(() => {
    const geo = stlGeometryRaw.clone();
    geo.center();
    geo.computeVertexNormals();
    return geo;
  }, [stlGeometryRaw]);

  const [ref, api] = useCompoundBody(() => ({
    mass: 5,
    position,
    allowSleep: true,
    sleepSpeedLimit: 0.5,
    linearDamping: 0.1,
    angularDamping: 0.1,
    shapes: YUT_SHAPES,
  }));

  // 물리 상태 관리
  const isHighDamping = useRef(false);
  const currentVelocity = useRef(0);

  // 윷가락 상태 추적
  const prevState = useRef({ stopped: false, isNak: false, isFlatUp: false });
  const isFinalized = useRef(false);

  // 타임아웃 시스템 (2초 안정 + 10초 최대 타임아웃)
  const throwStartTime = useRef(null);
  const stableTimer = useRef(null);
  const maxTimeout = useRef(null);
  const slowDownInterval = useRef(null);

  /**
   * 결과 픽스 후 부드러운 정지
   * 0.5초에 걸쳐 속도를 점진적으로 감소시켜 자연스럽게 멈춤
   */
  const smoothStop = () => {
    let steps = 0;
    const maxSteps = 10;

    slowDownInterval.current = setInterval(() => {
      steps++;
      const factor = Math.max(0, 1 - (steps / maxSteps));

      api.velocity.subscribe((v) => {
        api.velocity.set(v[0] * factor, v[1] * factor, v[2] * factor);
        api.angularVelocity.set(v[0] * factor, v[1] * factor, v[2] * factor);
      })();

      if (steps >= maxSteps) {
        clearInterval(slowDownInterval.current);
        api.velocity.set(0, 0, 0);
        api.angularVelocity.set(0, 0, 0);
        api.sleep();
      }
    }, 50);
  };

  // ============================================================
  // 윷 던지기 초기화
  // ============================================================
  useEffect(() => {
    if (isThrowing) {
      api.linearDamping.set(0.1);
      api.angularDamping.set(0.1);
      isHighDamping.current = false;

      throwStartTime.current = Date.now();
      isFinalized.current = false;
      clearTimeout(stableTimer.current);
      clearTimeout(maxTimeout.current);
      clearInterval(slowDownInterval.current);

      prevState.current = { stopped: false, isNak: false, isFlatUp: false };
      onUpdate(prevState.current);

      api.wakeUp();
      // 낙 확률 조절: 시작 위치 랜덤 범위 축소 (±0.25 → ±0.1)
      const randX = position[0] + (Math.random() - 0.5) * 0.2;
      const randZ = position[2] + (Math.random() - 0.5) * 0.2;
      // 던지는 높이 조정 (2 → 3)
      const throwHeight = 3;
      api.position.set(randX, throwHeight, randZ);
      api.velocity.set(0, 0, 0);
      api.angularVelocity.set(0, 0, 0);
      api.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);

      // 낙 확률 조절: 던지는 힘 감소 (35 → 22)
      const force = 22;
      // 낙 확률 조절: 수평 방향 랜덤 범위 대폭 축소 (±10% → ±0.5%)
      const horizontalRandomness = 0.005; // 0.5%의 랜덤성만 적용
      const positionOffset = 0.01; // 충격 위치 오프셋 축소 (0.2 → 0.01)
      api.applyImpulse(
        [(Math.random() - 0.5) * force * horizontalRandomness, force, (Math.random() - 0.5) * force * horizontalRandomness],
        [randX + positionOffset, throwHeight - 0.5, randZ + positionOffset]
      );

      // 최대 10초 후 무조건 결과 픽스
      maxTimeout.current = setTimeout(() => {
        if (!isFinalized.current && ref.current) {
          isFinalized.current = true;

          // 낙 판정: y 좌표만 사용 (보이지 않는 바닥에 떨어진 경우)
          const { y } = ref.current.position;
          const isNakPosition = y <= -0.5;

          let isFlatUp = false;
          if (!isNakPosition) {
            const quat = new THREE.Quaternion();
            ref.current.getWorldQuaternion(quat);
            const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
            isFlatUp = localUp.y < 0;
          }

          const finalState = { stopped: true, isNak: isNakPosition, isFlatUp };
          prevState.current = finalState;
          onUpdate(finalState);
          smoothStop();
        }
      }, 10000);
    }
  }, [isThrowing, api, position, onUpdate]);

  // ============================================================
  // Velocity 구독: 속도 추적 및 오뚝이 방지 댐핑
  // ============================================================
  useEffect(() => {
    const unsubscribe = api.velocity.subscribe((v) => {
      const speedSq = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
      currentVelocity.current = speedSq;

      // 속도가 낮아지면 댐핑 강화 (오뚝이 방지)
      if (speedSq < 0.5 && !isHighDamping.current) {
        api.linearDamping.set(0.9);
        api.angularDamping.set(0.99);
        isHighDamping.current = true;
      }
    });
    return unsubscribe;
  }, [api]);

  // ============================================================
  // Position 구독: 낙/정지/뒤집힘 상태 체크 및 결과 픽스
  // ============================================================
  useEffect(() => {
    const unsubscribe = api.position.subscribe(([x, y, z]) => {
      if (isThrowing || !ref.current || isFinalized.current) return;

      // 낙 판정: y 좌표만 사용 (보이지 않는 바닥에 떨어진 경우)
      const isNakPosition = y <= -0.5;

      // 시나리오 1: 낙 발생 → 즉시 픽스
      if (isNakPosition && !prevState.current.isNak) {
        isFinalized.current = true;
        clearTimeout(stableTimer.current);
        clearTimeout(maxTimeout.current);

        const finalState = { stopped: true, isNak: true, isFlatUp: false };
        prevState.current = finalState;
        onUpdate(finalState);
        smoothStop();
        return;
      }

      // 시나리오 2: 정지 상태 → 2초 안정 후 픽스
      const speedSq = currentVelocity.current;
      const isPhysicallyStopped = speedSq < 0.005;

      if (isPhysicallyStopped) {
        if (!stableTimer.current) {
          stableTimer.current = setTimeout(() => {
            if (!isFinalized.current && ref.current) {
              isFinalized.current = true;
              clearTimeout(maxTimeout.current);

              // 뒤집힘 판별: localUp.y < 0이면 뒤집힌 상태
              const quat = new THREE.Quaternion();
              ref.current.getWorldQuaternion(quat);
              const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
              const isFlatUp = localUp.y < 0;

              const finalState = { stopped: true, isNak: false, isFlatUp };
              prevState.current = finalState;
              onUpdate(finalState);
              smoothStop();
            }
          }, 2000);
        }
      } else {
        // 윷가락이 다시 움직임 → 안정 타이머 리셋
        clearTimeout(stableTimer.current);
        stableTimer.current = null;

        const newState = { stopped: false, isNak: false, isFlatUp: false };
        if (
          newState.stopped !== prevState.current.stopped ||
          newState.isNak !== prevState.current.isNak ||
          newState.isFlatUp !== prevState.current.isFlatUp
        ) {
          prevState.current = newState;
          onUpdate(newState);
        }
      }
    });
    return unsubscribe;
  }, [isThrowing, onUpdate, api]);

  return (
    <group ref={ref}>
      {/* ⚠️ 무게 중심 조정: position=[x, y, z] 중 y 값을 변경하세요 */}
      <mesh geometry={stlGeometry} scale={[0.045, 0.075, 0.045]} rotation={[0, Math.PI / 2, 0]} position={[0, -0.052, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#d2b48c" roughness={0.6} />
      </mesh>
      {isBackDo && (
        <mesh position={[0, -0.512, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.15, 16]} />
          <meshBasicMaterial color="black" side={THREE.DoubleSide} />
        </mesh>
      )}
      {ENABLE_DEBUG_UI && (
        <group>
          {YUT_SHAPES.map((s, i) => (
            <mesh key={i} position={s.position}>
              {s.type === 'Box' ? <boxGeometry args={s.args.map(v => v * 2)} /> : <sphereGeometry args={[s.args[0], 16, 16]} />}
              <meshBasicMaterial color="lime" wireframe />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
};

// ============================================================
// Floor - 메인 게임 바닥 (20x20)
// ============================================================
const Floor = () => {
  // 낙 확률 감소: 바닥 크기 24x24 → 26x26
  const [ref] = useBox(() => ({ type: 'Static', position: [0, -2, 0], args: [26, 4, 26], material: { friction: 0.85, restitution: 0 } }));
  return (
    <mesh ref={ref} receiveShadow>
      <boxGeometry args={[26, 4, 26]} />
      <meshStandardMaterial color="#1e293b" />
    </mesh>
  );
};

// ============================================================
// CatchFloor - 낙 판정용 보이지 않는 바닥 (y=-20)
// ============================================================
const CatchFloor = () => {
  useBox(() => ({
    type: 'Static',
    position: [0, -20, 0],
    args: [100, 2, 100],
    material: { friction: 1.0, restitution: 0 },
  }));

  if (!ENABLE_DEBUG_UI) return null;
  return (
    <mesh position={[0, -20, 0]}>
      <boxGeometry args={[100, 2, 100]} />
      <meshStandardMaterial color="#ff0000" transparent opacity={0.3} />
    </mesh>
  );
};

const Loader = () => {
  return <mesh><boxGeometry args={[1, 1, 1]} /><meshStandardMaterial color="gray" /></mesh>;
};

// ============================================================
// YutGameScene - 메인 게임 컴포넌트
// ============================================================
export default function YutGameScene() {
  const [isThrowing, setIsThrowing] = useState(false);
  const [sticks, setSticks] = useState(Array(4).fill({ stopped: false, isNak: false, isFlatUp: false }));

  const [debugMode, setDebugMode] = useState(false);
  const [simCount, setSimCount] = useState(0);
  const [stats, setStats] = useState({ backDo: 0, do: 0, gae: 0, geol: 0, yut: 0, mo: 0, nak: 0, total: 0 });
  const isProcessing = useRef(false);
  const maxSimulations = 1000;
  const lastSimResults = useRef(null); // 마지막 시뮬레이션 결과 저장

  const handleThrow = () => {
    setSticks(Array(4).fill({ stopped: false, isNak: false, isFlatUp: false }));
    setIsThrowing(true);
    setTimeout(() => setIsThrowing(false), 500);
  };

  const updateStick = (index, state) => {
    setSticks((prev) => {
      if (prev[index].stopped === state.stopped &&
        prev[index].isNak === state.isNak &&
        prev[index].isFlatUp === state.isFlatUp) return prev;

      const next = [...prev];
      next[index] = state;
      return next;
    });
  };

  // ============================================================
  // 결과 판정 로직 (우선순위: 던지는 중 > 낙 > 판독 중 > 점수)
  // ============================================================
  const isAllStopped = sticks.every(s => s.stopped);
  const hasNak = sticks.some(s => s.isNak);

  let scoreText = "던지는 중...";
  let resultType = "";

  if (isThrowing) {
    scoreText = "던지는 중...";
  }
  else if (hasNak) {
    scoreText = "낙! (0칸)";
    resultType = "nak";
  }
  else if (!isAllStopped) {
    scoreText = "판독 중...";
  }
  else {
    const flatCount = sticks.filter(s => s.isFlatUp).length;
    const isBackDo = sticks[3].isFlatUp;

    if (flatCount === 1 && isBackDo) { scoreText = "빽도 (-1칸)"; resultType = "backDo"; }
    else if (flatCount === 1) { scoreText = "도 (1칸)"; resultType = "do"; }
    else if (flatCount === 2) { scoreText = "개 (2칸)"; resultType = "gae"; }
    else if (flatCount === 3) { scoreText = "걸 (3칸)"; resultType = "geol"; }
    else if (flatCount === 4) { scoreText = "윷 (4칸)"; resultType = "yut"; }
    else if (flatCount === 0) { scoreText = "모 (5칸)"; resultType = "mo"; }
  }

  // ============================================================
  // 디버그 시뮬레이터 (1000회 자동 실행)
  // ============================================================
  const startDebug = () => {
    setStats({ backDo: 0, do: 0, gae: 0, geol: 0, yut: 0, mo: 0, nak: 0, total: 0 });
    setSimCount(0);
    lastSimResults.current = null; // 이전 결과 초기화
    setDebugMode(true);
    handleThrow();
  };

  // 시뮬레이션 결과 다운로드 함수
  const downloadResults = () => {
    if (!lastSimResults.current) return;

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    const results = lastSimResults.current;

    const markdown = `# 윷놀이 시뮬레이션 결과

**실행 시각**: ${new Date().toLocaleString('ko-KR')}
**실행 횟수**: ${results.total}회

## 결과 통계

| 결과 | 횟수 | 확률 |
|------|------|------|
| 도 | ${results.do} | ${((results.do / results.total) * 100).toFixed(2)}% |
| 개 | ${results.gae} | ${((results.gae / results.total) * 100).toFixed(2)}% |
| 걸 | ${results.geol} | ${((results.geol / results.total) * 100).toFixed(2)}% |
| 윷 | ${results.yut} | ${((results.yut / results.total) * 100).toFixed(2)}% |
| 모 | ${results.mo} | ${((results.mo / results.total) * 100).toFixed(2)}% |
| 빽도 | ${results.backDo} | ${((results.backDo / results.total) * 100).toFixed(2)}% |
| 낙 | ${results.nak} | ${((results.nak / results.total) * 100).toFixed(2)}% |
| **합계** | **${results.total}** | **100.00%** |

## 목표 확률과 비교

| 결과 | 목표 | 실제 | 차이 |
|------|------|------|------|
| 도 | 15% | ${((results.do / results.total) * 100).toFixed(2)}% | ${(((results.do / results.total) * 100) - 15).toFixed(2)}%p |
| 개 | 31% | ${((results.gae / results.total) * 100).toFixed(2)}% | ${(((results.gae / results.total) * 100) - 31).toFixed(2)}%p |
| 걸 | 34% | ${((results.geol / results.total) * 100).toFixed(2)}% | ${(((results.geol / results.total) * 100) - 34).toFixed(2)}%p |
| 윷 | 12% | ${((results.yut / results.total) * 100).toFixed(2)}% | ${(((results.yut / results.total) * 100) - 12).toFixed(2)}%p |
| 모 | 3% | ${((results.mo / results.total) * 100).toFixed(2)}% | ${(((results.mo / results.total) * 100) - 3).toFixed(2)}%p |
| 빽도 | 5% | ${((results.backDo / results.total) * 100).toFixed(2)}% | ${(((results.backDo / results.total) * 100) - 5).toFixed(2)}%p |
| 낙 | 1% | ${((results.nak / results.total) * 100).toFixed(2)}% | ${(((results.nak / results.total) * 100) - 1).toFixed(2)}%p |
`;

    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `yut-simulation-${timestamp}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (!ENABLE_DEBUG_UI) return;
    if (isThrowing) { isProcessing.current = false; return; }

    const isFinished = hasNak || isAllStopped;

    if (debugMode && isFinished && !isProcessing.current && resultType) {
      isProcessing.current = true;
      setStats(prev => ({ ...prev, [resultType]: prev[resultType] + 1, total: prev.total + 1 }));
      setSimCount(prev => {
        const next = prev + 1;
        if (next < maxSimulations) {
          setTimeout(() => handleThrow(), 50);
        } else {
          setDebugMode(false);
          // 시뮬레이션 완료 시 결과 저장
          setTimeout(() => {
            setStats(finalStats => {
              lastSimResults.current = finalStats;
              return finalStats;
            });
          }, 100);
        }
        return next;
      });
    }
  }, [debugMode, isThrowing, hasNak, isAllStopped, resultType]);

  return (
    <div className="game-container">
      {ENABLE_DEBUG_UI && (
        <div style={{ position: 'absolute', top: 10, left: 10, background: 'rgba(0,0,0,0.7)', color: 'white', padding: '10px', zIndex: 999, fontFamily: 'monospace', fontSize: '14px' }}>
          <h3>📊 시뮬레이터 ({simCount}/{maxSimulations})</h3>
          <div>도: {stats.do} ({stats.total ? ((stats.do / stats.total) * 100).toFixed(1) : 0}%)</div>
          <div>개: {stats.gae} ({stats.total ? ((stats.gae / stats.total) * 100).toFixed(1) : 0}%)</div>
          <div>걸: {stats.geol} ({stats.total ? ((stats.geol / stats.total) * 100).toFixed(1) : 0}%)</div>
          <div>윷: {stats.yut} ({stats.total ? ((stats.yut / stats.total) * 100).toFixed(1) : 0}%)</div>
          <div>모: {stats.mo} ({stats.total ? ((stats.mo / stats.total) * 100).toFixed(1) : 0}%)</div>
          <div>빽도: {stats.backDo} ({stats.total ? ((stats.backDo / stats.total) * 100).toFixed(1) : 0}%)</div>
          <div>낙: {stats.nak} ({stats.total ? ((stats.nak / stats.total) * 100).toFixed(1) : 0}%)</div>
          <button onClick={debugMode ? () => setDebugMode(false) : startDebug} style={{ marginTop: 5, padding: '5px 10px', background: debugMode ? 'red' : 'lime' }}>
            {debugMode ? "⏹ 중지" : "▶️ 1000회 실행"}
          </button>
          {lastSimResults.current && (
            <button onClick={downloadResults} style={{ marginTop: 5, marginLeft: 5, padding: '5px 10px', background: '#4a9eff' }}>
              💾 결과 다운로드
            </button>
          )}
        </div>
      )}

      <Canvas shadows camera={{ position: [0, 15, 15], fov: 45 }}>
        <ambientLight intensity={0.8} />
        <directionalLight position={[10, 15, 10]} intensity={1.5} castShadow />
        <pointLight position={[-10, 5, -10]} intensity={0.5} color="#ffd700" />
        <OrbitControls />
        <Suspense fallback={<Loader />}>
          {/* 낙 확률 조절: 중력 감소 (-30 → -28) */}
          <Physics gravity={[0, -28, 0]} step={1 / 120}>
            <Floor />
            <CatchFloor />

            {/* 낙 확률 조절: 윷가락 초기 간격 축소 (1.5간격 → 0.8간격) */}
            <YutStick position={[-1.2, 5, 0]} isThrowing={isThrowing} onUpdate={(s) => updateStick(0, s)} />
            <YutStick position={[-0.4, 5, 0]} isThrowing={isThrowing} onUpdate={(s) => updateStick(1, s)} />
            <YutStick position={[0.4, 5, 0]} isThrowing={isThrowing} onUpdate={(s) => updateStick(2, s)} />
            <YutStick position={[1.2, 5, 0]} isThrowing={isThrowing} onUpdate={(s) => updateStick(3, s)} isBackDo={true} />
          </Physics>
        </Suspense>
      </Canvas>

      <div className="ui-overlay">
        <div className="result-box">결과: {scoreText}</div>
        <button onClick={handleThrow} disabled={isThrowing || (!hasNak && !isAllStopped)} className={`throw-button ${isThrowing ? 'disabled' : ''}`}>
          {isThrowing ? '던지는 중...' : '윷 던지기!'}
        </button>
      </div>
    </div>
  );
}