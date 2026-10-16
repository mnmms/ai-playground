// ai/segmentation.js — 분할 마스크로 사람만 오려 내기, 배경 그리기 [MediaPipe 결과 + Canvas]
//
// 흐름: MediaPipe 마스크(픽셀마다 사람일 확률) → 투명도 그림 → Canvas 합성(destination-in)으로 사람만 남김
// 카메라 화면(매 프레임)과 올린 사진(피사체, 한 번) 둘 다 같은 방식을 씁니다.

import { AI_CONFIG } from './config.js';

// [Canvas] 화면에 보이지 않는 작업용 캔버스 (매 프레임 새로 만들지 않고 재사용)
const maskCanvas = document.createElement('canvas');   // 마스크를 투명도 그림으로 바꿔 담는 곳
const personCanvas = document.createElement('canvas'); // 카메라 프레임에서 사람만 오려 낸 결과

// 마스크(사람일 확률) → 투명도 그림(maskCanvas)
// mask: [MediaPipe] MPMask (모델 입력 크기, 값 0~1)
function maskToAlpha(mask) {
  const w = mask.width, h = mask.height;
  // [MediaPipe] getAsFloat32Array: 마스크 값을 JS 배열로 꺼냄 (GPU 모드면 GPU→CPU 복사 비용, DEVLOG "한계")
  const prob = mask.getAsFloat32Array();
  if (maskCanvas.width !== w || maskCanvas.height !== h) { maskCanvas.width = w; maskCanvas.height = h; }
  const mctx = maskCanvas.getContext('2d');
  const img = mctx.createImageData(w, h);                 // [Canvas] RGBA 픽셀 배열 (픽셀당 4칸)
  const { low, high } = AI_CONFIG.mask;                   // config.js: low 아래 완전 투명, high 위 완전 불투명, 사이는 서서히
  for (let i = 0; i < prob.length; i++) {
    // 확률 → 투명도 (그대로 쓰면 경계가 번지고, 0.5로 딱 자르면 계단처럼 보여서 중간을 택함)
    const a = Math.min(1, Math.max(0, (prob[i] - low) / (high - low)));
    img.data[i * 4 + 3] = a * 255;                        // 4칸 중 알파만 씀
  }
  mctx.putImageData(img, 0, 0);
}

// source(비디오·이미지)를 그린 뒤 마스크로 사람만 남겨 out 캔버스에 담음
function applyMask(out, source, sw, sh) {
  if (out.width !== sw || out.height !== sh) { out.width = sw; out.height = sh; }
  const p = out.getContext('2d');
  p.globalCompositeOperation = 'source-over';             // [Canvas] 기본: 위에 덮어 그림
  p.clearRect(0, 0, sw, sh);
  p.drawImage(source, 0, 0, sw, sh);                      // 1) 원본 전체
  // [Canvas] destination-in: "이미 그린 것 중 새로 그리는 것이 불투명한 곳만 남겨라"
  //   → 사람 부분만 불투명한 마스크를 그리면 원본에서 사람만 남음
  p.globalCompositeOperation = 'destination-in';
  p.drawImage(maskCanvas, 0, 0, sw, sh);                  // 2) 작은 마스크를 원본 크기로 늘려 그림 (늘리며 경계가 부드러워짐)
  p.globalCompositeOperation = 'source-over';
  return out;
}

// 카메라 프레임에서 사람만 남긴 전체 프레임 (매 프레임 호출). video 대신 이미지를 넘겨도 됨 (실험실)
export function cutPerson(video, mask) {
  maskToAlpha(mask);
  return applyMask(personCanvas, video, video.videoWidth || video.naturalWidth || video.width, video.videoHeight || video.naturalHeight || video.height);
}

// 올린 사진에서 사람만 오려 내기 → 사람 둘레에 맞춰 자른 투명 배경 캔버스 (사람이 없으면 null)
// segmenter: IMAGE 모드로 만든 분할 작업
export function cutoutImage(segmenter, source) {
  const r = segmenter.segment(source);                    // [MediaPipe] 사진 한 장 분할
  const mask = r.confidenceMasks?.[0];
  if (!mask) { r.close?.(); return null; }
  maskToAlpha(mask);
  r.close?.();                                            // [MediaPipe] 결과 메모리 해제
  return trim(applyMask(document.createElement('canvas'), source, source.width, source.height));
}

// 투명한 가장자리를 잘라 내용 둘레에 딱 맞는 캔버스로 (크기 조절·배치가 자연스럽게)
export function trim(canvas) {
  const w = canvas.width, h = canvas.height;
  const data = canvas.getContext('2d').getImageData(0, 0, w, h).data; // [Canvas] 픽셀 읽기
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (data[(y * w + x) * 4 + 3] > AI_CONFIG.cutout.trimAlpha) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;                                // 내용이 없음
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

// 배경 그리기 (사람을 얹기 전에 먼저)
// drawFrame(ctx, source): camera.js의 "4:3으로 잘라 거울 반전해 그리기"
export function drawBackground(ctx, kind, w, h, drawFrame, video) {
  if (kind === 'blur') {
    // [Canvas] ctx.filter: CSS 필터 문법. 원본을 흐리게 그려 배경으로
    ctx.save(); ctx.filter = `blur(${AI_CONFIG.background.blurPx}px)`; drawFrame(ctx, video); ctx.restore();
  } else if (kind === 'pastel') {
    const g = ctx.createLinearGradient(0, 0, w, h);       // [Canvas] 대각선 그라데이션
    const [c0, c1, c2] = AI_CONFIG.background.pastel; g.addColorStop(0, c0); g.addColorStop(0.5, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  } else if (kind === 'studio') {
    const g = ctx.createRadialGradient(w / 2, h * 0.45, h * 0.1, w / 2, h / 2, w * 0.75); // [Canvas] 원형 그라데이션 (사진관 조명 느낌)
    const [c0, c1] = AI_CONFIG.background.studio; g.addColorStop(0, c0); g.addColorStop(1, c1);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  } else {
    drawFrame(ctx, video);                                // 원본: 카메라 화면 그대로
  }
}
