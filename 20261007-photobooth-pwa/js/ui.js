// ui.js — 상태에 맞춰 버튼을 정리 (잠금, 문구, 켜짐/꺼짐) [Web API: DOM]
//
// 카메라를 켜고 끄거나, 한 컷 찍거나, 옵션을 바꾼 뒤에 부릅니다. 상태(state.js)만 읽고 화면만 바꿉니다.

import { $, app, options, inSession } from './state.js';
import { renderStatus } from './status.js';

export function updateUI() {
  // 촬영 도중에는 배치·프레임·타이머·처리 장치 잠금 (data-lock 줄).
  //   바뀌면 이미 찍은 컷과 판이 맞지 않거나(배치·프레임), 모델을 다시 만드느라 몇 초 멈춤(처리)
  //   배경·스티커·물체는 컷마다 바꾸고 싶을 수 있어서 열어 둠
  const lock = inSession();
  document.querySelectorAll('.row[data-lock] button').forEach((b) => { b.disabled = lock; });

  const n = app.shots.length, shoot = $('#shoot');
  shoot.disabled = !app.camOn || app.running;
  shoot.textContent = app.running ? `${Math.min(n + 1, 4)} / 4 촬영 중…`
    : n === 4 ? '새로 찍기'
    : options.delay === 0 ? `${n + 1}번째 컷 찍기`        // 타이머 없음: 누를 때마다 한 컷
    : n > 0 ? `이어서 찍기 (${n + 1} / 4)` : '네 컷 찍기';

  $('#again').disabled = n === 0 || app.running;
  $('#save').setAttribute('aria-disabled', String(n < 4)); // 네 칸이 다 차야 저장 가능
  $('#flip').disabled = !app.camOn || app.running;          // 촬영(카운트다운) 중에는 전면·후면 전환 잠금
  $('#cam').textContent = app.camOn ? '카메라 끄기' : '카메라 켜기';
  $('#cam').setAttribute('aria-pressed', String(app.camOn));
  renderStatus();
}
