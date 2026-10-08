// strip.js — 오른쪽 네컷 판: 그리기, 저장, 공유 [Canvas + Web API]
//
// 네컷 판은 처음부터 "최종 결과물 크기"의 캔버스입니다. 찍을 때마다 빈 칸에 그려 넣고,
// 저장할 때 이 캔버스를 그대로 PNG로 만듭니다 (따로 합성하는 단계 없음).
// 캔버스의 실제 픽셀 크기(예: 696×2110)는 그대로 두고, 화면에 보이는 크기만 CSS로 줄입니다.

import { SHOT_W, SHOT_H, $, app, options } from './state.js';
import { updateUI } from './ui.js';

const strip = $('#strip');

// 배치 계산: 여백 P, 칸 사이 간격 G, 아래 글자 영역 FOOT
function layout() {
  const P = 28, G = 14, FOOT = 120, grid = options.layout === 'grid';
  const cols = grid ? 2 : 1, rows = grid ? 2 : 4;
  return { P, G, FOOT, grid, cols, W: P * 2 + cols * SHOT_W + (cols - 1) * G, H: P + rows * SHOT_H + (rows - 1) * G + FOOT };
}

// 색 밝기(0~1): 사람 눈이 초록을 가장 밝게 느끼는 비율로 가중 평균 → 글자·빈 칸 색 결정
function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

export function renderStrip() {
  const { P, G, FOOT, grid, cols, W, H } = layout();
  if (strip.width !== W || strip.height !== H) { strip.width = W; strip.height = H; }
  strip.classList.toggle('grid', grid);                   // CSS: 세로형은 화면 높이에, 2×2는 폭에 맞춰 표시
  const x = strip.getContext('2d');
  const dark = luminance(options.frame) < 0.5;
  x.fillStyle = options.frame; x.fillRect(0, 0, W, H);    // [Canvas] 프레임 배경색
  for (let i = 0; i < 4; i++) {                           // i번째 칸의 위치 = (열, 행)
    const cx = P + (i % cols) * (SHOT_W + G), cy = P + Math.floor(i / cols) * (SHOT_H + G);
    if (app.shots[i]) { x.drawImage(app.shots[i], cx, cy); continue; }
    // 빈 칸: 옅은 판 + 번호. 다음에 찍힐 칸은 분홍 테두리
    x.fillStyle = dark ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.07)'; x.fillRect(cx, cy, SHOT_W, SHOT_H);
    x.fillStyle = dark ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.3)';
    x.font = '700 64px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(String(i + 1), cx + SHOT_W / 2, cy + SHOT_H / 2);
    if (i === app.shots.length) { x.strokeStyle = '#ff6b9a'; x.lineWidth = 6; x.strokeRect(cx + 3, cy + 3, SHOT_W - 6, SHOT_H - 6); }
  }
  x.textBaseline = 'alphabetic';
  x.fillStyle = dark ? '#f8f9fa' : '#212529'; x.textAlign = 'center';
  x.font = '800 44px system-ui, "Malgun Gothic", sans-serif';
  x.fillText('AI 네컷', W / 2, H - FOOT / 2 + 6);
  const d = new Date();
  x.font = '500 22px system-ui, sans-serif'; x.globalAlpha = 0.7;
  x.fillText(`${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`, W / 2, H - FOOT / 2 + 40);
  x.globalAlpha = 1;
}

// 네 칸이 다 차면 저장·공유 준비
let fileUrl = null;
export async function finishStrip() {
  const blob = await new Promise((r) => strip.toBlob(r, 'image/png')); // [Canvas] toBlob: PNG 파일 데이터 (toDataURL보다 메모리를 덜 씀)
  if (fileUrl) URL.revokeObjectURL(fileUrl);              // [Web API] 이전 임시 주소 해제
  fileUrl = URL.createObjectURL(blob);                    // [Web API] 메모리 속 파일에 임시 주소 → <a download>로 저장
  const name = `ai-4cut-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}.png`;
  $('#save').href = fileUrl; $('#save').download = name;  // download 속성: 이동하지 않고 이 이름으로 저장
  // [Web API] Web Share API: 폰의 공유 시트(카톡·인스타 등). 파일 공유를 지원하는 기기에서만 버튼을 보여 줌
  const file = new File([blob], name, { type: 'image/png' });
  const share = $('#share');
  share.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
  share.onclick = () => navigator.share({ files: [file], title: 'AI 네컷' }).catch(() => {}); // 취소해도 오류로 보지 않음
  updateUI();
}

// 판 비우기 (다시 찍기)
export function resetStrip() {
  app.shots = [];
  if (fileUrl) { URL.revokeObjectURL(fileUrl); fileUrl = null; }
  $('#save').removeAttribute('href'); $('#share').hidden = true;
  renderStrip(); updateUI();
}
$('#again').addEventListener('click', resetStrip);
