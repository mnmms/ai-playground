import { loadSegmenter, loadFace, cutPerson, drawBackground, drawStickers } from './effects.js';

const $ = (s) => document.querySelector(s);
const video = $('#video'), view = $('#view'), ctx = view.getContext('2d');
const SHOT_W = 640, SHOT_H = 480;            // 한 컷 크기 (4:3)
view.width = SHOT_W; view.height = SHOT_H;

const state = { bg: 'none', sticker: 'none', layout: 'strip', frame: '#16181d', delay: 3 };
const models = { seg: null, face: null };    // { task, delegate } 또는 'loading'
let loadError = '';                          // 모델 불러오기 실패 문구 (fps 갱신에 덮이지 않게 따로 보관)
let busy = false;

// ── 카메라 ───────────────────────────────────────────
async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    return showMsg('이 브라우저에서는 카메라를 쓸 수 없습니다. HTTPS 주소나 localhost에서 열어 주세요.');
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false,
    });
    video.srcObject = stream;
    await video.play();
    showMsg('');
    $('#shoot').disabled = false;
    requestAnimationFrame(loop);
  } catch (e) {
    const why = {
      NotAllowedError: '카메라 권한이 거부되었습니다. 주소창의 카메라 아이콘에서 허용해 주세요.',
      NotFoundError: '연결된 카메라가 없습니다.',
      NotReadableError: '다른 앱이 카메라를 쓰고 있습니다. 그 앱을 닫고 새로고침해 주세요.',
    }[e.name] ?? `카메라를 켜지 못했습니다 (${e.name}).`;
    showMsg(why);
  }
}
const showMsg = (t) => { $('#msg').textContent = t; $('#msg').hidden = !t; };

// 비디오에서 4:3 가운데를 잘라 좌우 반전(거울)해서 그림
function cropRect() {
  const vw = video.videoWidth, vh = video.videoHeight, target = SHOT_W / SHOT_H;
  return vw / vh > target ? { sx: (vw - vh * target) / 2, sy: 0, sw: vh * target, sh: vh } : { sx: 0, sy: (vh - vw / target) / 2, sw: vw, sh: vw / target };
}
function drawFrame(c, source) {
  const { sx, sy, sw, sh } = cropRect();
  c.save(); c.translate(SHOT_W, 0); c.scale(-1, 1);
  c.drawImage(source, sx, sy, sw, sh, 0, 0, SHOT_W, SHOT_H);
  c.restore();
}
// 랜드마크(전체 프레임 기준 0~1) → 화면 좌표
function toView(p) {
  const { sx, sy, sw } = cropRect(), k = SHOT_W / sw;
  return { x: SHOT_W - (p.x * video.videoWidth - sx) * k, y: (p.y * video.videoHeight - sy) * k };
}

// ── 매 프레임 그리기 ─────────────────────────────────
let lastTs = 0, frames = 0, fpsAt = performance.now(), fps = 0;
function loop() {
  requestAnimationFrame(loop);
  if (video.readyState < 2) return;
  const ts = Math.max(performance.now(), lastTs + 1); lastTs = ts; // MediaPipe VIDEO 모드는 시각이 계속 커져야 함

  const seg = state.bg !== 'none' && models.seg?.task;
  if (seg) {
    drawBackground(ctx, state.bg, SHOT_W, SHOT_H, drawFrame, video);
    const r = seg.segmentForVideo(video, ts);
    const mask = r.confidenceMasks?.[0];
    if (mask) { drawFrame(ctx, cutPerson(video, mask)); }
    r.close?.();
  } else {
    drawFrame(ctx, video);
  }
  const face = state.sticker !== 'none' && models.face?.task;
  if (face) {
    const r = face.detectForVideo(video, ts);
    drawStickers(ctx, state.sticker, r.faceLandmarks ?? [], toView);
  }

  frames++;
  const now = performance.now();
  if (now - fpsAt > 1000) { fps = Math.round((frames * 1000) / (now - fpsAt)); frames = 0; fpsAt = now; renderStatus(); }
}

