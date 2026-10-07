// app.js — 카메라, 화면 그리기, 촬영·합성·저장, PWA 등록
//
// 주석의 [ ] 표시는 그 기능이 어디에서 온 것인지입니다.
//   [Web API]    브라우저 기본 기능 (라이브러리 아님). 예: getUserMedia, requestAnimationFrame, Web Share
//   [Canvas]     브라우저 기본 Canvas 2D API
//   [PWA]        Progressive Web App 표준 (Service Worker, 설치 이벤트)
//   [MediaPipe]  effects.js를 거쳐 쓰는 Google MediaPipe Tasks Vision
//   [JS]         JavaScript 언어 기능
// 프레임워크(React 등)와 빌드 도구는 쓰지 않았습니다. 브라우저 API가 그대로 보이게 하려는 선택입니다.

import { loadSegmenter, loadFace, cutPerson, drawBackground, drawStickers } from './effects.js'; // [JS] ES 모듈

const $ = (s) => document.querySelector(s);               // [Web API] CSS 선택자로 요소 찾기 (짧게 쓰려고)
const video = $('#video'), view = $('#view');
const ctx = view.getContext('2d');                        // [Canvas] 화면에 보이는 캔버스. 모든 그림은 여기에 그림
const SHOT_W = 640, SHOT_H = 480;                         // 한 컷 크기 (4:3, 인생네컷 사진 비율에 가깝게)
view.width = SHOT_W; view.height = SHOT_H;                // [Canvas] 캔버스의 실제 픽셀 크기 (화면 표시 크기는 CSS가 정함)

// 사용자가 고른 옵션 (버튼과 1:1)
//   device: 'auto'(GPU 먼저, 안 되면 CPU) / 'CPU'(CPU만) — 폰 CPU 기준 성능을 직접 재 보려고 둔 옵션
const state = { bg: 'none', sticker: 'none', layout: 'strip', frame: '#16181d', delay: 3, device: 'auto' };
const models = { seg: null, face: null };                 // { task, delegate } 또는 'loading' 또는 null
let loadError = '';                                       // 모델 불러오기 실패 문구 (fps 갱신에 덮이지 않게 따로 보관, DEVLOG 이슈 2)
const timing = { seg: 0, face: 0 };                       // 모델별 한 프레임 처리 시간(ms, 이동 평균)
let busy = false;                                         // 촬영 중에는 옵션 변경·재촬영 막기

// ── 1. 카메라 켜기 ───────────────────────────────────────
async function startCamera() {
  // [Web API] getUserMedia는 "보안 컨텍스트"(https:// 또는 localhost)에서만 존재함.
  //   파일을 더블클릭해 열거나 http://<IP>로 열면 navigator.mediaDevices 자체가 없음
  if (!navigator.mediaDevices?.getUserMedia) {
    return showMsg('이 브라우저에서는 카메라를 쓸 수 없습니다. HTTPS 주소나 localhost에서 열어 주세요.');
  }
  try {
    // [Web API] MediaDevices.getUserMedia(constraints): 카메라·마이크 스트림 요청. 처음이면 권한 창이 뜸
    //   facingMode 'user' = 전면(셀카) 카메라
    //   width/height의 ideal = "가능하면 이 크기" (못 맞춰도 실패하지 않고 가까운 크기를 줌. exact를 쓰면 실패할 수 있음)
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false,
    });
    video.srcObject = stream;                             // [Web API] <video>에 카메라 스트림 연결 (화면에는 숨겨 둠)
    await video.play();
    showMsg('');
    $('#shoot').disabled = false;
    requestAnimationFrame(loop);                          // 그리기 시작
  } catch (e) {
    // [Web API] 실패 원인은 DOMException의 name으로 구분함
    const why = {
      NotAllowedError: '카메라 권한이 거부되었습니다. 주소창의 카메라 아이콘에서 허용해 주세요.',
      NotFoundError: '연결된 카메라가 없습니다.',
      NotReadableError: '다른 앱이 카메라를 쓰고 있습니다. 그 앱을 닫고 새로고침해 주세요.',
    }[e.name] ?? `카메라를 켜지 못했습니다 (${e.name}).`;
    showMsg(why);
  }
}
const showMsg = (t) => { $('#msg').textContent = t; $('#msg').hidden = !t; };

