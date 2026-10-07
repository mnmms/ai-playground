// app.js — 카메라, 화면 그리기, 피사체, 촬영·네컷 판, PWA 등록
//
// 주석의 [ ] 표시는 그 기능이 어디에서 온 것인지입니다.
//   [Web API]    브라우저 기본 기능 (라이브러리 아님). 예: getUserMedia, requestAnimationFrame, Pointer Events, Web Share
//   [Canvas]     브라우저 기본 Canvas 2D API
//   [PWA]        Progressive Web App 표준 (Service Worker, 설치 이벤트)
//   [MediaPipe]  effects.js를 거쳐 쓰는 Google MediaPipe Tasks Vision
//   [JS]         JavaScript 언어 기능
// 프레임워크(React 등)와 빌드 도구는 쓰지 않았습니다. 브라우저 API가 그대로 보이게 하려는 선택입니다.

import { loadSegmenter, loadFace, cutPerson, cutoutImage, drawBackground, drawStickers } from './effects.js'; // [JS] ES 모듈

const $ = (s) => document.querySelector(s);               // [Web API] CSS 선택자로 요소 찾기 (짧게 쓰려고)
const video = $('#video'), view = $('#view'), strip = $('#strip');
const ctx = view.getContext('2d');                        // [Canvas] 왼쪽 카메라 화면. 모든 효과를 여기에 그림
const SHOT_W = 640, SHOT_H = 480;                         // 한 컷 크기 (4:3, 인생네컷 사진 비율에 가깝게)
view.width = SHOT_W; view.height = SHOT_H;                // [Canvas] 캔버스의 실제 픽셀 크기 (화면 표시 크기는 CSS가 정함)

// 사용자가 고른 옵션 (버튼과 1:1)
//   delay 0 = 타이머 없음: 버튼을 누를 때마다 한 컷
//   device: 'auto'(GPU 먼저, 안 되면 CPU) / 'CPU'(CPU만) — 폰 CPU 기준 성능을 직접 재 보려고 둔 옵션
const state = { bg: 'none', sticker: 'none', layout: 'strip', frame: '#16181d', delay: 3, device: 'auto' };
// 모델: { task, delegate } 또는 'loading' 또는 null
//   seg = 카메라용 분할(VIDEO 모드), segImage = 피사체 사진용 분할(IMAGE 모드), face = 얼굴 랜드마크
const models = { seg: null, face: null, segImage: null };
let loadError = '';                                       // 모델 불러오기 실패 문구 (fps 갱신에 덮이지 않게 따로 보관, DEVLOG 이슈 2)
let notice = '', noticeTimer;                             // 잠깐 보여 줄 안내 (피사체 처리 결과 등)
const timing = { seg: 0, face: 0 };                       // 모델별 한 프레임 처리 시간(ms, 이동 평균)

// ── 1. 카메라 켜기·끄기 ──────────────────────────────────
let stream = null, camOn = false;
async function startCamera() {
  // [Web API] getUserMedia는 "보안 컨텍스트"(https:// 또는 localhost)에서만 존재함.
  //   파일을 더블클릭해 열거나 http://<IP>로 열면 navigator.mediaDevices 자체가 없음
  if (!navigator.mediaDevices?.getUserMedia) {
    return showMsg('이 브라우저에서는 카메라를 쓸 수 없습니다. HTTPS 주소나 localhost에서 열어 주세요.');
  }
  showMsg('카메라를 켜는 중…');
  try {
    // [Web API] MediaDevices.getUserMedia(constraints): 카메라·마이크 스트림 요청. 처음이면 권한 창이 뜸
    //   facingMode 'user' = 전면(셀카) 카메라
    //   width/height의 ideal = "가능하면 이 크기" (못 맞춰도 실패하지 않고 가까운 크기를 줌. exact를 쓰면 실패할 수 있음)
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false,
    });
    video.srcObject = stream;                             // [Web API] <video>에 카메라 스트림 연결 (화면에는 숨겨 둠)
    await video.play();
    camOn = true;
    showMsg('');
  } catch (e) {
    // [Web API] 실패 원인은 DOMException의 name으로 구분함
    const why = {
      NotAllowedError: '카메라 권한이 거부되었습니다. 주소창의 카메라 아이콘에서 허용해 주세요.',
      NotFoundError: '연결된 카메라가 없습니다.',
      NotReadableError: '다른 앱이 카메라를 쓰고 있습니다. 그 앱을 닫고 다시 켜 주세요.',
    }[e.name] ?? `카메라를 켜지 못했습니다 (${e.name}).`;
    showMsg(why);
  }
  updateUI();
}
function stopCamera() {
  // [Web API] MediaStreamTrack.stop(): 카메라 장치를 실제로 놓아줌 (카메라 표시등이 꺼지고 다른 앱이 쓸 수 있음)
  //   video를 멈추기만 하면 장치는 계속 켜져 있으므로 트랙을 멈춰야 함
  stream?.getTracks().forEach((t) => t.stop());
  stream = null; video.srcObject = null; camOn = false;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, SHOT_W, SHOT_H);
  showMsg('카메라가 꺼져 있습니다. 오른쪽 위 "카메라 켜기"를 누르세요.');
  updateUI();
}
$('#cam').addEventListener('click', () => (camOn ? stopCamera() : startCamera()));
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

