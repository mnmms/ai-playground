// ai/guard.js — 모델이 너무 느릴 때 효과를 끌지 판단 [JS]
//
// 폰이 모델(배경 분할·얼굴 랜드마크)을 감당하지 못하면 화면이 사실상 멈춘 것처럼 보임 (DEVLOG 문제 10).
// 여기서는 "끌지 말지"만 판단하고, 실제로 옵션을 끄고 안내하는 것은 render.js가 합니다.
// 기준 값(fps, 몇 초)은 config.js의 guard.

import { AI_CONFIG } from './config.js';

let slow = 0;                                             // fps가 기준 미만으로 이어진 초

// 1초마다 부름. fps = 그 1초에 그린 프레임 수, active = 감시할 상황인가(카메라 켜짐 · 탭이 보임 · 효과 켜짐)
// 반환: true면 효과를 꺼야 함
export function shouldDisableEffects(fps, active) {
  const { slowFps, slowSeconds } = AI_CONFIG.guard;
  // fps가 0이면 영상이 멈춘 것(camera.js가 다시 연결)이라 모델이 느린 것과 구분해서 세지 않음
  slow = active && fps > 0 && fps < slowFps ? slow + 1 : 0;
  if (slow >= slowSeconds) { slow = 0; return true; }
  return false;
}
