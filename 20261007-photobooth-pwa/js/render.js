// render.js — 매 프레임 카메라 화면 그리기 [Web API: requestAnimationFrame + MediaPipe + Canvas]
//
// 그리는 순서 = 겹치는 순서
//   ① 배경 (원본 / 흐림 / 파스텔 / 스튜디오)
//   ② 내 뒤 물체 (layer 'back')
//   ③ 나 (분할 마스크로 카메라 속 사람만 오려 얹음)
//   ④ 얼굴 스티커 (얼굴 랜드마크)
//   ⑤ 내 앞 물체 (layer 'front')
// ①~③은 나를 오려야 할 때(배경 변경 또는 내 뒤 물체)만 분할 모델을 씀. 아니면 카메라 화면을 그대로 그림.

import { SHOT_W, SHOT_H, app, options, models, timing } from './state.js';
import { video, ctx, drawFrame, toView } from './camera.js';
import { cutPerson, drawBackground } from './ai/segmentation.js';
import { drawFaceStickers } from './ai/face-stickers.js';
import { drawOverlays } from './overlays.js';
import { needSeg } from './models.js';
import { updateSelBox } from './transform-ui.js';
import { setFps } from './status.js';

let lastTs = 0, frames = 0, fpsAt = performance.now();
const ema = (old, v) => (old ? old * 0.9 + v * 0.1 : v);  // 이동 평균: ms 값이 프레임마다 튀지 않게

function loop() {
  // [Web API] requestAnimationFrame: 화면 갱신 직전에 호출 (보통 초당 60번). 탭이 안 보이면 멈춰 배터리를 아낌
  requestAnimationFrame(loop);
  if (!app.camOn || video.readyState < 2) return;         // 카메라가 꺼졌거나 첫 프레임 전
  // [MediaPipe] VIDEO 모드는 시각 값이 반드시 계속 커져야 함 (같은 값이 두 번 들어가면 오류)
  const ts = Math.max(performance.now(), lastTs + 1); lastTs = ts;

  const seg = needSeg() && models.seg?.task;
  if (seg) {
    drawBackground(ctx, options.bg, SHOT_W, SHOT_H, drawFrame, video);   // ①
    drawOverlays(ctx, 'back');                                           // ②
    const t0 = performance.now();
    const r = seg.segmentForVideo(video, ts);              // [MediaPipe] 이 프레임의 "사람일 확률" 마스크
    const mask = r.confidenceMasks?.[0];
    if (mask) drawFrame(ctx, cutPerson(video, mask));      // ③ 사람만 오려서 얹음
    r.close?.();                                           // [MediaPipe] 결과 메모리 해제 (안 하면 계속 늘어남)
    timing.seg = ema(timing.seg, performance.now() - t0);
  } else {
    drawFrame(ctx, video);                                 // 효과 없음 (또는 분할 모델을 불러오는 중)
    drawOverlays(ctx, 'back');
  }
  const face = options.sticker !== 'none' && models.face?.task;
  if (face) {
    const t0 = performance.now();
    const r = face.detectForVideo(video, ts);              // [MediaPipe] 얼굴마다 점 478개
    timing.face = ema(timing.face, performance.now() - t0);
    drawFaceStickers(ctx, options.sticker, r.faceLandmarks ?? [], toView); // ④
  }
  drawOverlays(ctx, 'front');                              // ⑤
  updateSelBox();

  // 1초마다 fps 계산
  frames++;
  const now = performance.now();
  if (now - fpsAt > 1000) { setFps(Math.round((frames * 1000) / (now - fpsAt))); frames = 0; fpsAt = now; }
}

export function startLoop() { requestAnimationFrame(loop); }