// ── 3. 피사체 (올린 사진 속 사람을 화면에 함께 세우기) ──
// 피사체 하나 = { img: 오려 낸 캔버스, x, y, w, h (화면 캔버스 좌표), baseH: 크기 100%일 때 높이, scale, layer: 'back'|'front', flip }
//   layer 'back' = 내 뒤 (배경과 나 사이), 'front' = 내 앞 (모든 것 위)
const subjects = [];
let selected = -1;                                        // 고른 피사체 번호 (-1 = 없음)
const needSeg = () => state.bg !== 'none' || subjects.some((s) => s.layer === 'back'); // 사람을 오려야 하는가

function drawSubjects(layer) {
  for (const s of subjects) {
    if (s.layer !== layer) continue;
    // 피사체는 거울 반전하지 않음 (올린 사진 그대로 보이게). 좌우 뒤집기는 사용자가 따로 고름
    if (s.flip) { ctx.save(); ctx.translate(s.x + s.w, s.y); ctx.scale(-1, 1); ctx.drawImage(s.img, 0, 0, s.w, s.h); ctx.restore(); }
    else ctx.drawImage(s.img, s.x, s.y, s.w, s.h);
  }
}

// 사진 올리기 → [MediaPipe] 분할(IMAGE 모드)로 사람만 오려 화면 오른쪽 아래에 세움
$('#subjectFile').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';                                    // 같은 파일을 다시 골라도 change가 나도록 비움
  if (!file) return;
  setNotice('피사체 사진 처리 중…', 0);
  try {
    // [Web API] createImageBitmap: 파일을 그림 데이터로 디코딩. 너무 큰 사진은 줄여서 처리 시간을 아낌
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const src = document.createElement('canvas'); src.width = Math.round(bmp.width * k); src.height = Math.round(bmp.height * k);
    src.getContext('2d').drawImage(bmp, 0, 0, src.width, src.height);
    bmp.close();
    if (!models.segImage) models.segImage = await loadSegmenter(state.device, 'IMAGE');
    let img = cutoutImage(models.segImage.task, src);
    if (!img) { img = src; setNotice('사진에서 사람을 찾지 못해 사진 전체를 넣었습니다.'); } else setNotice('');
    // 처음 크기: 화면 높이의 75%. 너무 넓으면 화면 폭의 60%까지
    let h = SHOT_H * 0.75, w = (h * img.width) / img.height;
    if (w > SHOT_W * 0.6) { w = SHOT_W * 0.6; h = (w * img.height) / img.width; }
    subjects.push({ img, x: SHOT_W - w - 24, y: SHOT_H - h, w, h, baseH: h, scale: 1, layer: 'back', flip: false });
    select(subjects.length - 1);
    if (needSeg()) ensure('seg');                         // 내 뒤에 세우려면 카메라 속 나를 오려야 함
  } catch (err) {
    setNotice(`피사체를 넣지 못했습니다 (${err.message ?? err}).`);
  }
});

