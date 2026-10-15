// camera.js — 카메라 켜기·끄기·전면/후면 전환·멈춤 복구, 그리고 카메라 영상을 화면 캔버스 좌표로 맞추는 일 [Web API + Canvas]
//
// 카메라 영상은 숨긴 <video>로 받고, 화면에는 캔버스(#view)에 다시 그립니다
// (배경·피사체·스티커를 영상 위에 합치고, 촬영 때 보이는 그대로 복사하려고).

import { SHOT_W, SHOT_H, $, app } from './state.js';
import { updateUI } from './ui.js';
import { setNotice } from './status.js';

export const video = $('#video');
export const view = $('#view');
export const ctx = view.getContext('2d');                 // [Canvas] 카메라 화면. 모든 효과를 여기에 그림
view.width = SHOT_W; view.height = SHOT_H;                // [Canvas] 실제 픽셀 크기 (보이는 크기는 CSS)

let stream = null;
const showMsg = (t) => { $('#msg').textContent = t; $('#msg').hidden = !t; };

// 전면(셀카, 'user') / 후면('environment'). 마지막으로 쓴 것을 이 브라우저에 기억
//   전면은 거울처럼 좌우 반전해서 보이고, 후면은 있는 그대로 보임 (drawFrame · toView)
try { const f = localStorage.getItem('ai4cut-facing'); if (f === 'user' || f === 'environment') app.facing = f; } catch { /* 저장소를 못 쓰면 전면 */ }
const mirrored = () => app.facing === 'user';

// 카메라 장치에 스트림을 요청하고 <video>에 연결 (켜기 · 전환 · 멈춤 복구가 같이 씀)
async function openStream(facing) {
  // [Web API] MediaDevices.getUserMedia: 카메라 스트림 요청 (처음이면 권한 창)
  //   facingMode ideal = "가능하면 이 방향 카메라" (exact는 없는 기기에서 실패), width·height ideal = "가능하면 이 크기"
  const s = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false,
  });
  stream?.getTracks().forEach((t) => t.stop());           // 이전 스트림은 새 스트림을 받은 뒤에 놓음 (실패하면 이전 것을 그대로 씀)
  stream = s;
  video.srcObject = s;                                    // [Web API] <video>에 스트림 연결
  await video.play();
  // 실제로 받은 카메라 방향이 있으면 그 값을 따름 (후면을 요청했는데 후면이 없어 전면이 온 경우 등)
  const got = s.getVideoTracks()[0]?.getSettings().facingMode;
  app.facing = got === 'user' || got === 'environment' ? got : facing;
  try { localStorage.setItem('ai4cut-facing', app.facing); } catch { /* 무시 */ }
  watchTrack(s);
  stallCount = 0; lastTime = -1;
  refreshFlip();
}

// 실패 원인은 DOMException의 name으로 구분
const errText = (e) => ({
  NotAllowedError: '카메라 권한이 거부되었습니다. 주소창의 카메라 아이콘에서 허용해 주세요.',
  NotFoundError: '연결된 카메라가 없습니다.',
  NotReadableError: '다른 앱이 카메라를 쓰고 있습니다. 그 앱을 닫고 다시 켜 주세요.',
}[e.name] ?? `카메라를 켜지 못했습니다 (${e.name}).`);

// 카메라 켜기
export async function startCamera() {
  // [Web API] getUserMedia는 "보안 컨텍스트"(https:// 또는 localhost)에서만 존재함
  //   파일을 더블클릭해 열거나 http://<IP>로 열면 navigator.mediaDevices 자체가 없음
  if (!navigator.mediaDevices?.getUserMedia) {
    return showMsg('이 브라우저에서는 카메라를 쓸 수 없습니다. HTTPS 주소나 localhost에서 열어 주세요.');
  }
  showMsg('카메라를 켜는 중…');
  try {
    await openStream(app.facing);
    app.camOn = true;
    showMsg('');
  } catch (e) {
    showMsg(errText(e));
  }
  updateUI();
  refreshFlip();
}

