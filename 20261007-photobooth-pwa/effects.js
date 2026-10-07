// effects.js — AI 효과 (배경 바꾸기, 얼굴 스티커)
//
// 주석의 [ ] 표시는 그 기능이 어디에서 온 것인지입니다.
//   [MediaPipe]  Google MediaPipe Tasks Vision 라이브러리 (@mediapipe/tasks-vision, CDN으로 불러옴)
//   [Canvas]     브라우저 기본 Canvas 2D API (라이브러리 아님)
//   [JS]         JavaScript 언어 기능
//
// MediaPipe가 하는 일은 "이미지 → 숫자" 뿐입니다 (사람일 확률 마스크, 얼굴 점 좌표).
// 그 숫자로 실제 그림을 그리는 것은 모두 Canvas 2D API로 직접 합니다.

// ── 불러올 파일 주소 ─────────────────────────────────────
// [MediaPipe] 라이브러리 본체(JS)와 실행 엔진(WebAssembly) 위치. 버전을 고정해야 캐시와 동작이 안정적입니다.
//   주의: 버전은 반드시 실제로 있는지 확인 (0.10.22로 적었다가 404가 났던 이슈, DEVLOG 참고)
const VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.1.0';
// [MediaPipe] 미리 학습된 모델 파일. Google이 배포하는 공식 모델입니다.
//   셀피 분할: 이미지의 픽셀마다 "사람일 확률"을 내는 모델 (입력 256×256)
const SEG_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
//   얼굴 랜드마크: 얼굴마다 점 478개의 위치를 내는 모델 (얼굴 찾기 + 점 찍기 두 모델이 묶인 .task 파일)
const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

// ── 라이브러리 준비 ──────────────────────────────────────
let lib, fileset;
async function vision() {
  // [JS] 동적 import: 효과를 처음 고를 때만 라이브러리를 내려받음 (첫 화면을 빨리 띄우려고)
  lib ??= await import(`${VISION}/vision_bundle.mjs`);
  // [MediaPipe] FilesetResolver: 브라우저에 맞는 WebAssembly 엔진 파일을 찾아 불러옴 (SIMD 지원 여부 등 자동 판단)
  fileset ??= await lib.FilesetResolver.forVisionTasks(`${VISION}/wasm`);
  return lib;
}

// [MediaPipe] delegate: 모델 계산을 어디서 할지
//   'GPU' = 사용자 기기의 그래픽 칩을 WebGL로 사용 (폰에도 GPU가 있음. 서버 GPU가 아님)
//   'CPU' = 사용자 기기의 CPU를 WebAssembly(XNNPACK)로 사용
// prefer가 'auto'면 GPU를 먼저 시도하고, 실패하면(지원 안 하는 기기) CPU로 다시 만듦
async function create(Task, options, prefer) {
  const tries = prefer === 'CPU' ? ['CPU'] : ['GPU', 'CPU'];
  let lastError;
  for (const delegate of tries) {
    try {
      // [MediaPipe] createFromOptions: 모델 파일을 받아 실행 가능한 작업 객체를 만듦
      const task = await Task.createFromOptions(fileset, { ...options, baseOptions: { ...options.baseOptions, delegate } });
      return { task, delegate };
    } catch (e) { lastError = e; }
  }
  throw lastError;
}

// 셀피 분할 작업 만들기
//   mode 'VIDEO': 카메라 프레임용 (segmentForVideo), 'IMAGE': 올린 사진 한 장용 (segment) — 같은 모델이지만 작업 객체는 따로 만들어야 함
export async function loadSegmenter(prefer = 'auto', mode = 'VIDEO') {
  const { ImageSegmenter } = await vision();
  return create(ImageSegmenter, {
    baseOptions: { modelAssetPath: SEG_MODEL },
    runningMode: mode,              // [MediaPipe] VIDEO = 연속 프레임 모드: 이전 프레임 정보를 써서 빠르고 덜 떨림. 대신 시각(timestamp)이 계속 커져야 함
    outputConfidenceMasks: true,    // [MediaPipe] 픽셀마다 0~1 확률 (부드러운 경계에 필요)
    outputCategoryMask: false,      // [MediaPipe] 0/1로 딱 잘린 마스크는 안 씀 (경계가 계단처럼 보임)
  }, prefer);
}