function select(i) {
  selected = i;
  const s = subjects[i];
  $('#subjectTools').hidden = !s;
  if (!s) return;
  $('#subjectSize').value = Math.round(s.scale * 100);
  $('#subjectLayer').textContent = s.layer === 'back' ? '내 앞으로' : '내 뒤로'; // 버튼 이름 = 누르면 일어나는 일
}
// 고른 피사체 둘레 점선: 캔버스가 아닌 HTML 요소라서 촬영 사진에는 찍히지 않음 (위치는 % 로 맞춤)
function updateSel() {
  const s = subjects[selected], sel = $('#sel');
  sel.hidden = !s;
  if (!s) return;
  Object.assign(sel.style, { left: `${(s.x / SHOT_W) * 100}%`, top: `${(s.y / SHOT_H) * 100}%`, width: `${(s.w / SHOT_W) * 100}%`, height: `${(s.h / SHOT_H) * 100}%` });
}
// 크기 조절: 발끝(아래 가운데)을 기준으로 커지고 작아짐 → 바닥에 서 있는 느낌 유지
$('#subjectSize').addEventListener('input', (e) => {
  const s = subjects[selected]; if (!s) return;
  const cx = s.x + s.w / 2, bottom = s.y + s.h;
  s.scale = Number(e.target.value) / 100;
  s.h = s.baseH * s.scale; s.w = (s.h * s.img.width) / s.img.height;
  s.x = cx - s.w / 2; s.y = bottom - s.h;
});
$('#subjectLayer').addEventListener('click', () => {
  const s = subjects[selected]; if (!s) return;
  s.layer = s.layer === 'back' ? 'front' : 'back';
  select(selected);
  if (needSeg()) ensure('seg');
});
$('#subjectFlip').addEventListener('click', () => { const s = subjects[selected]; if (s) s.flip = !s.flip; });
$('#subjectDelete').addEventListener('click', () => { if (selected < 0) return; subjects.splice(selected, 1); select(-1); });

// [Web API] Pointer Events: 마우스·터치·펜을 한 가지 이벤트로 처리. 화면을 눌러 피사체를 고르고 끌어서 옮김
let drag = null;
function toCanvas(e) {                                    // 화면 좌표(px) → 캔버스 좌표 (CSS로 줄여 보이므로 비율 환산)
  const r = view.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * SHOT_W, y: ((e.clientY - r.top) / r.height) * SHOT_H };
}
view.addEventListener('pointerdown', (e) => {
  const p = toCanvas(e);
  // 위에 그려진 것(내 앞 → 내 뒤, 나중에 넣은 것)부터 눌렸는지 확인
  const order = subjects.map((s, i) => i).sort((a, b) => (subjects[a].layer === 'front') - (subjects[b].layer === 'front') || a - b).reverse();
  const hit = order.find((i) => { const s = subjects[i]; return p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h; }) ?? -1;
  select(hit);
  if (hit < 0) return;
  drag = { dx: p.x - subjects[hit].x, dy: p.y - subjects[hit].y };
  view.setPointerCapture(e.pointerId);                    // [Web API] 손가락이 캔버스 밖으로 나가도 계속 이벤트를 받음
});
view.addEventListener('pointermove', (e) => {
  const s = subjects[selected]; if (!drag || !s) return;
  const p = toCanvas(e);
  s.x = p.x - drag.dx; s.y = p.y - drag.dy;
});
for (const t of ['pointerup', 'pointercancel']) view.addEventListener(t, () => { drag = null; });