// 카메라 끄기
export function stopCamera() {
  // [Web API] MediaStreamTrack.stop(): 카메라 장치를 실제로 놓아줌 (표시등이 꺼지고 다른 앱이 쓸 수 있음)
  //   video만 멈추면 장치는 계속 켜져 있으므로 트랙을 멈춰야 함
  stream?.getTracks().forEach((t) => t.stop());
  stream = null; video.srcObject = null; app.camOn = false;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, SHOT_W, SHOT_H);
  showMsg('카메라가 꺼져 있습니다. 오른쪽 위 "카메라 켜기"를 누르세요.');
  refreshFlip();
  updateUI();
}

$('#cam').addEventListener('click', () => (app.camOn ? stopCamera() : startCamera()));

// ── 전면 ↔ 후면 전환 ──
// 켜진 채로 스트림만 바꿈 (app.camOn은 그대로라 촬영 도중 카운트다운이 끊기지 않음).
// 후면이 없거나 못 열면 원래 카메라를 그대로 쓰고 안내만 보여 줌.
let switching = false;
async function switchCamera() {
  if (!app.camOn || switching || app.running) return;
  switching = true; refreshFlip();
  const next = mirrored() ? 'environment' : 'user';
  try {
    await openStream(next);
    setNotice(next === 'user' ? '전면 카메라로 바꿨습니다.' : '후면 카메라로 바꿨습니다.', 2500);
  } catch (e) {
    setNotice(`${next === 'user' ? '전면' : '후면'} 카메라를 열지 못했습니다 (${e.name}). 원래 카메라를 계속 씁니다.`, 5000);
  }
  switching = false; refreshFlip();
}
$('#flip').addEventListener('click', switchCamera);

// 전환 버튼: 카메라가 여러 개인 기기(폰·태블릿)에서만 보임. 누르면 바뀔 쪽 이름을 표시
//   [Web API] enumerateDevices: 연결된 카메라 목록. 노트북은 보통 1개라 버튼을 숨김
export async function refreshFlip() {
  const b = $('#flip');
  b.textContent = mirrored() ? '↻ 후면' : '↻ 전면';
  b.disabled = !app.camOn || switching || app.running;
  let multi = matchMedia('(pointer: coarse)').matches;    // 폰·태블릿(터치)은 전면·후면이 있다고 봄
  try {
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    const reports = stream?.getVideoTracks()[0]?.getSettings().facingMode;  // 방향을 알려 주는 카메라가 2개 이상이면 확실
    multi = multi || (cams.length > 1 && !!reports);
  } catch { /* 목록을 못 읽으면 터치 기기 기준 */ }
  b.hidden = !(app.camOn && multi);
}

// ── 멈춤 복구 ──
// 폰에서는 앱을 바꿨다 돌아오거나, 전화·알림·다른 앱이 카메라를 가져가면 영상이 멈춘 채 마지막 프레임만 남을 수 있음
// (그림은 계속 그려지고 fps도 올라가서 눈으로는 "화면이 얼었다"로만 보임).
//   ① 트랙이 끝나거나(ended) 멈추면(mute) 알아챔  ② 앱으로 돌아오면(visibilitychange) 다시 재생
//   ③ 1초마다 확인: 영상 시간(currentTime)이 안 흐르거나 프레임이 아예 없으면(readyState < 2) "멈춤"으로 셈
  //      → 4초 멈추면 재생 재시도 → 7초면 카메라를 다시 연결
  //   (폰에서 본 증상: 영상이 멈추고 상태 줄이 "0 fps". 영상에 프레임이 없으면 그리기 루프가 아무것도 안 그려서 fps가 0이 됨)
let stallCount = 0, lastTime = -1, restarting = false;

function watchTrack(s) {
  const t = s.getVideoTracks()[0];
  if (!t) return;
  // [Web API] MediaStreamTrack 이벤트: ended(장치를 잃음), unmute(OS가 일시 중단했다가 재개)
  t.addEventListener('ended', () => { if (stream === s && app.camOn) restartStream('카메라 연결이 끊겨 다시 연결합니다…'); });
  t.addEventListener('unmute', () => { if (stream === s) video.play().catch(() => {}); });
}

