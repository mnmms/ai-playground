// status.js — 카메라 화면 아래 상태 줄 [Web API: DOM]
//
// 보여 주는 것: "30 fps · 배경 CPU 12ms · 얼굴 CPU 18ms · (오류) · (안내)"
//   fps = 1초에 그린 프레임 수, ms = 모델이 한 프레임을 처리한 시간 (33ms를 넘으면 30fps를 못 냄)
// 오류·안내 문구는 따로 보관합니다. fps가 1초마다 상태 줄을 다시 그리므로, 같이 그리지 않으면
// 문구가 바로 덮여 사라집니다 (실제 버그, DEVLOG 이슈 2).

import { $, app, models, timing } from './state.js';

let fps = 0;
let loadError = '';                                       // 모델 불러오기 실패 (다시 시도할 때까지 유지)
let notice = '', noticeTimer;                             // 잠깐 보여 줄 안내 (피사체 처리 결과 등)

export function setFps(v) { fps = v; renderStatus(); }
export function setLoadError(t) { loadError = t; renderStatus(); }

// ms = 0이면 계속 보여 줌 (처리 중 안내 등)
export function setNotice(t, ms = 4000) {
  notice = t; renderStatus(); clearTimeout(noticeTimer);
  if (t && ms) noticeTimer = setTimeout(() => { notice = ''; renderStatus(); }, ms);
}

export function renderStatus() {
  const parts = app.camOn ? [`${fps} fps`] : ['카메라 꺼짐'];
  for (const [k, label] of [['seg', '배경'], ['face', '얼굴']]) {
    const m = models[k];
    if (m === 'loading') parts.push(`${label} 모델 불러오는 중…`);
    else if (m?.task) parts.push(`${label} ${m.delegate}${timing[k] ? ` ${timing[k].toFixed(0)}ms` : ''}`);
  }
  $('#status').textContent = [...parts, loadError, notice].filter(Boolean).join(' · ');
}