// ── 4. 매 프레임 그리기 ──────────────────────────────────
let lastTs = 0, frames = 0, fpsAt = performance.now(), fps = 0;
const ema = (old, v) => (old ? old * 0.9 + v * 0.1 : v);  // 이동 평균: 값이 프레임마다 튀지 않게
function loop() {
  // [Web API] requestAnimationFrame: 다음 화면 갱신 직전에 호출 (보통 초당 60번).
  //   탭이 안 보이면 자동으로 멈춰 배터리를 아낌. setInterval보다 부드러움
  requestAnimationFrame(loop);
  if (!camOn || video.readyState < 2) return;             // 카메라가 꺼졌거나 첫 프레임 전이면 건너뜀
  // [MediaPipe] VIDEO 모드는 프레임 시각(ms)이 반드시 계속 커져야 함. 같은 값이 두 번 들어가면 오류
  const ts = Math.max(performance.now(), lastTs + 1); lastTs = ts;

  // 그리는 순서 = 겹치는 순서: 배경 → 내 뒤 피사체 → 나 → 스티커 → 내 앞 피사체
  const seg = needSeg() && models.seg?.task;
  if (seg) {
    if (state.bg === 'none') drawFrame(ctx, video);       // 배경 "원본"이어도 피사체를 내 뒤에 두려면 나를 오려 다시 얹어야 함
    else drawBackground(ctx, state.bg, SHOT_W, SHOT_H, drawFrame, video);
    drawSubjects('back');
    const t0 = performance.now();
    const r = seg.segmentForVideo(video, ts);              // [MediaPipe] 이 프레임의 "사람일 확률" 마스크 계산
    const mask = r.confidenceMasks?.[0];
    if (mask) drawFrame(ctx, cutPerson(video, mask));      // 사람만 오려서 위에 얹음
    r.close?.();                                           // [MediaPipe] 결과가 잡고 있는 메모리(GPU 텍스처 등) 해제. 안 하면 메모리가 계속 늘어남
    timing.seg = ema(timing.seg, performance.now() - t0);
  } else {
    drawFrame(ctx, video);                                 // 효과 없음 (또는 분할 모델을 아직 불러오는 중)
    drawSubjects('back');
  }
  const face = state.sticker !== 'none' && models.face?.task;
  if (face) {
    const t0 = performance.now();
    const r = face.detectForVideo(video, ts);              // [MediaPipe] 얼굴마다 점 478개 좌표
    timing.face = ema(timing.face, performance.now() - t0);
    drawStickers(ctx, state.sticker, r.faceLandmarks ?? [], toView);
  }
  drawSubjects('front');
  updateSel();

  // 1초마다 fps(초당 그린 프레임 수) 계산해 표시
  frames++;
  const now = performance.now();
  if (now - fpsAt > 1000) { fps = Math.round((frames * 1000) / (now - fpsAt)); frames = 0; fpsAt = now; renderStatus(); }
}

// 상태 줄: "30 fps · 배경 CPU 12ms · 얼굴 CPU 18ms"
//   ms = 모델이 한 프레임을 처리하는 데 걸린 시간. 33ms를 넘으면 30fps를 못 냄 (CPU/GPU 비교용)
function renderStatus() {
  const parts = camOn ? [`${fps} fps`] : ['카메라 꺼짐'];
  for (const [k, label] of [['seg', '배경'], ['face', '얼굴']]) {
    const m = models[k];
    if (m === 'loading') parts.push(`${label} 모델 불러오는 중…`);
    else if (m?.task) parts.push(`${label} ${m.delegate}${timing[k] ? ` ${timing[k].toFixed(0)}ms` : ''}`);
  }
  $('#status').textContent = [...parts, loadError, notice].filter(Boolean).join(' · ');
}
function setNotice(t, ms = 4000) {
  notice = t; renderStatus(); clearTimeout(noticeTimer);
  if (t && ms) noticeTimer = setTimeout(() => { notice = ''; renderStatus(); }, ms);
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
  for (const k of ['seg', 'face', 'segImage']) {
    if (models[k]?.task) models[k].task.close();          // [MediaPipe] 작업 객체가 잡은 메모리·GPU 자원 해제
    models[k] = null; timing[k] = 0;
  }
  if (needSeg()) ensure('seg');
  if (state.sticker !== 'none') ensure('face');
}

// ── 5. 옵션 버튼 ─────────────────────────────────────────
// 줄(.row[data-group])마다 클릭 하나만 듣고, 눌린 버튼의 data-v 값을 state에 넣음 (이벤트 위임)
// 배경·스티커는 촬영 중에도 바꿀 수 있고, data-lock 줄(배치·프레임·타이머·처리)은 촬영 중 잠김 (updateUI)
for (const row of document.querySelectorAll('.row[data-group]')) {
  row.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    row.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); // 접근성 속성으로 "선택됨" 표시 (CSS도 이걸 보고 색을 바꿈)
    const g = row.dataset.group, v = b.dataset.v;
    state[g] = g === 'delay' ? Number(v) : v;
    if (g === 'bg' && v !== 'none') ensure('seg');
    if (g === 'sticker' && v !== 'none') ensure('face');
    if (g === 'device') resetModels();
    if (g === 'layout' || g === 'frame') renderStrip();
    updateUI();
  });
}

