// camera.js — 카메라 켜기·끄기, 그리고 카메라 영상을 화면 캔버스 좌표로 맞추는 일 [Web API + Canvas]
//
// 카메라 영상은 숨긴 <video>로 받고, 화면에는 캔버스(#view)에 다시 그립니다
// (배경·피사체·스티커를 영상 위에 합치고, 촬영 때 보이는 그대로 복사하려고).

import { SHOT_W, SHOT_H, $, app } from './state.js';
import { updateUI } from './ui.js';

export const video = $('#video');
export const view = $('#view');
export const ctx = view.getContext('2d');                 // [Canvas] 카메라 화면. 모든 효과를 여기에 그림
view.width = SHOT_W; view.height = SHOT_H;                // [Canvas] 실제 픽셀 크기 (보이는 크기는 CSS)

let stream = null;
const showMsg = (t) => { $('#msg').textContent = t; $('#msg').hidden = !t; };

// 카메라 켜기
export async function startCamera() {
  // [Web API] getUserMedia는 "보안 컨텍스트"(https:// 또는 localhost)에서만 존재함
  //   파일을 더블클릭해 열거나 http://<IP>로 열면 navigator.mediaDevices 자체가 없음
  if (!navigator.mediaDevices?.getUserMedia) {
    return showMsg('이 브라우저에서는 카메라를 쓸 수 없습니다. HTTPS 주소나 localhost에서 열어 주세요.');
  }
  showMsg('카메라를 켜는 중…');
  try {
    // [Web API] MediaDevices.getUserMedia: 카메라 스트림 요청 (처음이면 권한 창)
    //   facingMode 'user' = 전면 카메라, ideal = "가능하면 이 크기" (exact는 못 맞추면 실패)
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false,
    });
    video.srcObject = stream;                             // [Web API] <video>에 스트림 연결
    await video.play();
    app.camOn = true;
    showMsg('');
  } catch (e) {
    // [Web API] 실패 원인은 DOMException의 name으로 구분
    showMsg({
      NotAllowedError: '카메라 권한이 거부되었습니다. 주소창의 카메라 아이콘에서 허용해 주세요.',
      NotFoundError: '연결된 카메라가 없습니다.',
      NotReadableError: '다른 앱이 카메라를 쓰고 있습니다. 그 앱을 닫고 다시 켜 주세요.',
    }[e.name] ?? `카메라를 켜지 못했습니다 (${e.name}).`);
  }
  updateUI();
}

// 카메라 끄기
export function stopCamera() {
  // [Web API] MediaStreamTrack.stop(): 카메라 장치를 실제로 놓아줌 (표시등이 꺼지고 다른 앱이 쓸 수 있음)
  //   video만 멈추면 장치는 계속 켜져 있으므로 트랙을 멈춰야 함
  stream?.getTracks().forEach((t) => t.stop());
  stream = null; video.srcObject = null; app.camOn = false;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, SHOT_W, SHOT_H);
  showMsg('카메라가 꺼져 있습니다. 오른쪽 위 "카메라 켜기"를 누르세요.');
  updateUI();
}

$('#cam').addEventListener('click', () => (app.camOn ? stopCamera() : startCamera()));

// 카메라 비율(16:9, 4:3 …)은 기기마다 달라서, 가운데를 4:3으로 잘라 씀
function cropRect() {
  const vw = video.videoWidth, vh = video.videoHeight, target = SHOT_W / SHOT_H;
  return vw / vh > target
    ? { sx: (vw - vh * target) / 2, sy: 0, sw: vh * target, sh: vh }   // 더 넓으면 좌우를 자름
    : { sx: 0, sy: (vh - vw / target) / 2, sw: vw, sh: vw / target };  // 더 길면 위아래를 자름
}

// source(비디오 또는 사람만 오린 캔버스)를 4:3으로 잘라 좌우 반전해 그림
export function drawFrame(c, source) {
  const { sx, sy, sw, sh } = cropRect();
  // [Canvas] 오른쪽 끝으로 옮긴 뒤 x축 -1배 → 좌우 반전. 셀카는 거울처럼 보여야 자연스러움
  c.save(); c.translate(SHOT_W, 0); c.scale(-1, 1);
  c.drawImage(source, sx, sy, sw, sh, 0, 0, SHOT_W, SHOT_H); // [Canvas] 원본의 (sx,sy,sw,sh) 영역을 캔버스 전체에
  c.restore();
}

// [MediaPipe] 랜드마크 좌표(원본 프레임 기준 0~1) → 화면 캔버스 좌표
//   자르기와 좌우 반전을 똑같이 적용해야 스티커 위치가 얼굴에 맞음
export function toView(p) {
  const { sx, sy, sw } = cropRect(), k = SHOT_W / sw;
  return { x: SHOT_W - (p.x * video.videoWidth - sx) * k, y: (p.y * video.videoHeight - sy) * k };
}

// 화면(브라우저) 좌표 → 카메라 화면 캔버스 좌표. 캔버스는 CSS로 줄여 보이므로 비율로 환산 (마우스·터치 위치용)
export function clientToCanvas(e) {
  const r = view.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * SHOT_W, y: ((e.clientY - r.top) / r.height) * SHOT_H };
}
