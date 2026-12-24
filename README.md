# Yutnori Online

실시간 멀티플레이 3D 윷놀이 웹 게임입니다. 방 코드로 참가자를 모아 턴제 윷놀이를 진행하며, 윷가락 투척 동작을 Three.js 물리 시뮬레이션으로 구현했습니다.

- **라이브 서비스**: https://junyeol.com/yutnori/

## 주요 기능

- 방(Room) 기반 실시간 멀티플레이 및 턴·말 이동 상태 동기화
- Three.js / React Three Fiber 기반 3D 윷 투척 연출 및 결과 판정
- 전역 투척 통계 수집 및 한국어/영어 UI 전환

## 설계 포인트

- **렌더링 모델과 물리 충돌체 분리**: 3D 외형 메쉬를 그대로 충돌 계산에 사용하면 바닥 충돌 시 과하게 튀는 문제가 발생해, 계산용 충돌체를 구 5개와 직육면체 1개로 단순화했습니다.
- **최종 정지 상태 동기화**: 투척 프레임 전체를 모든 참가자에게 실시간 전송하는 대신 시뮬레이션이 끝난 뒤 정지 결과만 공유하고, 상대방 화면에는 투척 중 블러와 상태 안내를 표시해 네트워크 부담을 줄였습니다.

## 기술 스택

- **Frontend**: React, TypeScript, Vite, Zustand, Tailwind CSS, Three.js, `@react-three/fiber`, `@react-three/drei`, `@react-three/cannon`
- **Backend / Realtime**: Express, Socket.IO

## 로컬 실행

```bash
npm install
cp .env.example .env
# 서버 실행
npm run server
# 클라이언트 개발 서버 실행
npm run dev
```
