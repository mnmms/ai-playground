// MediaPipe Tasks Vision: 셀피 분할(배경 바꾸기)과 얼굴 랜드마크(스티커)
// 모델은 처음 고를 때 한 번만 내려받고, 서비스 워커가 캐시해 두어 다음부터는 오프라인에서도 동작합니다.
const VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.1.0';
const SEG_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

let lib, fileset;
async function vision() {
  lib ??= await import(`${VISION}/vision_bundle.mjs`);
  fileset ??= await lib.FilesetResolver.forVisionTasks(`${VISION}/wasm`);
  return lib;
}

// GPU가 안 되는 환경(일부 브라우저·가상 머신)이면 CPU로 다시 만듦
async function create(Task, options) {
  try {
    return { task: await Task.createFromOptions(fileset, { ...options, baseOptions: { ...options.baseOptions, delegate: 'GPU' } }), delegate: 'GPU' };
  } catch {
    return { task: await Task.createFromOptions(fileset, { ...options, baseOptions: { ...options.baseOptions, delegate: 'CPU' } }), delegate: 'CPU' };
  }
}

export async function loadSegmenter() {
  const { ImageSegmenter } = await vision();
  return create(ImageSegmenter, { baseOptions: { modelAssetPath: SEG_MODEL }, runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false });
}

export async function loadFace() {
  const { FaceLandmarker } = await vision();
  return create(FaceLandmarker, { baseOptions: { modelAssetPath: FACE_MODEL }, runningMode: 'VIDEO', numFaces: 4 });
}

// ── 배경 ─────────────────────────────────────────────
const maskCanvas = document.createElement('canvas');
const personCanvas = document.createElement('canvas');

// 사람 영역만 남긴 전체 프레임(personCanvas)을 만듦. mask: MPMask (사람일 확률 0~1)
export function cutPerson(video, mask) {
  const w = mask.width, h = mask.height, prob = mask.getAsFloat32Array();
  if (maskCanvas.width !== w || maskCanvas.height !== h) { maskCanvas.width = w; maskCanvas.height = h; }
  const mctx = maskCanvas.getContext('2d');
  const img = mctx.createImageData(w, h);
  for (let i = 0; i < prob.length; i++) {
    // 경계를 조금 또렷하게: 0.3 아래는 투명, 0.7 위는 불투명
    const a = Math.min(1, Math.max(0, (prob[i] - 0.3) / 0.4));
    img.data[i * 4 + 3] = a * 255;
  }
  mctx.putImageData(img, 0, 0);
  const vw = video.videoWidth, vh = video.videoHeight;
  if (personCanvas.width !== vw || personCanvas.height !== vh) { personCanvas.width = vw; personCanvas.height = vh; }
  const p = personCanvas.getContext('2d');
  p.globalCompositeOperation = 'source-over';
  p.clearRect(0, 0, vw, vh);
  p.drawImage(video, 0, 0, vw, vh);
  p.globalCompositeOperation = 'destination-in';
  p.drawImage(maskCanvas, 0, 0, vw, vh);
  p.globalCompositeOperation = 'source-over';
  return personCanvas;
}

// 배경 그리기. drawFrame(ctx, source, filter): 원본 프레임을 잘라 좌우 반전해 그리는 함수
export function drawBackground(ctx, kind, w, h, drawFrame, video) {
  if (kind === 'blur') {
    ctx.save(); ctx.filter = 'blur(14px)'; drawFrame(ctx, video); ctx.restore();
  } else if (kind === 'pastel') {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#ffd6e7'); g.addColorStop(0.5, '#e5dbff'); g.addColorStop(1, '#c5f6fa');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  } else if (kind === 'studio') {
    const g = ctx.createRadialGradient(w / 2, h * 0.45, h * 0.1, w / 2, h / 2, w * 0.75);
    g.addColorStop(0, '#f1f3f5'); g.addColorStop(1, '#adb5bd');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
}

// ── 스티커 ───────────────────────────────────────────
// toView(lm): 정규화 좌표(전체 프레임 기준) → 화면 좌표 {x, y}
export function drawStickers(ctx, kind, faces, toView) {
  for (const lm of faces) {
    const P = (i) => toView(lm[i]);
    const L = P(234), R = P(454);                         // 얼굴 왼쪽·오른쪽 끝
    const faceW = Math.hypot(R.x - L.x, R.y - L.y);
    // 두 눈 중심. 화면이 거울(좌우 반전)이라 랜드마크 번호의 좌우와 화면의 좌우가 바뀌므로, 화면 x 기준으로 다시 정함
    const e1 = mid(P(33), P(133)), e2 = mid(P(362), P(263));
    const [eL, eR] = e1.x <= e2.x ? [e1, e2] : [e2, e1];
    const ang = Math.atan2(eR.y - eL.y, eR.x - eL.x);     // 얼굴 기울기 (똑바로면 0)
    if (kind === 'glasses') {
      const r = Math.hypot(P(33).x - P(133).x, P(33).y - P(133).y) * 0.85;
      ctx.save(); ctx.lineWidth = Math.max(3, faceW * 0.035); ctx.strokeStyle = '#212529'; ctx.fillStyle = 'rgba(255,255,255,.12)';
      for (const e of [eL, eR]) { ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      const a = 0.25;
      ctx.beginPath();
      ctx.moveTo(eL.x + Math.cos(ang) * r, eL.y + Math.sin(ang) * r);
      ctx.quadraticCurveTo((eL.x + eR.x) / 2, (eL.y + eR.y) / 2 - r * a, eR.x - Math.cos(ang) * r, eR.y - Math.sin(ang) * r);
      ctx.stroke(); ctx.restore();
    } else if (kind === 'cat') {
      const top = P(10);                                    // 이마 위
      ctx.save(); ctx.translate(top.x, top.y); ctx.rotate(ang);
      for (const s of [-1, 1]) {
        // 귀는 이마(10번) 위쪽, 얼굴 폭 기준 크기 (머리카락 위로 올라오게)
        const x = s * faceW * 0.34, y0 = -faceW * 0.28, base = faceW * 0.4, hgt = faceW * 0.5;
        tri(ctx, x - base / 2, y0, x + base / 2, y0, x + s * base * 0.18, y0 - hgt, '#343a40');
        tri(ctx, x - base / 4, y0 - faceW * 0.03, x + base / 4, y0 - faceW * 0.03, x + s * base * 0.12, y0 - hgt * 0.72, '#ffa8c5');
      }
      ctx.restore();
      // 수염
      const nose = P(4);
      ctx.save(); ctx.strokeStyle = 'rgba(33,37,41,.75)'; ctx.lineWidth = Math.max(2, faceW * 0.012); ctx.lineCap = 'round';
      for (const s of [-1, 1]) for (const dy of [-0.04, 0, 0.04]) {
        ctx.beginPath(); ctx.moveTo(nose.x + s * faceW * 0.12, nose.y + faceW * dy);
        ctx.lineTo(nose.x + s * faceW * 0.42, nose.y + faceW * dy * 2.2); ctx.stroke();
      }
      ctx.restore();
    } else if (kind === 'blush') {
      for (const i of [50, 280]) {
        const c = P(i), r = faceW * 0.16;
        const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
        g.addColorStop(0, 'rgba(255,92,138,.7)'); g.addColorStop(1, 'rgba(255,92,138,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
function tri(ctx, x1, y1, x2, y2, x3, y3, fill) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
