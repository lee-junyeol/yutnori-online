# 낙(NAK) 판정 문제 해결 가이드

## 개요
윷놀이 3D 프로젝트에서 윷가락이 catchfloor에 떨어졌을 때 '낙'으로 제대로 판정되지 않던 문제를 해결한 과정을 정리한 문서입니다.

---

## 🔍 문제 해결 과정 상세 분석

### **1단계: 첫 번째 문제 - 잘못된 y 좌표 임계값**

#### ❌ 원래 코드 (90번 라인):
```javascript
const isNakPosition = Math.abs(x) >= 10.5 || Math.abs(z) >= 10.5 || y <= -1;
```

#### 🐛 문제점:
- **바닥(Floor)**의 위치: `y = -2` (위치), 높이 4 → 상단 표면 `y = 0`
- **낙 판정 조건**: `y <= -1`
- **문제**: 윷가락이 바닥 표면(`y = 0`) **아래로 들어가야만** 낙으로 판정
- 하지만 **물리 충돌** 때문에 윷가락은 바닥을 뚫고 들어갈 수 없음!
- **CatchFloor**(`y = -20`)에 떨어진 윷가락도 `y <= -1` 조건으로는 감지 불가

#### ✅ 첫 번째 수정:
```javascript
const isNakPosition = Math.abs(x) >= 10.5 || Math.abs(z) >= 10.5 || y <= -0.5;
```
- 바닥 표면보다 약간 아래(`y <= -0.5`)로 변경
- 일반 바닥 밖으로 떨어진 경우를 감지할 수 있게 됨

---

### **2단계: 두 번째 문제 - isThrowing 체크**

#### ❌ 원래 코드 (75번 라인):
```javascript
const unsubscribe = api.velocity.subscribe((v) => {
  if (isThrowing) return;  // ← 던지는 중에는 모든 체크를 건너뜀
  // ... 낙 판정 로직
});
```

#### 🐛 문제점:
1. 윷가락을 던짐 (`isThrowing = true`)
2. 윷가락이 떨어지는 동안 **모든 위치 체크를 건너뜀**
3. 500ms 후 `isThrowing = false`
4. 하지만 이 시점에서 다른 문제 발생... (3단계 참조)

#### ✅ 두 번째 수정:
```javascript
const unsubscribe = api.velocity.subscribe((v) => {
  // if (isThrowing) return; 삭제!
  // ... 낙 판정 로직
});
```
- `isThrowing` 체크 제거
- 하지만 이것만으로는 해결되지 않았음 (다음 단계 참조)

---

### **3단계: 세 번째 문제 - velocity.subscribe의 근본적 한계** ⭐ **핵심**

#### ❌ 문제의 본질:
```javascript
api.velocity.subscribe((v) => {
  // 이 콜백은 속도가 "변할 때만" 호출됨!
});
```

#### 🐛 문제 시나리오:
```
1. 윷가락 던지기 시작
   ↓
2. 윷가락이 떨어짐 (속도 변화 → velocity.subscribe 호출)
   ↓
3. catchfloor에 도달 (y = -20)
   ↓
4. catchfloor에서 즉시 정지 (속도 = 0)
   ↓
5. 500ms 후: isThrowing = false
   ↓
6. ❌ 문제: 속도가 0이므로 더 이상 속도 변화 없음
   ↓
7. ❌ velocity.subscribe 콜백이 더 이상 호출되지 않음
   ↓
8. ❌ y <= -0.5 체크가 실행되지 않음
   ↓
9. ❌ 낙 상태를 감지하지 못함!
```

**핵심 깨달음**: `velocity.subscribe`는 **속도가 변하는 동안만** 콜백을 호출합니다. 정지한 물체는 속도 변화가 없으므로 콜백이 호출되지 않습니다!

---

### **4단계: 최종 해결 - 이중 구독 시스템** ✅

#### 해결 방법:
**velocity 구독**과 **position 구독**을 분리하여 각각의 역할을 명확히 함

#### ✅ 최종 코드 구조:

```javascript
// 45번 라인: 속도 저장용 ref 추가
const currentVelocity = useRef(0);

// 1-2. velocity 구독 (73-83번 라인)
useEffect(() => {
  const unsubscribe = api.velocity.subscribe((v) => {
    const speedSq = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
    currentVelocity.current = speedSq;  // ← 속도를 저장!

    // 오뚝이 방지 댐핑
    if (speedSq < 0.5 && !isHighDamping.current) {
      api.linearDamping.set(0.9);
      api.angularDamping.set(0.99);
      isHighDamping.current = true;
    }
  });
  return unsubscribe;
}, [api]);

// 1-3. position 구독 (85-125번 라인) ⭐ 핵심!
useEffect(() => {
  const unsubscribe = api.position.subscribe(([x, y, z]) => {
    if (isThrowing || !ref.current) return;

    // 1. 낙 판별 조건
    const isNakPosition = Math.abs(x) >= 10.5 || Math.abs(z) >= 10.5 || y <= -0.5;

    // 2. 정지 판별 (저장된 속도 사용!)
    const speedSq = currentVelocity.current;
    const isPhysicallyStopped = speedSq < 0.005;
    const isStopped = isPhysicallyStopped || isNakPosition;

    // 3. 뒤집힘 판별 (낙이 아닐 때만)
    let isFlatUp = false;
    if (isStopped && !isNakPosition) {
      const quat = new THREE.Quaternion();
      ref.current.getWorldQuaternion(quat);
      const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
      isFlatUp = localUp.y < 0;
    }

    // 4. 상태 업데이트
    const newState = { stopped: isStopped, isNak: isNakPosition, isFlatUp };
    
    if (
      newState.stopped !== prevState.current.stopped ||
      newState.isNak !== prevState.current.isNak ||
      newState.isFlatUp !== prevState.current.isFlatUp
    ) {
      prevState.current = newState;
      onUpdate(newState);
    }
  });
  return unsubscribe;
}, [isThrowing, onUpdate, api]);
```

---

## 📊 이중 구독 시스템의 작동 원리

### **역할 분담:**

| 구독 타입 | 호출 조건 | 역할 |
|---------|---------|------|
| **velocity** | 속도가 변할 때 | • 현재 속도를 `currentVelocity.current`에 저장<br>• 오뚝이 방지 댐핑 처리 |
| **position** | 위치가 변할 때 | • 낙 판별 (`y <= -0.5` 체크)<br>• 정지 판별 (저장된 속도 사용)<br>• 뒤집힘 판별 |

### **정상 작동 시나리오:**
```
1. 윷가락 던지기
   ↓
2. velocity 구독: 속도 저장 + 댐핑
   ↓
3. position 구독: 위치 모니터링 (isThrowing=true이므로 체크 건너뜀)
   ↓
4. 500ms 후: isThrowing = false
   ↓
5. position 구독: 위치 체크 시작
   ↓
6. catchfloor에 떨어진 경우 (y = -20)
   ↓
7. ✅ position 구독이 y <= -0.5 감지!
   ↓
8. ✅ isNak = true
   ↓
9. ✅ "낙! (0칸)" 표시
```

---

## 🎯 핵심 교훈

1. **`velocity.subscribe`는 속도 변화 시에만 호출됨** - 정지한 물체는 감지 불가
2. **`position.subscribe`는 위치 변화 시에도 호출됨** - 정지 상태도 감지 가능
3. **두 구독을 분리**하여 각각의 장점을 활용
4. **ref를 통한 상태 공유** - `currentVelocity.current`로 velocity 정보를 position 구독에서 사용

---

## 📝 주요 변경 사항 요약

### 수정 전:
- `velocity.subscribe`만 사용
- `isThrowing` 체크로 인한 타이밍 이슈
- `y <= -1` 조건으로 인한 감지 실패

### 수정 후:
- `velocity.subscribe` + `position.subscribe` 이중 구독
- `currentVelocity.current`를 통한 상태 공유
- `y <= -0.5` 조건으로 정확한 감지
- 낙인 윷가락은 뒤집힘 판정 제외 (`isStopped && !isNakPosition`)

---

**작성일**: 2026-02-05  
**파일 위치**: [App.jsx](./src/App.jsx)