// ── 2. 자르기·거울 반전 ──────────────────────────────────
// 카메라 비율(16:9, 4:3 …)은 기기마다 달라서, 가운데를 4:3으로 잘라 씀
function cropRect() {
  const vw = video.videoWidth, vh = video.videoHeight, target = SHOT_W / SHOT_H;
  return vw / vh > target
    ? { sx: (vw - vh * target) / 2, sy: 0, sw: vh * target, sh: vh }   // 더 넓으면 좌우를 자름
    : { sx: 0, sy: (vh - vw / target) / 2, sw: vw, sh: vw / target };  // 더 길면 위아래를 자름
}
// source(비디오 또는 사람만 오린 캔버스)를 4:3으로 잘라 좌우 반전해 그림
function drawFrame(c, source) {
  const { sx, sy, sw, sh } = cropRect();
  // [Canvas] 오른쪽 끝으로 옮긴 뒤 x축을 -1배 → 좌우 반전. 셀카는 거울처럼 보여야 자연스러움
  c.save(); c.translate(SHOT_W, 0); c.scale(-1, 1);
  c.drawImage(source, sx, sy, sw, sh, 0, 0, SHOT_W, SHOT_H);           // [Canvas] 원본의 (sx,sy,sw,sh) 영역을 캔버스 전체에 그림
  c.restore();
}
// [MediaPipe] 랜드마크 좌표(원본 프레임 기준 0~1) → 화면 캔버스 좌표. 자르기와 좌우 반전을 똑같이 적용해야 위치가 맞음
function toView(p) {
  const { sx, sy, sw } = cropRect(), k = SHOT_W / sw;
  return { x: SHOT_W - (p.x * video.videoWidth - sx) * k, y: (p.y * video.videoHeight - sy) * k };
}

// ── 3. 매 프레임 그리기 ──────────────────────────────────
let lastTs = 0, frames = 0, fpsAt = performance.now(), fps = 0;
const ema = (old, v) => (old ? old * 0.9 + v * 0.1 : v);  // 이동 평균: 값이 프레임마다 튀지 않게
function loop() {
  // [Web API] requestAnimationFrame: 다음 화면 갱신 직전에 호출 (보통 초당 60번).
  //   탭이 안 보이면 자동으로 멈춰 배터리를 아낌. setInterval보다 부드러움
  requestAnimationFrame(loop);
  if (video.readyState < 2) return;                       // [Web API] 아직 첫 프레임이 없으면 건너뜀
  // [MediaPipe] VIDEO 모드는 프레임 시각(ms)이 반드시 계속 커져야 함. 같은 값이 두 번 들어가면 오류
  const ts = Math.max(performance.now(), lastTs + 1); lastTs = ts;

  const seg = state.bg !== 'none' && models.seg?.task;
  if (seg) {
    drawBackground(ctx, state.bg, SHOT_W, SHOT_H, drawFrame, video);   // 1) 배경 먼저
    const t0 = performance.now();
    const r = seg.segmentForVideo(video, ts);              // [MediaPipe] 이 프레임의 "사람일 확률" 마스크 계산
    const mask = r.confidenceMasks?.[0];
    if (mask) drawFrame(ctx, cutPerson(video, mask));      // 2) 사람만 오려서 위에 얹음
    r.close?.();                                           // [MediaPipe] 결과가 잡고 있는 메모리(GPU 텍스처 등) 해제. 안 하면 메모리가 계속 늘어남
    timing.seg = ema(timing.seg, performance.now() - t0);
  } else {
    drawFrame(ctx, video);                                 // 효과 없음: 카메라 화면만
  }
  const face = state.sticker !== 'none' && models.face?.task;
  if (face) {
    const t0 = performance.now();
    const r = face.detectForVideo(video, ts);              // [MediaPipe] 얼굴마다 점 478개 좌표
    timing.face = ema(timing.face, performance.now() - t0);
    drawStickers(ctx, state.sticker, r.faceLandmarks ?? [], toView); // 3) 그 위에 스티커
  }

  // 1초마다 fps(초당 그린 프레임 수) 계산해 표시
  frames++;
  const now = performance.now();
  if (now - fpsAt > 1000) { fps = Math.round((frames * 1000) / (now - fpsAt)); frames = 0; fpsAt = now; renderStatus(); }
}