async function restartStream(msg) {
  if (restarting || !app.camOn) return;
  restarting = true;
  setNotice(msg, 0);
  try {
    await openStream(app.facing);
    setNotice('카메라를 다시 연결했습니다.', 2500);
  } catch (e) {
    // 다시 열 수 없으면 꺼진 상태로 안내 (권한 회수, 다른 앱이 점유 등)
    setNotice('', 0);
    stopCamera();
    showMsg(`카메라가 멈췄고 다시 연결하지 못했습니다. ${errText(e)}`);
  }
  restarting = false;
}

// 앱(탭)으로 돌아왔을 때: 영상이 멈춰 있으면 재생, 트랙이 죽었으면 다시 연결
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !app.camOn) return;
  const t = stream?.getVideoTracks()[0];
  if (!t || t.readyState !== 'live') restartStream('카메라를 다시 연결합니다…');
  else { video.play().catch(() => {}); stallCount = 2; }   // 돌아온 직후 영상이 안 흐르면 보통보다 빨리(3초 안에) 재생 재시도·재연결
});
// OS가 영상을 일시 정지시키면(iOS 등) 바로 다시 재생
video.addEventListener('pause', () => { if (app.camOn && !document.hidden && stream) video.play().catch(() => {}); });

setInterval(() => {
  if (!app.camOn || document.hidden || restarting || switching) { stallCount = 0; lastTime = -1; return; }
  // 멈춤 = 영상 시간이 그대로이거나, 보여 줄 프레임이 없음(readyState < 2). 후자를 빼면 "스트림이 죽어 프레임이 없는" 경우를 못 잡음
  const stalled = video.readyState < 2 || video.currentTime === lastTime;
  lastTime = video.currentTime;
  if (!stalled) { stallCount = 0; return; }
  stallCount++;
  if (stallCount === 4) video.play().catch(() => {});     // 4초 멈춤: 먼저 재생만 다시 시도
  if (stallCount >= 7) { stallCount = 0; restartStream('카메라 영상이 멈춰 다시 연결합니다…'); } // 7초: 카메라를 다시 열기
}, 1000);

// 카메라 비율(16:9, 4:3 …)은 기기마다 달라서, 가운데를 4:3으로 잘라 씀
function cropRect() {
  const vw = video.videoWidth, vh = video.videoHeight, target = SHOT_W / SHOT_H;
  return vw / vh > target
    ? { sx: (vw - vh * target) / 2, sy: 0, sw: vh * target, sh: vh }   // 더 넓으면 좌우를 자름
    : { sx: 0, sy: (vh - vw / target) / 2, sw: vw, sh: vw / target };  // 더 길면 위아래를 자름
}

// source(비디오 또는 사람만 오린 캔버스)를 4:3으로 잘라 그림. 전면 카메라는 좌우 반전
export function drawFrame(c, source) {
  const { sx, sy, sw, sh } = cropRect();
  if (!mirrored()) { c.drawImage(source, sx, sy, sw, sh, 0, 0, SHOT_W, SHOT_H); return; }   // 후면: 있는 그대로
  // [Canvas] 오른쪽 끝으로 옮긴 뒤 x축 -1배 → 좌우 반전. 셀카는 거울처럼 보여야 자연스러움
  c.save(); c.translate(SHOT_W, 0); c.scale(-1, 1);
  c.drawImage(source, sx, sy, sw, sh, 0, 0, SHOT_W, SHOT_H); // [Canvas] 원본의 (sx,sy,sw,sh) 영역을 캔버스 전체에
  c.restore();
}

// [MediaPipe] 랜드마크 좌표(원본 프레임 기준 0~1) → 화면 캔버스 좌표
//   자르기와 좌우 반전을 똑같이 적용해야 스티커 위치가 얼굴에 맞음
export function toView(p) {
  const { sx, sy, sw } = cropRect(), k = SHOT_W / sw;
  const x = (p.x * video.videoWidth - sx) * k;
  return { x: mirrored() ? SHOT_W - x : x, y: (p.y * video.videoHeight - sy) * k };
}

// 화면(브라우저) 좌표 → 카메라 화면 캔버스 좌표. 캔버스는 CSS로 줄여 보이므로 비율로 환산 (마우스·터치 위치용)
export function clientToCanvas(e) {
  const r = view.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * SHOT_W, y: ((e.clientY - r.top) / r.height) * SHOT_H };
}
