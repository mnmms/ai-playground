// transform-ui.js — 화면의 물체(피사체·스티커)를 고르고 자유롭게 옮기고 조절하기 [Web API: Pointer Events·Wheel·Keyboard + DOM]
//
// 마우스·터치로
//   - 물체를 누르면 고르고, 끌면 옮김
//   - 점선 상자 오른쪽 아래 핸들(■)을 끌면 크기, 위쪽 둥근 핸들(●)을 끌면 회전 (0° 근처에서는 똑바로 붙음)
//   - 점선 상자 오른쪽 위 모서리의 빨간 ×를 누르면 삭제
//   - 물체 위에서 마우스 휠 = 크기, Shift + 휠 = 회전
// 키보드로 (물체를 고른 상태에서)
//   - 방향키 = 2px 이동 (Shift와 함께 10px), Delete·Backspace = 삭제, Esc = 고르기 해제
// 도구 줄(#objectTools)
//   - 내 앞/뒤, 크기, 회전, 똑바로, 좌우 뒤집기, 삭제
//
// 점선 상자(#sel)와 핸들은 캔버스가 아니라 위에 겹친 HTML 요소라 촬영 사진에는 찍히지 않습니다.

import { SHOT_W, SHOT_H, $ } from './state.js';
import { view, clientToCanvas } from './camera.js';
import { selected, select, hitTest, size, removeSelected, onSelect, refreshSelection } from './overlays.js';
import { ensureNeeded } from './models.js';

const MIN_SCALE = 0.1, MAX_SCALE = 4;
const clampScale = (s) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));
const DEG = Math.PI / 180;
// 각도를 -180°~180°로 맞추고, 0° 근처(±4°)면 0으로 붙임 (똑바로 세우기 쉽게)
function normalizeRot(r) {
  r = Math.atan2(Math.sin(r), Math.cos(r));
  return Math.abs(r) < 4 * DEG ? 0 : r;
}

// ── 1. 고르기·옮기기 (물체 자체를 끌기) ──
// [Web API] Pointer Events: 마우스·터치·펜을 pointerdown/move/up 한 가지로 처리
let drag = null;                                          // { dx, dy }: 누른 점과 물체 중심의 차이 (끌 때 중심이 튀지 않게)
// 폰에서 끌 때 글자·캔버스가 선택돼 화면이 같이 끌리는 것을 막음 (style.css의 user-select:none과 같이)
view.addEventListener('selectstart', (e) => e.preventDefault());
view.addEventListener('contextmenu', (e) => e.preventDefault());   // 길게 누르면 뜨는 메뉴
view.addEventListener('dragstart', (e) => e.preventDefault());
view.addEventListener('pointerdown', (e) => {
  e.preventDefault();                                     // 브라우저 기본 동작(글자 선택·확대 등) 시작 방지
  const p = clientToCanvas(e);
  const i = hitTest(p);
  select(i);
  if (i < 0) return;
  const o = selected();
  drag = { dx: p.x - o.cx, dy: p.y - o.cy };
  view.setPointerCapture(e.pointerId);                    // [Web API] 손가락이 캔버스 밖으로 나가도 계속 받음
});
view.addEventListener('pointermove', (e) => {
  const o = selected(); if (!drag || !o) return;
  const p = clientToCanvas(e);
  o.cx = p.x - drag.dx; o.cy = p.y - drag.dy;
});
for (const t of ['pointerup', 'pointercancel']) view.addEventListener(t, () => { drag = null; });

// ── 2. 핸들: 크기(■)·회전(●) ──
// 핸들은 점선 상자 안의 HTML 요소. 상자가 CSS로 회전하므로 핸들도 물체와 같이 돌아감
function bindHandle(el, onStart, onMove) {
  let start = null;
  el.addEventListener('pointerdown', (e) => {
    const o = selected(); if (!o) return;
    e.preventDefault(); e.stopPropagation();              // 기본 동작 방지 + 아래 캔버스의 "고르기·옮기기"로 넘어가지 않게
    start = onStart(o, clientToCanvas(e));
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    const o = selected(); if (!start || !o) return;
    onMove(o, clientToCanvas(e), start);
    refreshSelection();                                   // 도구 줄의 크기·회전 막대 값도 같이 움직이게
  });
  for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => { start = null; });
}
// 크기: 중심에서 손가락까지 거리가 처음보다 몇 배가 됐는지만큼 배율을 바꿈 (가로세로 비율 유지)
bindHandle($('#sel .h-size'),
  (o, p) => ({ scale: o.scale, dist: Math.hypot(p.x - o.cx, p.y - o.cy) || 1 }),
  (o, p, s) => { o.scale = clampScale((s.scale * Math.hypot(p.x - o.cx, p.y - o.cy)) / s.dist); });