// 상태 줄: "30 fps · 배경 CPU 12ms · 얼굴 CPU 18ms"
//   ms = 모델이 한 프레임을 처리하는 데 걸린 시간. 33ms를 넘으면 30fps를 못 냄 (CPU/GPU 비교용)
function renderStatus() {
  const parts = [`${fps} fps`];
  for (const [k, label] of [['seg', '배경'], ['face', '얼굴']]) {
    const m = models[k];
    if (m === 'loading') parts.push(`${label} 모델 불러오는 중…`);
    else if (m?.task) parts.push(`${label} ${m.delegate}${timing[k] ? ` ${timing[k].toFixed(0)}ms` : ''}`);
  }
  $('#status').textContent = [...parts, loadError].filter(Boolean).join(' · ');
}

// 모델이 아직 없으면 불러옴 (효과를 처음 고를 때 한 번)
async function ensure(kind) {
  if (models[kind]) return;
  models[kind] = 'loading'; loadError = ''; renderStatus();
  try {
    models[kind] = await (kind === 'seg' ? loadSegmenter(state.device) : loadFace(state.device));
    timing[kind] = 0;
  } catch (e) {
    models[kind] = null;
    loadError = `모델을 불러오지 못했습니다 (${e.message ?? e}). 인터넷 연결을 확인해 주세요.`;
  }
  renderStatus();
}

// 처리 장치를 바꾸면 이미 만든 모델을 닫고, 쓰고 있던 효과는 새 장치로 다시 만듦
function resetModels() {
  for (const k of ['seg', 'face']) {
    if (models[k]?.task) models[k].task.close();          // [MediaPipe] 작업 객체가 잡은 메모리·GPU 자원 해제
    models[k] = null; timing[k] = 0;
  }
  if (state.bg !== 'none') ensure('seg');
  if (state.sticker !== 'none') ensure('face');
}

// ── 4. 옵션 버튼 ─────────────────────────────────────────
// 줄(.row)마다 클릭 하나만 듣고, 눌린 버튼의 data-v 값을 state에 넣음 (이벤트 위임)
for (const row of document.querySelectorAll('.row')) {
  row.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || busy) return;
    row.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); // 접근성 속성으로 "선택됨" 표시 (CSS도 이걸 보고 색을 바꿈)
    const g = row.dataset.group, v = b.dataset.v;
    state[g] = g === 'delay' ? Number(v) : v;
    if (g === 'bg' && v !== 'none') ensure('seg');
    if (g === 'sticker' && v !== 'none') ensure('face');
    if (g === 'device') resetModels();
  });
}

// ── 5. 촬영 ──────────────────────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); // [JS] 기다리기 (async 함수 안에서 await sleep(1000))
async function countdown(n) {
  const el = $('#count'); el.hidden = false;
  for (let i = n; i > 0; i--) { el.textContent = i; await sleep(1000); }
  el.hidden = true;
}
// 플래시: 흰 막을 순간 불투명하게 했다가 CSS transition으로 서서히 사라지게
//   requestAnimationFrame을 두 번 거치는 이유: 브라우저가 "불투명" 상태를 한 번 그린 뒤에 클래스를 빼야 전환 효과가 보임
function flash() { const f = $('#flash'); f.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('on'))); }

let shots = [];
async function shoot() {
  if (busy) return;
  busy = true; $('#shoot').disabled = true; $('#result').hidden = true;
  shots = [];
  const slots = [...document.querySelectorAll('#thumbs li')];
  slots.forEach((li) => { li.style.backgroundImage = ''; li.classList.remove('done'); });
  for (let i = 0; i < 4; i++) {
    $('#shoot').textContent = `${i + 1} / 4`;
    await countdown(state.delay);
    // [Canvas] 그 순간 화면 캔버스를 새 캔버스에 복사 = 한 컷. 화면에 보이던 효과가 그대로 찍힘
    const c = document.createElement('canvas'); c.width = SHOT_W; c.height = SHOT_H;
    c.getContext('2d').drawImage(view, 0, 0);
    shots.push(c); flash();
    // [Canvas] toDataURL: 캔버스를 이미지 주소(data:)로 → 아래 미리보기 칸 배경으로 씀 (작게, JPEG 70%)
    slots[i].style.backgroundImage = `url(${c.toDataURL('image/jpeg', 0.7)})`; slots[i].classList.add('done');
    await sleep(500);
  }
  await compose();
  $('#shoot').textContent = '네 컷 찍기';
  busy = false; $('#shoot').disabled = false;
}