function renderStatus() {
  const parts = [`${fps} fps`];
  for (const [k, label] of [['seg', '배경'], ['face', '얼굴']]) {
    const m = models[k];
    if (m === 'loading') parts.push(`${label} 모델 불러오는 중…`);
    else if (m?.task) parts.push(`${label} ${m.delegate}`);
  }
  $('#status').textContent = [...parts, loadError].filter(Boolean).join(' · ');
}

async function ensure(kind) {
  if (models[kind]) return;
  models[kind] = 'loading'; loadError = ''; renderStatus();
  try {
    models[kind] = await (kind === 'seg' ? loadSegmenter() : loadFace());
  } catch (e) {
    models[kind] = null;
    loadError = `모델을 불러오지 못했습니다 (${e.message ?? e}). 인터넷 연결을 확인해 주세요.`;
  }
  renderStatus();
}

// ── 옵션 버튼 ────────────────────────────────────────
for (const row of document.querySelectorAll('.row')) {
  row.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || busy) return;
    row.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    const g = row.dataset.group, v = b.dataset.v;
    state[g] = g === 'delay' ? Number(v) : v;
    if (g === 'bg' && v !== 'none') ensure('seg');
    if (g === 'sticker' && v !== 'none') ensure('face');
  });
}

// ── 촬영 ─────────────────────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function countdown(n) {
  const el = $('#count'); el.hidden = false;
  for (let i = n; i > 0; i--) { el.textContent = i; await sleep(1000); }
  el.hidden = true;
}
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
    const c = document.createElement('canvas'); c.width = SHOT_W; c.height = SHOT_H;
    c.getContext('2d').drawImage(view, 0, 0);
    shots.push(c); flash();
    slots[i].style.backgroundImage = `url(${c.toDataURL('image/jpeg', 0.7)})`; slots[i].classList.add('done');
    await sleep(500);
  }
  await compose();
  $('#shoot').textContent = '네 컷 찍기';
  busy = false; $('#shoot').disabled = false;
}

// 네 컷을 프레임에 합성
async function compose() {
  const P = 28, G = 14, FOOT = 120, grid = state.layout === 'grid';
  const cols = grid ? 2 : 1, rows = grid ? 2 : 4;
  const W = P * 2 + cols * SHOT_W + (cols - 1) * G, H = P + rows * SHOT_H + (rows - 1) * G + FOOT;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = state.frame; x.fillRect(0, 0, W, H);
  shots.forEach((s, i) => {
    const cx = P + (i % cols) * (SHOT_W + G), cy = P + Math.floor(i / cols) * (SHOT_H + G);
    x.drawImage(s, cx, cy);
  });
  const dark = luminance(state.frame) < 0.5;
  x.fillStyle = dark ? '#f8f9fa' : '#212529'; x.textAlign = 'center';
  x.font = '800 44px system-ui, "Malgun Gothic", sans-serif';
  x.fillText('AI 네컷', W / 2, H - FOOT / 2 + 6);
  const d = new Date();
  x.font = '500 22px system-ui, sans-serif'; x.globalAlpha = 0.7;
  x.fillText(`${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`, W / 2, H - FOOT / 2 + 40);
  x.globalAlpha = 1;

  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const url = URL.createObjectURL(blob);
  const name = `ai-4cut-${d.toISOString().slice(0, 19).replace(/[-:T]/g, '')}.png`;
  $('#out').src = url;
  $('#save').href = url; $('#save').download = name;
  const file = new File([blob], name, { type: 'image/png' });
  const share = $('#share');
  share.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
  share.onclick = () => navigator.share({ files: [file], title: 'AI 네컷' }).catch(() => {});
  $('#result').hidden = false;
  $('#result').scrollIntoView({ behavior: 'smooth' });
}
function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

$('#shoot').addEventListener('click', shoot);
$('#again').addEventListener('click', () => { $('#result').hidden = true; window.scrollTo({ top: 0, behavior: 'smooth' }); });

// ── PWA ──────────────────────────────────────────────
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
let installEvt;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('#install').hidden = false; });
$('#install').addEventListener('click', async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#install').hidden = true; });

startCamera();