// ── 6. 촬영: 찍을 때마다 오른쪽 네컷 판의 빈 칸에 바로 들어감 ──
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); // [JS] 기다리기 (async 함수 안에서 await sleep(1000))
let shots = [];                                           // 찍은 컷 (캔버스, 최대 4)
let running = false;                                      // 타이머 촬영이 진행 중인가
const inSession = () => running || (shots.length > 0 && shots.length < 4); // 네 컷을 찍는 도중인가

// 카운트다운. 도중에 카메라를 끄면 false (촬영 중단)
async function countdown(n) {
  const el = $('#count'); el.hidden = false;
  for (let i = n; i > 0; i--) {
    if (!camOn) { el.hidden = true; return false; }
    el.textContent = i; await sleep(1000);
  }
  el.hidden = true;
  return camOn;
}
// 플래시: 흰 막을 순간 불투명하게 했다가 CSS transition으로 서서히 사라지게
//   requestAnimationFrame을 두 번 거치는 이유: 브라우저가 "불투명" 상태를 한 번 그린 뒤에 클래스를 빼야 전환 효과가 보임
function flash() { const f = $('#flash'); f.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('on'))); }

// 한 컷: 그 순간 카메라 화면 캔버스를 복사 → 네컷 판에 바로 반영
function takeShot() {
  const c = document.createElement('canvas'); c.width = SHOT_W; c.height = SHOT_H;
  c.getContext('2d').drawImage(view, 0, 0);               // [Canvas] 화면에 보이던 효과·피사체가 그대로 찍힘 (점선은 캔버스 밖이라 안 찍힘)
  shots.push(c); flash(); renderStrip();
  if (shots.length === 4) finish();
}

async function onShoot() {
  if (!camOn) return;
  if (shots.length === 4) resetShots();                   // 다 찍은 뒤 다시 누르면 새로 시작
  if (state.delay === 0) { takeShot(); updateUI(); return; } // 타이머 없음: 누를 때마다 한 컷
  if (running) return;
  running = true; updateUI();
  while (shots.length < 4) {
    updateUI();
    if (!(await countdown(state.delay))) break;           // 카메라를 끄면 여기서 멈춤 (찍은 컷은 남아 있고, 다시 켜면 이어서 찍기)
    takeShot();
    if (shots.length < 4) await sleep(600);
  }
  running = false; updateUI();
}
$('#shoot').addEventListener('click', onShoot);

// 버튼 상태 정리: 촬영 중 잠금, 촬영 버튼 문구, 저장·다시 찍기 활성화
function updateUI() {
  const lock = inSession();
  document.querySelectorAll('.row[data-lock] button').forEach((b) => { b.disabled = lock; });
  const n = shots.length, shoot = $('#shoot');
  shoot.disabled = !camOn || running;
  shoot.textContent = running ? `${Math.min(n + 1, 4)} / 4 촬영 중…`
    : n === 4 ? '새로 찍기'
    : state.delay === 0 ? `${n + 1}번째 컷 찍기`
    : n > 0 ? `이어서 찍기 (${n + 1} / 4)` : '네 컷 찍기';
  $('#again').disabled = n === 0 || running;
  $('#save').setAttribute('aria-disabled', String(n < 4));
  $('#cam').textContent = camOn ? '카메라 끄기' : '카메라 켜기';
  $('#cam').setAttribute('aria-pressed', String(camOn));
  renderStatus();
}