// ── 6. 네 컷 합성·저장 ───────────────────────────────────
async function compose() {
  // 배치 계산: 여백 P, 컷 사이 간격 G, 아래 글자 영역 FOOT
  const P = 28, G = 14, FOOT = 120, grid = state.layout === 'grid';
  const cols = grid ? 2 : 1, rows = grid ? 2 : 4;
  const W = P * 2 + cols * SHOT_W + (cols - 1) * G, H = P + rows * SHOT_H + (rows - 1) * G + FOOT;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = state.frame; x.fillRect(0, 0, W, H);      // [Canvas] 프레임 배경색
  shots.forEach((s, i) => {                               // i번째 컷의 위치 = (열, 행)으로 계산
    const cx = P + (i % cols) * (SHOT_W + G), cy = P + Math.floor(i / cols) * (SHOT_H + G);
    x.drawImage(s, cx, cy);
  });
  // 글자색은 프레임 밝기로 자동 결정 (어두운 프레임 → 흰 글자)
  const dark = luminance(state.frame) < 0.5;
  x.fillStyle = dark ? '#f8f9fa' : '#212529'; x.textAlign = 'center';
  x.font = '800 44px system-ui, "Malgun Gothic", sans-serif'; // [Canvas] CSS font 문법
  x.fillText('AI 네컷', W / 2, H - FOOT / 2 + 6);
  const d = new Date();
  x.font = '500 22px system-ui, sans-serif'; x.globalAlpha = 0.7;
  x.fillText(`${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`, W / 2, H - FOOT / 2 + 40);
  x.globalAlpha = 1;

  // [Canvas] toBlob: 캔버스를 PNG 파일 데이터로 (toDataURL보다 메모리를 덜 씀)
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  // [Web API] createObjectURL: 메모리 속 파일에 임시 주소를 붙임 → <img>로 보여 주고 <a download>로 저장
  const url = URL.createObjectURL(blob);
  const name = `ai-4cut-${d.toISOString().slice(0, 19).replace(/[-:T]/g, '')}.png`;
  $('#out').src = url;
  $('#save').href = url; $('#save').download = name;      // download 속성: 링크를 누르면 이동하지 않고 이 이름으로 저장
  // [Web API] Web Share API: 폰의 공유 시트(카톡·인스타 등)로 파일 보내기.
  //   파일 공유를 지원하는 기기에서만 버튼을 보여 줌 (데스크톱 브라우저는 대부분 미지원)
  const file = new File([blob], name, { type: 'image/png' });
  const share = $('#share');
  share.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
  share.onclick = () => navigator.share({ files: [file], title: 'AI 네컷' }).catch(() => {}); // 사용자가 취소해도 오류로 보지 않음
  $('#result').hidden = false;
  $('#result').scrollIntoView({ behavior: 'smooth' });
}
// 색 밝기(0~1): 사람 눈이 초록을 가장 밝게 느끼는 비율로 가중 평균
function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

$('#shoot').addEventListener('click', shoot);
$('#again').addEventListener('click', () => { $('#result').hidden = true; window.scrollTo({ top: 0, behavior: 'smooth' }); });

// ── 7. PWA ───────────────────────────────────────────────
// [PWA] 서비스 워커 등록: sw.js가 백그라운드에서 요청을 가로채 캐시 → 오프라인 동작 (sw.js 주석 참고)
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// [PWA] beforeinstallprompt: 브라우저가 "설치 가능"이라고 판단하면 발생 (Chrome·Edge·Android. iOS Safari는 없음)
//   기본 설치 안내를 막아 두었다가(preventDefault) 화면의 "앱 설치" 버튼을 누를 때 띄움
let installEvt;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('#install').hidden = false; });
$('#install').addEventListener('click', async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#install').hidden = true; });

startCamera();