// 얼굴 랜드마크 작업 만들기
export async function loadFace(prefer = 'auto') {
  const { FaceLandmarker } = await vision();
  return create(FaceLandmarker, {
    baseOptions: { modelAssetPath: FACE_MODEL },
    runningMode: 'VIDEO',
    numFaces: 4,                    // [MediaPipe] 최대 몇 명까지 찾을지. 늘릴수록 느려짐 (네컷이라 4명)
  }, prefer);
}

// ── 배경 바꾸기 ──────────────────────────────────────────
// [Canvas] 화면에 보이지 않는 작업용 캔버스 두 개 (매 프레임 새로 만들지 않고 재사용)
const maskCanvas = document.createElement('canvas');   // 마스크를 투명도 그림으로 바꿔 담는 곳
const personCanvas = document.createElement('canvas'); // 사람만 오려 낸 결과를 담는 곳

// 마스크(사람일 확률) → 투명도 그림(maskCanvas)
function maskToAlpha(mask) {
  const w = mask.width, h = mask.height;
  // [MediaPipe] getAsFloat32Array: 마스크 값을 JS 배열로 꺼냄.
  //   GPU 모드면 GPU → CPU로 복사가 일어나 비용이 있음 (성능 개선 여지, DEVLOG "한계" 참고)
  const prob = mask.getAsFloat32Array();
  if (maskCanvas.width !== w || maskCanvas.height !== h) { maskCanvas.width = w; maskCanvas.height = h; }
  const mctx = maskCanvas.getContext('2d');
  const img = mctx.createImageData(w, h);                 // [Canvas] RGBA 픽셀 배열 (픽셀당 4칸)
  for (let i = 0; i < prob.length; i++) {
    // 확률 → 투명도(알파). 0.3 아래는 완전 투명, 0.7 위는 완전 불투명, 사이는 서서히
    //   (그대로 쓰면 경계가 흐릿하게 번지고, 0.5로 딱 자르면 계단처럼 보여서 중간을 택함)
    const a = Math.min(1, Math.max(0, (prob[i] - 0.3) / 0.4));
    img.data[i * 4 + 3] = a * 255;                        // 4칸 중 마지막(알파)만 씀. 색은 쓰지 않음
  }
  mctx.putImageData(img, 0, 0);                           // [Canvas] 픽셀 배열을 캔버스에 찍음
}

// source(비디오·이미지)를 그린 뒤 마스크로 사람만 남김 → out 캔버스
function applyMask(out, source, sw, sh) {
  if (out.width !== sw || out.height !== sh) { out.width = sw; out.height = sh; }
  const p = out.getContext('2d');
  p.globalCompositeOperation = 'source-over';             // [Canvas] 기본 합성 모드: 위에 덮어 그림
  p.clearRect(0, 0, sw, sh);
  p.drawImage(source, 0, 0, sw, sh);                      // 1) 원본 전체를 그림
  // [Canvas] destination-in: "이미 그려진 것 중, 새로 그리는 것이 불투명한 곳만 남겨라"
  //   → 마스크(사람 부분만 불투명)를 그리면 원본에서 사람만 남고 나머지는 투명해짐
  p.globalCompositeOperation = 'destination-in';
  p.drawImage(maskCanvas, 0, 0, sw, sh);                  // 2) 작은 마스크를 원본 크기로 늘려 그림 (늘리면서 경계가 부드러워짐)
  p.globalCompositeOperation = 'source-over';             // 다음 사용을 위해 기본값으로 되돌림
  return out;
}

// 카메라 프레임에서 사람만 남긴 전체 프레임 (매 프레임 호출, 캔버스 재사용)
// mask: [MediaPipe] MPMask 객체 (모델 입력 크기, 픽셀마다 사람일 확률 0~1)
export function cutPerson(video, mask) {
  maskToAlpha(mask);
  return applyMask(personCanvas, video, video.videoWidth, video.videoHeight);
}

// ── 피사체: 올린 사진에서 사람만 오려 내기 ───────────────
// segmenter: loadSegmenter(…, 'IMAGE')로 만든 작업. 결과는 사람 둘레에 맞춰 잘라 낸 투명 배경 캔버스
export function cutoutImage(segmenter, bitmap) {
  const r = segmenter.segment(bitmap);                    // [MediaPipe] 사진 한 장 분할 (IMAGE 모드)
  const mask = r.confidenceMasks?.[0];
  if (!mask) { r.close?.(); return null; }
  maskToAlpha(mask);
  r.close?.();
  const full = applyMask(document.createElement('canvas'), bitmap, bitmap.width, bitmap.height);
  return trim(full);
}

