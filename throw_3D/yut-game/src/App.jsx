import React, { useState, useEffect, useRef, Suspense, useMemo } from 'react';
import { Canvas, useLoader } from '@react-three/fiber';
import { Physics, useConvexPolyhedron, useBox } from '@react-three/cannon';
import { STLLoader, Geometry } from 'three-stdlib';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import './App.css';

// ==============================================================================
// true: 시뮬레이터 UI 활성화
// false: 시뮬레이터 UI 비활성화
const ENABLE_DEBUG_UI = true;
// ==============================================================================

// --- 1. 윷 컴포넌트 ---
const YutStick = ({ position, onStop, isThrowing, isBackDo = false }) => {
  // 1-1. STL 파일 불러오기
  const stlGeometryRaw = useLoader(STLLoader, '/yut.stl');

  // STL 중심점 강제 보정
  const stlGeometry = useMemo(() => {
    const geo = stlGeometryRaw.clone();
    geo.center();
    geo.computeVertexNormals();
    return geo;
  }, [stlGeometryRaw]);

  // 1-2. 물리 바디 설정
  const { args: geoArgs, debugGeo } = useMemo(() => {
    // 1. 반원 기둥
    const cylGeo = new THREE.CylinderGeometry(0.45, 0.45, 5.5, 16, 1, false, 0, Math.PI);
    cylGeo.rotateY(Math.PI / 2);

    // 2. 낮은 육면체
    const boxGeo = new THREE.BoxGeometry(0.9, 0.08, 5.5);
    boxGeo.translate(0, -0.05, 0);
    boxGeo.rotateX(Math.PI / 2);
    boxGeo.rotateY(Math.PI);

    // 3. 병합
    const combinedGeo = new Geometry();
    combinedGeo.merge(new Geometry().fromBufferGeometry(cylGeo));
    combinedGeo.merge(new Geometry().fromBufferGeometry(boxGeo));

    combinedGeo.rotateX(Math.PI / 2);
    combinedGeo.mergeVertices();

    const positions = [];
    combinedGeo.faces.forEach((face) => {
      const vA = combinedGeo.vertices[face.a];
      const vB = combinedGeo.vertices[face.b];
      const vC = combinedGeo.vertices[face.c];
      positions.push(vA.x, vA.y, vA.z);
      positions.push(vB.x, vB.y, vB.z);
      positions.push(vC.x, vC.y, vC.z);
    });

    combinedGeo.translate(0, -0.2, 0);

    const manualDebugGeo = new THREE.BufferGeometry();
    manualDebugGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));

    return {
      // 물리 엔진용 데이터 (점, 면)
      args: [
        combinedGeo.vertices.map((v) => [v.x, v.y, v.z]),
        combinedGeo.faces.map((f) => [f.a, f.b, f.c])
      ],
      // [중요] 디버깅 렌더링용 형상 (Geometry -> BufferGeometry 변환)
      debugGeo: manualDebugGeo
    };
  }, []);

  const [ref, api] = useConvexPolyhedron(() => ({
    mass: 1,
    position,
    args: geoArgs,
    allowSleep: true,
    sleepSpeedLimit: 0.5,
    sleepTimeLimit: 0.1,
    material: { friction: 0.4, restitution: 0.0 },
    linearDamping: 0.5,
    angularDamping: 0.5,
  }));

  // 1-3. 던지기 로직
  useEffect(() => {
    if (isThrowing) {
      api.wakeUp();
      api.position.set(position[0], 5 + Math.random(), position[2]);
      api.velocity.set(0, 0, 0);
      api.angularVelocity.set(0, 0, 0);

      api.applyImpulse(
        [(Math.random() - 0.5) * 5, 5 + Math.random() * 5, (Math.random() - 0.5) * 3],
        [0, 0, 0]
      );
      api.applyTorque([
        Math.random() * 20, Math.random() * 20, Math.random() * 20
      ]);
    }
  }, [isThrowing, api, position]);

  // 1-4. 결과 판정
  const velocity = useRef([0, 0, 0]);
  useEffect(() => api.velocity.subscribe((v) => (velocity.current = v)), [api.velocity]);

  useEffect(() => {
    const unsubscribe = api.velocity.subscribe((v) => {
      const speed = Math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2);
      if (!isThrowing && speed < 0.05 && ref.current) {
        const quat = new THREE.Quaternion();
        ref.current.getWorldQuaternion(quat);
        const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
        onStop(localUp.y < 0);
      }
    });
    return unsubscribe;
  }, [isThrowing, onStop, api]);

  return (
    <group ref={ref}>
      {/* 1. 실제 눈에 보이는 STL 모델 */}
      <mesh
        geometry={stlGeometry}
        scale={[0.045, 0.045, 0.045]}
        rotation={[Math.PI / 2, -Math.PI / 2, Math.PI / 2]} // 시각적 모델 회전
        position={[0, 0.18, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#d2b48c" roughness={0.6} />
      </mesh>

      {/* 2. 빽도 표시 */}
      {isBackDo && (
        <mesh position={[0, -0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.15, 16]} />
          <meshBasicMaterial color="black" side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* ▼▼▼ [디버깅용] 물리 바디 시각화 (초록색 와이어프레임) ▼▼▼ */}
      <mesh geometry={debugGeo}>
        <meshBasicMaterial color="lime" wireframe />
      </mesh>
      {/* ▲▲▲ 디버깅 끝 ▲▲▲ */}
    </group>
  );
};

// --- 2. 바닥 (Floor) ---
const Floor = () => {
  const [ref] = useBox(() => ({
    type: 'Static',
    position: [0, -1, 0],
    args: [50, 2, 50],
    material: { friction: 0.5, restitution: 0.0 },
  }));
  return (
    <mesh ref={ref} receiveShadow>
      <boxGeometry args={[50, 2, 50]} />
      <meshStandardMaterial color="#1e293b" />
    </mesh>
  );
};

// --- 3. 로딩 중 화면 ---
const Loader = () => {
  return <mesh><boxGeometry args={[1, 1, 1]} /><meshStandardMaterial color="gray" /></mesh>;
}

// --- 4. 메인 게임 Scene ---
export default function YutGameScene() {
  const [isThrowing, setIsThrowing] = useState(false);
  const [results, setResults] = useState([false, false, false, false]);

  // 디버그 상태 관리
  const [debugMode, setDebugMode] = useState(false);
  const [simCount, setSimCount] = useState(0);
  const [stats, setStats] = useState({
    backDo: 0, do: 0, gae: 0, geol: 0, yut: 0, mo: 0, total: 0
  });
  const maxSimulations = 1000;
  const isProcessing = useRef(false);

  const handleThrow = () => {
    setIsThrowing(true);
    // 디버그 모드일 때는 600ms, 일반 모드일 때는 800ms (혹은 더 길게)
    setTimeout(() => setIsThrowing(false), debugMode ? 600 : 800);
  };

  const updateResult = (index, isFlatUp) => {
    setResults((prev) => {
      if (prev[index] === isFlatUp) return prev;
      const newResults = [...prev];
      newResults[index] = isFlatUp;
      return newResults;
    });
  };

  const flatCount = results.filter((r) => r).length;
  const isBackDoStickFlipped = results[3];

  let scoreText = "던지는 중...";
  // 결과 판별 로직을 변수로 분리 (통계 집계용)
  let currentResultType = "";

  if (!isThrowing) {
    if (flatCount === 1 && isBackDoStickFlipped) {
      scoreText = "빽도 (-1칸)";
      currentResultType = "backDo";
    } else if (flatCount === 1) {
      scoreText = "도 (1칸)";
      currentResultType = "do";
    } else if (flatCount === 2) {
      scoreText = "개 (2칸)";
      currentResultType = "gae";
    } else if (flatCount === 3) {
      scoreText = "걸 (3칸)";
      currentResultType = "geol";
    } else if (flatCount === 4) {
      scoreText = "윷 (4칸)";
      currentResultType = "yut";
    } else if (flatCount === 0) {
      scoreText = "모 (5칸)";
      currentResultType = "mo";
    }
  }

  // 시뮬레이션 시작 함수
  const startDebug = () => {
    setStats({ backDo: 0, do: 0, gae: 0, geol: 0, yut: 0, mo: 0, total: 0 });
    setSimCount(0);
    setDebugMode(true);
    handleThrow();
  };

  // 자동 반복 로직
  useEffect(() => {
    // ENABLE_DEBUG_UI가 false라면 이 로직은 아예 작동하지 않도록 가드
    if (!ENABLE_DEBUG_UI) return;

    if (isThrowing) {
      isProcessing.current = false;
      return;
    }

    if (debugMode && !isThrowing && !isProcessing.current && simCount < maxSimulations) {
      isProcessing.current = true;

      const currentFlatCount = results.filter((r) => r).length;
      const isBackDo = results[3];
      let type = "";

      if (currentFlatCount === 1 && isBackDo) type = "backDo";
      else if (currentFlatCount === 1) type = "do";
      else if (currentFlatCount === 2) type = "gae";
      else if (currentFlatCount === 3) type = "geol";
      else if (currentFlatCount === 4) type = "yut";
      else if (currentFlatCount === 0) type = "mo";

      if (type) {
        setStats((prev) => ({
          ...prev,
          [type]: prev[type] + 1,
          total: prev.total + 1
        }));
        setSimCount((prev) => prev + 1);

        setTimeout(() => {
          handleThrow();
        }, 50);
      }
    } else if (debugMode && simCount >= maxSimulations) {
      setDebugMode(false);
      console.log("시뮬레이션 종료:", stats);
    }
  }, [debugMode, isThrowing, simCount, results]);

  return (
    <div className="game-container">
      {/* [조건부 렌더링] 
        ENABLE_DEBUG_UI가 true일 때만 이 UI 패널을 그립니다.
        false면 아예 화면에 나타나지 않으므로 일반 게임처럼 보입니다.
      */}
      {ENABLE_DEBUG_UI && (
        <div style={{
          position: 'absolute', top: 10, left: 10,
          background: 'rgba(0,0,0,0.7)', color: 'white',
          padding: '10px', borderRadius: '8px', zIndex: 999,
          fontFamily: 'monospace', fontSize: '14px'
        }}>
          <h3 style={{ margin: '0 0 10px 0' }}>📊 시뮬레이터 ({simCount}/{maxSimulations})</h3>
          <div>도: {stats.do} ({stats.total ? ((stats.do / stats.total) * 100).toFixed(1) : 0}%)</div>
          <div>개: {stats.gae} ({stats.total ? ((stats.gae / stats.total) * 100).toFixed(1) : 0}%)</div>
          <div>걸: {stats.geol} ({stats.total ? ((stats.geol / stats.total) * 100).toFixed(1) : 0}%)</div>
          <div>윷: {stats.yut} ({stats.total ? ((stats.yut / stats.total) * 100).toFixed(1) : 0}%)</div>
          <div>모: {stats.mo} ({stats.total ? ((stats.mo / stats.total) * 100).toFixed(1) : 0}%)</div>
          <div>빽도: {stats.backDo} ({stats.total ? ((stats.backDo / stats.total) * 100).toFixed(1) : 0}%)</div>
          <hr style={{ borderColor: '#555' }} />
          <button
            onClick={debugMode ? () => setDebugMode(false) : startDebug}
            style={{
              marginTop: '5px', padding: '5px 10px',
              background: debugMode ? 'red' : 'lime',
              border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold'
            }}
          >
            {debugMode ? "⏹ 중지" : "▶️ 1000회 실행"}
          </button>
        </div>
      )}

      <Canvas
        shadows
        camera={{ position: [0, 15, 15], fov: 45 }}
      >
        <ambientLight intensity={0.8} color="#ffffff" />
        <directionalLight
          position={[10, 15, 10]}
          intensity={1.5}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-20}
          shadow-camera-right={20}
          shadow-camera-top={20}
          shadow-camera-bottom={-20}
        />
        <pointLight position={[-10, 5, -10]} intensity={0.5} color="#ffd700" />

        <OrbitControls />

        <Suspense fallback={<Loader />}>
          <Physics
            gravity={[0, -9.81, 0]}
            step={1 / 120}
            iterations={50}
            allowSleep={true}
            broadphase='SAP'
            defaultContactMaterial={{
              contactEquationRelaxation: 2, // 겹침 해소를 부드럽게 (높을수록 덜 튐)
              contactEquationStiffness: 1e8, // 강성 조절
              friction: 0.5,
              restitution: 0.0, // 기본 반발력을 0으로
            }}
          >
            <Floor />
            <YutStick position={[-1.5, 5, 0]} isThrowing={isThrowing} onStop={(r) => updateResult(0, r)} />
            <YutStick position={[-0.5, 5, 0]} isThrowing={isThrowing} onStop={(r) => updateResult(1, r)} />
            <YutStick position={[0.5, 5, 0]} isThrowing={isThrowing} onStop={(r) => updateResult(2, r)} />
            <YutStick position={[1.5, 5, 0]} isThrowing={isThrowing} onStop={(r) => updateResult(3, r)} isBackDo={true} />
          </Physics>
        </Suspense>
      </Canvas>

      <div className="ui-overlay">
        <div className="result-box">
          결과: {scoreText}
          <span className="sub-text"> (뒤집힘: {flatCount})</span>
        </div>
        <button
          onClick={handleThrow}
          disabled={isThrowing}
          className={`throw-button ${isThrowing ? 'disabled' : ''}`}
        >
          {isThrowing ? '던지는 중...' : '윷 던지기!'}
        </button>
      </div>
    </div>
  );
}