// ── 7. 네컷 판 그리기·저장 ───────────────────────────────
// 배치 계산: 여백 P, 컷 사이 간격 G, 아래 글자 영역 FOOT
function stripLayout() {
  const P = 28, G = 14, FOOT = 120, grid = state.layout === 'grid';
  const cols = grid ? 2 : 1, rows = grid ? 2 : 4;
  return { P, G, FOOT, grid, cols, W: P * 2 + cols * SHOT_W + (cols - 1) * G, H: P + rows * SHOT_H + (rows - 1) * G + FOOT };
}
function renderStrip() {
  const { P, G, FOOT, grid, cols, W, H } = stripLayout();
  if (strip.width !== W || strip.height !== H) { strip.width = W; strip.height = H; }
  strip.classList.toggle('grid', grid);                   // CSS: 세로형은 화면 높이에, 2×2는 폭에 맞춰 표시
  const x = strip.getContext('2d');
  const dark = luminance(state.frame) < 0.5;              // 글자·빈 칸 색은 프레임 밝기로 자동 결정
  x.fillStyle = state.frame; x.fillRect(0, 0, W, H);      // [Canvas] 프레임 배경색
  for (let i = 0; i < 4; i++) {                           // i번째 칸의 위치 = (열, 행)으로 계산
    const cx = P + (i % cols) * (SHOT_W + G), cy = P + Math.floor(i / cols) * (SHOT_H + G);
    if (shots[i]) { x.drawImage(shots[i], cx, cy); continue; }
    // 빈 칸: 옅은 판 + 번호. 다음에 찍힐 칸은 테두리로 표시
    x.fillStyle = dark ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.07)'; x.fillRect(cx, cy, SHOT_W, SHOT_H);
    x.fillStyle = dark ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.3)';
    x.font = '700 64px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(String(i + 1), cx + SHOT_W / 2, cy + SHOT_H / 2);
    if (i === shots.length) { x.strokeStyle = '#ff6b9a'; x.lineWidth = 6; x.strokeRect(cx + 3, cy + 3, SHOT_W - 6, SHOT_H - 6); }
  }
  x.textBaseline = 'alphabetic';
  x.fillStyle = dark ? '#f8f9fa' : '#212529'; x.textAlign = 'center';
  x.font = '800 44px system-ui, "Malgun Gothic", sans-serif'; // [Canvas] CSS font 문법
  x.fillText('AI 네컷', W / 2, H - FOOT / 2 + 6);
  const d = new Date();
  x.font = '500 22px system-ui, sans-serif'; x.globalAlpha = 0.7;
  x.fillText(`${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`, W / 2, H - FOOT / 2 + 40);
  x.globalAlpha = 1;
}

// 네 컷이 다 차면 저장·공유 준비
let fileUrl = null;
async function finish() {
  // [Canvas] toBlob: 네컷 판 캔버스를 PNG 파일 데이터로 (toDataURL보다 메모리를 덜 씀)
  const blob = await new Promise((r) => strip.toBlob(r, 'image/png'));
  // [Web API] createObjectURL: 메모리 속 파일에 임시 주소를 붙임 → <a download>로 저장
  if (fileUrl) URL.revokeObjectURL(fileUrl);              // [Web API] 이전 임시 주소는 메모리에서 해제
  fileUrl = URL.createObjectURL(blob);
  const d = new Date();
  const name = `ai-4cut-${d.toISOString().slice(0, 19).replace(/[-:T]/g, '')}.png`;
  $('#save').href = fileUrl; $('#save').download = name;  // download 속성: 링크를 누르면 이동하지 않고 이 이름으로 저장
  // [Web API] Web Share API: 폰의 공유 시트(카톡·인스타 등)로 파일 보내기.
  //   파일 공유를 지원하는 기기에서만 버튼을 보여 줌 (데스크톱 브라우저는 대부분 미지원)
  const file = new File([blob], name, { type: 'image/png' });
  const share = $('#share');
  share.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
  share.onclick = () => navigator.share({ files: [file], title: 'AI 네컷' }).catch(() => {}); // 사용자가 취소해도 오류로 보지 않음
  updateUI();
}
function resetShots() {
  shots = [];
  if (fileUrl) { URL.revokeObjectURL(fileUrl); fileUrl = null; }
  $('#save').removeAttribute('href'); $('#share').hidden = true;
  renderStrip(); updateUI();
}
$('#again').addEventListener('click', resetShots);
// 색 밝기(0~1): 사람 눈이 초록을 가장 밝게 느끼는 비율로 가중 평균
function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

// ── 8. PWA ───────────────────────────────────────────────
// [PWA] 서비스 워커 등록: sw.js가 백그라운드에서 요청을 가로채 캐시 → 오프라인 동작 (sw.js 주석 참고)
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// [PWA] beforeinstallprompt: 브라우저가 "설치 가능"이라고 판단하면 발생 (Chrome·Edge·Android. iOS Safari는 없음)
//   기본 설치 안내를 막아 두었다가(preventDefault) 화면의 "앱 설치" 버튼을 누를 때 띄움
let installEvt;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('#install').hidden = false; });
$('#install').addEventListener('click', async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#install').hidden = true; });

// ── 시작 ─────────────────────────────────────────────────
renderStrip();
updateUI();
requestAnimationFrame(loop);
startCamera();