// 투명한 가장자리를 잘라 내 사람 둘레에 딱 맞는 캔버스로 (크기 조절·배치를 자연스럽게 하려고)
export function trim(canvas) {
  const w = canvas.width, h = canvas.height;
  const data = canvas.getContext('2d').getImageData(0, 0, w, h).data; // [Canvas] 픽셀 읽기
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (data[(y * w + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;                                // 사람이 없음
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

// 배경 그리기 (사람을 얹기 전에 먼저 그림)
// drawFrame(ctx, source): app.js에서 넘겨주는 "4:3으로 잘라 거울 반전해 그리는" 함수
export function drawBackground(ctx, kind, w, h, drawFrame, video) {
  if (kind === 'blur') {
    // [Canvas] ctx.filter: CSS 필터 문법으로 그릴 때 효과를 줌. 원본을 흐리게 그려 배경으로 씀
    ctx.save(); ctx.filter = 'blur(14px)'; drawFrame(ctx, video); ctx.restore();
  } else if (kind === 'pastel') {
    // [Canvas] 대각선 선형 그라데이션
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#ffd6e7'); g.addColorStop(0.5, '#e5dbff'); g.addColorStop(1, '#c5f6fa');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  } else if (kind === 'studio') {
    // [Canvas] 가운데가 밝은 원형 그라데이션 (사진관 조명 느낌)
    const g = ctx.createRadialGradient(w / 2, h * 0.45, h * 0.1, w / 2, h / 2, w * 0.75);
    g.addColorStop(0, '#f1f3f5'); g.addColorStop(1, '#adb5bd');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
}

// ── 얼굴 스티커 ──────────────────────────────────────────
// faces: [MediaPipe] faceLandmarks — 얼굴마다 점 478개 {x, y, z}. x·y는 원본 프레임 기준 0~1 비율
// toView(점): app.js가 넘겨주는 함수. 0~1 좌표 → 화면 캔버스 좌표 (4:3 자르기와 거울 반전을 반영)
// 점 번호 지도: https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker (canonical face model)
export function drawStickers(ctx, kind, faces, toView) {
  for (const lm of faces) {
    const P = (i) => toView(lm[i]);                       // i번 점의 화면 좌표
    const L = P(234), R = P(454);                         // 234·454: 얼굴 왼쪽·오른쪽 끝(귀 근처)
    const faceW = Math.hypot(R.x - L.x, R.y - L.y);       // 얼굴 폭 = 모든 스티커 크기의 기준 (가까이 가면 커짐)
    // 두 눈 중심: 33·133 = 한쪽 눈 양끝, 362·263 = 다른 쪽 눈 양끝
    // 화면이 거울(좌우 반전)이라 랜드마크 번호의 "왼쪽 눈"이 화면에서는 오른쪽에 있음.
    //   번호대로 각도를 재면 180°가 나와 스티커가 뒤집힘 (실제 버그, DEVLOG 참고) → 화면 x 좌표로 왼쪽·오른쪽을 다시 정함
    const e1 = mid(P(33), P(133)), e2 = mid(P(362), P(263));
    const [eL, eR] = e1.x <= e2.x ? [e1, e2] : [e2, e1];
    const ang = Math.atan2(eR.y - eL.y, eR.x - eL.x);     // 고개 기울기(라디안). 똑바로면 0

    if (kind === 'glasses') {
      const r = Math.hypot(P(33).x - P(133).x, P(33).y - P(133).y) * 0.85; // 렌즈 반지름 = 눈 길이 기준
      ctx.save(); ctx.lineWidth = Math.max(3, faceW * 0.035); ctx.strokeStyle = '#212529'; ctx.fillStyle = 'rgba(255,255,255,.12)';
      for (const e of [eL, eR]) { ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); } // [Canvas] 원 두 개
      ctx.beginPath();                                    // [Canvas] 코받침: 두 렌즈 안쪽 끝을 살짝 위로 휜 곡선으로 연결
      ctx.moveTo(eL.x + Math.cos(ang) * r, eL.y + Math.sin(ang) * r);
      ctx.quadraticCurveTo((eL.x + eR.x) / 2, (eL.y + eR.y) / 2 - r * 0.25, eR.x - Math.cos(ang) * r, eR.y - Math.sin(ang) * r);
      ctx.stroke(); ctx.restore();
    } else if (kind === 'cat') {
      const top = P(10);                                  // 10: 이마 위쪽 가운데
      // [Canvas] 좌표계를 이마 위치로 옮기고 고개 각도만큼 돌림 → 아래 좌표는 "얼굴 기준"으로 생각하면 됨 (y가 음수면 위쪽)
      ctx.save(); ctx.translate(top.x, top.y); ctx.rotate(ang);
      for (const s of [-1, 1]) {                          // s = -1 왼쪽 귀, +1 오른쪽 귀
        const x = s * faceW * 0.34, y0 = -faceW * 0.28, base = faceW * 0.4, hgt = faceW * 0.5; // 이마보다 위에서 시작해 머리카락 위로 올라오게
        tri(ctx, x - base / 2, y0, x + base / 2, y0, x + s * base * 0.18, y0 - hgt, '#343a40');            // 바깥 귀(어두운색)
        tri(ctx, x - base / 4, y0 - faceW * 0.03, x + base / 4, y0 - faceW * 0.03, x + s * base * 0.12, y0 - hgt * 0.72, '#ffa8c5'); // 안쪽 귀(분홍)
      }
      ctx.restore();
      const nose = P(4);                                  // 4: 코끝 → 수염 시작점
      ctx.save(); ctx.strokeStyle = 'rgba(33,37,41,.75)'; ctx.lineWidth = Math.max(2, faceW * 0.012); ctx.lineCap = 'round';
      for (const s of [-1, 1]) for (const dy of [-0.04, 0, 0.04]) { // 양쪽에 세 가닥씩, 바깥으로 살짝 퍼지게
        ctx.beginPath(); ctx.moveTo(nose.x + s * faceW * 0.12, nose.y + faceW * dy);
        ctx.lineTo(nose.x + s * faceW * 0.42, nose.y + faceW * dy * 2.2); ctx.stroke();
      }
      ctx.restore();
    } else if (kind === 'angry') {
      // 빠직: 이마 오른쪽 위에 만화식 핏줄 표시(💢) + "빠직!" 글자
      const top = P(10);
      // [Canvas] 이마 위치로 옮기고 고개 각도만큼 돌린 뒤, 얼굴 기준으로 오른쪽 위(관자놀이 쪽)로 이동
      ctx.save(); ctx.translate(top.x, top.y); ctx.rotate(ang); ctx.translate(faceW * 0.32, -faceW * 0.04);
      const s = faceW * 0.22, g = s * 0.3;                // s = 표시 반 크기, g = 가운데 십자 틈
      ctx.strokeStyle = '#e03131'; ctx.lineWidth = Math.max(4, s * 0.4); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // 💢 모양 = "ㄱ"자로 꺾인 조각 4개를 90°씩 돌려 배치 (가운데에 십자 틈이 생김)
      //   조각 = (g, -s)에서 출발해 꺾이는 점(g, -g) 쪽으로 휘었다가 (s, -g)로 끝나는 곡선
      //   (처음엔 가늘고 작아서 별처럼 보였음 → 크기·굵기를 키움)
      for (let k = 0; k < 4; k++) {
        ctx.save(); ctx.rotate((k * Math.PI) / 2);
        ctx.beginPath(); ctx.moveTo(g, -s); ctx.quadraticCurveTo(g, -g, s, -g); ctx.stroke(); // [Canvas] 2차 베지어 곡선
        ctx.restore();
      }
      // "빠직!" 글자: 흰 글자에 빨간 테두리 (만화 효과음 느낌), 살짝 기울임
      ctx.rotate(-0.25);
      ctx.font = `900 ${Math.round(faceW * 0.2)}px system-ui, "Malgun Gothic", sans-serif`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(3, faceW * 0.04); ctx.strokeStyle = '#c92a2a'; ctx.fillStyle = '#fff';
      ctx.strokeText('빠직!', s * 1.1, -s * 1.3); ctx.fillText('빠직!', s * 1.1, -s * 1.3); // 테두리 먼저, 그 위에 채우기
      ctx.restore();
    } else if (kind === 'blush') {
      for (const i of [50, 280]) {                        // 50·280: 양쪽 볼
        const c = P(i), r = faceW * 0.16;
        // [Canvas] 가운데는 진하고 바깥은 투명해지는 원형 그라데이션 → 번지는 볼터치
        const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
        g.addColorStop(0, 'rgba(255,92,138,.7)'); g.addColorStop(1, 'rgba(255,92,138,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); // 두 점의 가운데
// [Canvas] 세 점으로 채운 삼각형
function tri(ctx, x1, y1, x2, y2, x3, y3, fill) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