// 회전: 중심에서 손가락 쪽 각도. 핸들이 물체 "위"에 있으므로 위쪽(-90°)이 회전 0이 되게 +90°
bindHandle($('#sel .h-rot'),
  () => ({}),
  (o, p) => { o.rot = normalizeRot(Math.atan2(p.y - o.cy, p.x - o.cx) + Math.PI / 2); });

// 삭제 버튼(×): 점선 상자 오른쪽 위 모서리. 누르는 순간 아래 캔버스로 넘어가 다른 물체가 골라지지 않게 막고, 뗄 때(click) 삭제
$('#sel .h-del').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); });
$('#sel .h-del').addEventListener('click', (e) => { e.stopPropagation(); removeSelected(); });

// ── 3. 마우스 휠: 크기 / Shift + 휠: 회전 ──
// 물체 위에서만 가로챔 (빈 곳에서는 원래대로 페이지 스크롤)
//   [Web API] passive: false — preventDefault로 스크롤을 막으려면 꼭 필요
view.addEventListener('wheel', (e) => {
  const i = hitTest(clientToCanvas(e));
  if (i < 0) return;
  e.preventDefault();
  select(i);
  const o = selected();
  if (e.shiftKey) o.rot = normalizeRot(o.rot + Math.sign(e.deltaY || e.deltaX) * 5 * DEG);   // 한 칸에 5°
  else o.scale = clampScale(o.scale * Math.exp(-e.deltaY * 0.0015));                         // 휠을 올리면 커짐
  refreshSelection();
}, { passive: false });

// ── 4. 키보드 ──
document.addEventListener('keydown', (e) => {
  const o = selected();
  if (!o || e.target.closest('input, textarea')) return;  // 입력칸(막대 등)을 쓰는 중이면 건드리지 않음
  const step = e.shiftKey ? 10 : 2;
  const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
  if (move) { o.cx += move[0]; o.cy += move[1]; e.preventDefault(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { removeSelected(); e.preventDefault(); }
  else if (e.key === 'Escape') select(-1);
});

// ── 5. 점선 상자: 매 프레임 render.js가 부름 ──
// 위치·크기는 %(카메라 화면 대비)로, 회전은 CSS transform으로 맞춤 (상자의 회전 중심 = 가운데 = 물체 중심)
export function updateSelBox() {
  const o = selected(), sel = $('#sel');
  sel.hidden = !o;
  if (!o) return;
  const { w, h } = size(o);
  Object.assign(sel.style, {
    left: `${((o.cx - w / 2) / SHOT_W) * 100}%`, top: `${((o.cy - h / 2) / SHOT_H) * 100}%`,
    width: `${(w / SHOT_W) * 100}%`, height: `${(h / SHOT_H) * 100}%`,
    transform: `rotate(${o.rot}rad)`,
  });
  sel.style.setProperty('--rot', `${o.rot}rad`);          // × 버튼이 상자와 같이 돌아가도 똑바로 서 있게 (style.css .h-del)
}

// ── 6. 도구 줄 ──
// 고른 물체가 바뀌거나 값이 바뀌면 도구를 보이거나 숨기고, 막대 값을 그 물체에 맞춤
onSelect((o) => {
  $('#objectTools').hidden = !o;
  if (!o) return;
  $('#objSize').value = Math.round(o.scale * 100);
  $('#objRotate').value = Math.round(o.rot / DEG);
  $('#objLayer').textContent = o.layer === 'back' ? '내 앞으로' : '내 뒤로';   // 버튼 이름 = 누르면 일어나는 일
});
$('#objLayer').addEventListener('click', () => {
  const o = selected(); if (!o) return;
  o.layer = o.layer === 'back' ? 'front' : 'back';
  refreshSelection();
  ensureNeeded();                                         // 내 뒤로 보냈다면 카메라 속 나를 오려야 하므로 분할 모델 준비
});
$('#objSize').addEventListener('input', (e) => { const o = selected(); if (o) o.scale = clampScale(Number(e.target.value) / 100); }); // 중심 기준
$('#objRotate').addEventListener('input', (e) => { const o = selected(); if (o) o.rot = Number(e.target.value) * DEG; });
$('#objStraight').addEventListener('click', () => { const o = selected(); if (o) { o.rot = 0; refreshSelection(); } });
$('#objFlip').addEventListener('click', () => { const o = selected(); if (o) o.flip = !o.flip; });
$('#objDelete').addEventListener('click', removeSelected);
