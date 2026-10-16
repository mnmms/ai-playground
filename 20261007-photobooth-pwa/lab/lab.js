// lab.js — 모델 실험실: js/ai/*의 모델 코드만 불러 사진·카메라에 돌려 보기 [MediaPipe + Canvas + Web API]
//
// 앱(main.js)과 따로 돌아갑니다. 쓰는 것: ai/config.js(값) · ai/vision.js(모델 만들기) · ai/segmentation.js(오려 내기·배경) · ai/face-stickers.js(스티커)
// 모델 코드를 고치고 이 페이지를 새로고침하면 바로 결과가 보입니다. 앱의 카메라·옵션 코드와 섞이지 않음.

import { AI_CONFIG } from '../js/ai/config.js';
import { loadSegmenter, loadFace } from '../js/ai/vision.js';
import { cutPerson, drawBackground } from '../js/ai/segmentation.js';
import { drawFaceStickers } from '../js/ai/face-stickers.js';

const $ = (s) => document.querySelector(s);
const W = 640, H = 480;
const out = $('#out'), ctx = out.getContext('2d');
const state = { kind: 'seg', view: { seg: 'cutout', face: 'points' }, device: 'auto', source: null, camera: false };

let ts = 0;                                               // [MediaPipe] VIDEO 모드는 시각 값이 계속 커져야 함
const tasks = {};                                         // 만든 모델: 'seg-IMAGE' · 'seg-VIDEO' · 'face-<장치>-<얼굴 수>'
const ms = { seg: 0, face: 0 };                           // 처리 시간(ms, 이동 평균)
const ema = (old, v) => (old ? old * 0.8 + v * 0.2 : v);

// ── 입력: 사진 또는 카메라 ──
const video = document.createElement('video'); video.playsInline = true; video.muted = true;
let stream = null;
$('#file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  stopCamera();
  // [Web API] createImageBitmap: 파일 → 그릴 수 있는 이미지 (MediaPipe·Canvas 모두 받음. <img>의 decode()와 달리 화면이 안 그려지는 상태에서도 끝남)
  state.source = await createImageBitmap(f); run();
});
async function startCamera() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
  } catch (e) { return setStat(`카메라를 켜지 못했습니다 (${e.name}). 사진을 올려 쓰세요.`); }
  video.srcObject = stream; await video.play();
  state.source = video; state.camera = true; setCamButton(); loop();
}
function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null;
  if (state.camera) state.source = null;
  state.camera = false; setCamButton();
}
const setCamButton = () => { $('#cam').textContent = state.camera ? '카메라 끄기' : '카메라 켜기'; $('#cam').setAttribute('aria-pressed', String(state.camera)); };
$('#cam').addEventListener('click', () => (state.camera ? stopCamera() : startCamera()));

// ── 모델 만들기 (처음 한 번, 장치·얼굴 수가 바뀌면 다시) ──
//   이름 = "무슨 모델|장치|얼굴 수". 장치나 얼굴 수가 바뀌면 이름이 달라져 새로 만듦 (이전 것은 resetTasks가 닫음)
async function task(name) {
  if (tasks[name]) return tasks[name];
  setStat('모델을 불러오는 중…');
  const [base] = name.split('|');
  const t = base === 'seg-IMAGE' ? await loadSegmenter(state.device, 'IMAGE')
    : base === 'seg-VIDEO' ? await loadSegmenter(state.device, 'VIDEO')
    : await loadFace(state.device);
  return (tasks[name] = t);                               // { task, delegate }
}
const taskKey = () => `${state.kind === 'seg' ? (state.camera ? 'seg-VIDEO' : 'seg-IMAGE') : 'face'}|${state.device}|${AI_CONFIG.face.numFaces}`;
function resetTasks() { for (const k of Object.keys(tasks)) { tasks[k].task.close?.(); delete tasks[k]; } run(); }

// ── 그리기 ──
const srcSize = () => { const s = state.source; return s.videoWidth ? [s.videoWidth, s.videoHeight] : [s.naturalWidth || s.width, s.naturalHeight || s.height]; };
// 입력을 4:3 화면에 맞춰(contain) 그림. 거울 반전 없음 (앱과 달리 있는 그대로)
function fit() { const [w, h] = srcSize(), k = Math.min(W / w, H / h); return { x: (W - w * k) / 2, y: (H - h * k) / 2, w: w * k, h: h * k }; }
const drawFit = (c, src) => { const r = fit(); c.drawImage(src, r.x, r.y, r.w, r.h); };
const toView = (p) => { const r = fit(); return { x: r.x + p.x * r.w, y: r.y + p.y * r.h }; };   // 0~1 좌표 → 캔버스 좌표
function checker() {                                      // 투명한 곳이 보이도록 바둑판 배경
  for (let y = 0; y < H; y += 20) for (let x = 0; x < W; x += 20) { ctx.fillStyle = (x + y) / 20 % 2 ? '#3a3f49' : '#2b2f37'; ctx.fillRect(x, y, 20, 20); }
}
function showMask(mask) {                                 // 사람일 확률 → 회색 그림 (밝을수록 사람)
  const w = mask.width, h = mask.height, prob = mask.getAsFloat32Array();
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const img = c.getContext('2d').createImageData(w, h);
  for (let i = 0; i < prob.length; i++) { const v = prob[i] * 255; img.data.set([v, v, v, 255], i * 4); }
  c.getContext('2d').putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true; drawFit(ctx, c);      // 마스크 크기(예: 256×256)를 입력 비율로 늘려 그림
}

