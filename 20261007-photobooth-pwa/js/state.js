// state.js — 앱 전체가 함께 쓰는 값
//
// 여러 모듈이 같은 값을 읽고 바꾸므로 한곳에 모았습니다. 값을 바꾸는 쪽은 바꾼 뒤
// 화면을 다시 정리하는 함수(ui.js의 updateUI 등)를 직접 부릅니다.
// [JS] export const 객체는 다른 모듈에서 import해도 "같은 객체"를 가리키므로, 속성을 바꾸면 모두에게 반영됩니다.

// 한 컷 크기 (4:3, 인생네컷 사진 비율에 가깝게). 카메라 화면 캔버스와 네컷 판의 한 칸이 이 크기
export const SHOT_W = 640;
export const SHOT_H = 480;

// [Web API] CSS 선택자로 요소 하나 찾기 (짧게 쓰려고)
export const $ = (s) => document.querySelector(s);

// 사용자가 고른 옵션 (옵션 버튼과 1:1, options.js가 바꿈)
//   bg: 배경, sticker: 얼굴 스티커, layout: 네컷 배치, frame: 프레임 색
//   delay: 타이머 초 (0 = 없음: 누를 때마다 한 컷)
//   device: 'auto'(기기 GPU 먼저, 안 되면 CPU) / 'CPU'(CPU만)
export const options = { bg: 'none', sticker: 'none', layout: 'strip', frame: '#16181d', delay: 3, device: 'auto' };

// 실행 중 상태
//   camOn: 카메라가 켜져 있나, shots: 찍은 컷(캔버스, 최대 4), running: 타이머 촬영 진행 중
//   facing: 쓰는 카메라 방향 'user'(전면, 거울처럼 좌우 반전) / 'environment'(후면, 반전 없음) — camera.js가 바꾸고 기억
export const app = { camOn: false, shots: [], running: false, facing: 'user' };

// AI 모델 (models.js가 채움). 값: { task, delegate } / 'loading' / null
//   seg = 카메라용 분할(VIDEO 모드), segImage = 피사체 사진용 분할(IMAGE 모드), face = 얼굴 랜드마크
export const models = { seg: null, face: null, segImage: null };

// 모델별 한 프레임 처리 시간(ms, 이동 평균) — 상태 줄에 표시 (CPU/GPU 비교용)
export const timing = { seg: 0, face: 0 };

// 네 컷을 찍는 도중인가 (이때는 배치·프레임·타이머·처리를 잠금)
export const inSession = () => app.running || (app.shots.length > 0 && app.shots.length < 4);
