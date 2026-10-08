// ai/face-stickers.js — 얼굴 랜드마크 점으로 얼굴 스티커 그리기 [MediaPipe 결과 + Canvas]
//
// faces: [MediaPipe] faceLandmarks — 얼굴마다 점 478개 {x, y, z}. x·y는 원본 프레임 기준 0~1 비율
// toView(점): camera.js가 넘겨주는 함수. 0~1 좌표 → 화면 캔버스 좌표 (4:3 자르기와 거울 반전 반영)
// 점 번호 지도: https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker
// 스티커는 그림 파일이 아니라 Canvas 도형(원·삼각형·선·곡선·그라데이션)으로 그림

export function drawFaceStickers(ctx, kind, faces, toView) {
  for (const lm of faces) {
    const P = (i) => toView(lm[i]);                       // i번 점의 화면 좌표
    const L = P(234), R = P(454);                         // 234·454: 얼굴 왼쪽·오른쪽 끝
    const faceW = Math.hypot(R.x - L.x, R.y - L.y);       // 얼굴 폭 = 모든 스티커 크기의 기준 (가까이 가면 커짐)
    // 두 눈 중심 (33·133 / 362·263 = 양쪽 눈의 양끝).
    // 화면이 거울(좌우 반전)이라 번호의 "왼쪽 눈"이 화면 오른쪽에 있음 → 번호대로 각도를 재면 180°가 나와 스티커가 뒤집힘
    //   (실제 버그, DEVLOG 이슈 3) → 화면 x 좌표로 왼쪽·오른쪽을 다시 정함
    const e1 = mid(P(33), P(133)), e2 = mid(P(362), P(263));
    const [eL, eR] = e1.x <= e2.x ? [e1, e2] : [e2, e1];
    const ang = Math.atan2(eR.y - eL.y, eR.x - eL.x);     // 고개 기울기(라디안). 똑바로면 0

    if (kind === 'glasses') glasses(ctx, P, eL, eR, ang, faceW);
    else if (kind === 'cat') cat(ctx, P, ang, faceW);
    else if (kind === 'blush') blush(ctx, P, faceW);
    else if (kind === 'angry') angry(ctx, P, ang, faceW);
  }
}

// 동그란 안경: 두 눈 중심에 원, 코받침은 위로 살짝 휜 곡선
function glasses(ctx, P, eL, eR, ang, faceW) {
  const r = Math.hypot(P(33).x - P(133).x, P(33).y - P(133).y) * 0.85; // 렌즈 반지름 = 눈 길이 기준
  ctx.save(); ctx.lineWidth = Math.max(3, faceW * 0.035); ctx.strokeStyle = '#212529'; ctx.fillStyle = 'rgba(255,255,255,.12)';
  for (const e of [eL, eR]) { ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  ctx.beginPath();
  ctx.moveTo(eL.x + Math.cos(ang) * r, eL.y + Math.sin(ang) * r);
  ctx.quadraticCurveTo((eL.x + eR.x) / 2, (eL.y + eR.y) / 2 - r * 0.25, eR.x - Math.cos(ang) * r, eR.y - Math.sin(ang) * r); // [Canvas] 2차 베지어
  ctx.stroke(); ctx.restore();
}

// 고양이: 이마 위 귀 두 개 + 코 옆 수염
function cat(ctx, P, ang, faceW) {
  const top = P(10);                                      // 10: 이마 위쪽 가운데
  // [Canvas] 좌표계를 이마로 옮기고 고개 각도만큼 돌림 → 아래 좌표는 "얼굴 기준"(y가 음수면 위쪽)
  ctx.save(); ctx.translate(top.x, top.y); ctx.rotate(ang);
  for (const s of [-1, 1]) {                              // s = -1 왼쪽 귀, +1 오른쪽 귀
    const x = s * faceW * 0.34, y0 = -faceW * 0.28, base = faceW * 0.4, hgt = faceW * 0.5;
    tri(ctx, x - base / 2, y0, x + base / 2, y0, x + s * base * 0.18, y0 - hgt, '#343a40');            // 바깥 귀
    tri(ctx, x - base / 4, y0 - faceW * 0.03, x + base / 4, y0 - faceW * 0.03, x + s * base * 0.12, y0 - hgt * 0.72, '#ffa8c5'); // 안쪽 귀
  }
  ctx.restore();
  const nose = P(4);                                      // 4: 코끝
  ctx.save(); ctx.strokeStyle = 'rgba(33,37,41,.75)'; ctx.lineWidth = Math.max(2, faceW * 0.012); ctx.lineCap = 'round';
  for (const s of [-1, 1]) for (const dy of [-0.04, 0, 0.04]) {
    ctx.beginPath(); ctx.moveTo(nose.x + s * faceW * 0.12, nose.y + faceW * dy);
    ctx.lineTo(nose.x + s * faceW * 0.42, nose.y + faceW * dy * 2.2); ctx.stroke();
  }
  ctx.restore();
}

// 볼터치: 양 볼(50·280)에 가운데가 진하고 바깥이 투명한 원형 그라데이션
function blush(ctx, P, faceW) {
  for (const i of [50, 280]) {
    const c = P(i), r = faceW * 0.16;
    const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
    g.addColorStop(0, 'rgba(255,92,138,.7)'); g.addColorStop(1, 'rgba(255,92,138,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.fill();
  }
}

// 빠직(💢): 이마 오른쪽 위. "ㄱ"자로 꺾인 곡선 조각 하나를 90°씩 돌려 네 번 그림 (가운데에 십자 틈)
//   처음엔 작고 가늘어 별처럼 보여서 크기·굵기를 키움. "빠직!" 글자는 사용자 요청으로 뺌
function angry(ctx, P, ang, faceW) {
  const top = P(10);
  ctx.save(); ctx.translate(top.x, top.y); ctx.rotate(ang); ctx.translate(faceW * 0.32, -faceW * 0.04);
  const s = faceW * 0.22, g = s * 0.3;                    // s = 표시 반 크기, g = 가운데 십자 틈
  ctx.strokeStyle = '#e03131'; ctx.lineWidth = Math.max(4, s * 0.4); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let k = 0; k < 4; k++) {
    ctx.save(); ctx.rotate((k * Math.PI) / 2);
    ctx.beginPath(); ctx.moveTo(g, -s); ctx.quadraticCurveTo(g, -g, s, -g); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); // 두 점의 가운데
function tri(ctx, x1, y1, x2, y2, x3, y3, fill) {        // [Canvas] 세 점으로 채운 삼각형
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