async function run() {
  if (!state.source) return;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const { task: t, delegate } = await task(taskKey());
  const t0 = performance.now(), time = Math.max(performance.now(), ts + 1); ts = time;
  const view = state.view[state.kind];
  if (state.kind === 'seg') {
    const r = state.camera ? t.segmentForVideo(state.source, time) : t.segment(state.source);
    const mask = r.confidenceMasks?.[0];
    if (mask) {
      if (view === 'original') drawFit(ctx, state.source);
      else if (view === 'mask') showMask(mask);
      else {
        const person = cutPerson(state.source, mask);     // 사람만 남긴 전체 프레임
        if (view === 'cutout') checker(); else drawBackground(ctx, view, W, H, drawFit, state.source);
        drawFit(ctx, person);
      }
    }
    r.close?.();                                          // [MediaPipe] 결과 메모리 해제
    ms.seg = ema(ms.seg, performance.now() - t0);
    setStat(`배경 분할 · ${delegate} · ${ms.seg.toFixed(0)}ms · 마스크 ${mask?.width}×${mask?.height}`);
  } else {
    const r = t.detectForVideo(state.source, time);       // 사진도 같은 함수로 (시각 값만 계속 커지면 됨)
    drawFit(ctx, state.source);
    const faces = r.faceLandmarks ?? [];
    if (view === 'points') {
      ctx.fillStyle = '#ff6b9a';
      for (const lm of faces) for (const p of lm) { const v = toView(p); ctx.fillRect(v.x - 1, v.y - 1, 2.5, 2.5); }
    } else drawFaceStickers(ctx, view, faces, toView);
    ms.face = ema(ms.face, performance.now() - t0);
    setStat(`얼굴 랜드마크 · ${delegate} · ${ms.face.toFixed(0)}ms · 얼굴 ${faces.length}명`);
  }
}
function loop() { if (!state.camera) return; run().finally(() => requestAnimationFrame(loop)); }   // 카메라: 끝나면 다음 프레임
const setStat = (t) => { $('#stat').textContent = t; };

// ── 컨트롤 ──
function group(sel, onPick) {
  $(sel).addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    $(sel).querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    onPick(b.dataset.v);
  });
}
group('#kind', (v) => { state.kind = v; $('#views-seg').hidden = v !== 'seg'; $('#views-face').hidden = v !== 'face'; run(); });
group('#views-seg', (v) => { state.view.seg = v; run(); });
group('#views-face', (v) => { state.view.face = v; run(); });
group('#device', (v) => { state.device = v; resetTasks(); });

// 값 슬라이더: AI_CONFIG(바꿀 수 있는 객체)를 직접 바꿈 → 다음 프레임부터 segmentation.js·vision.js가 새 값을 읽음
const sliders = [
  ['#mLow', '#mLowV', () => AI_CONFIG.mask.low, (v) => { AI_CONFIG.mask.low = Math.min(v, AI_CONFIG.mask.high - 0.01); }],
  ['#mHigh', '#mHighV', () => AI_CONFIG.mask.high, (v) => { AI_CONFIG.mask.high = Math.max(v, AI_CONFIG.mask.low + 0.01); }],
  ['#blur', '#blurV', () => AI_CONFIG.background.blurPx, (v) => { AI_CONFIG.background.blurPx = v; }],
  ['#faces', '#facesV', () => AI_CONFIG.face.numFaces, (v) => { AI_CONFIG.face.numFaces = v; }],
];
function showCfg() {
  for (const [i, o, get] of sliders) { $(i).value = get(); $(o).textContent = get(); }
  // 지금 값을 config.js에 붙여넣을 수 있는 형태로
  $('#cfg').textContent = `mask: { low: ${AI_CONFIG.mask.low}, high: ${AI_CONFIG.mask.high} },\nbackground: { blurPx: ${AI_CONFIG.background.blurPx}, … },\nface: { numFaces: ${AI_CONFIG.face.numFaces} },`;
}
for (const [i, , , set] of sliders) {
  $(i).addEventListener('input', (e) => { set(Number(e.target.value)); showCfg(); if (i === '#faces') resetTasks(); else run(); });
}
showCfg();
