// transform-ui.js — 화면의 물체를 고르고 옮기고 조절하기 [Web API: Pointer Events + DOM]
//
// - 카메라 화면을 누르면 그 자리의 물체를 고르고, 끌면 옮김
// - 고른 물체 둘레에 점선 상자(#sel). 캔버스가 아니라 위에 겹친 HTML 요소라 촬영 사진에는 찍히지 않음
// - 아래 도구 버튼(#objectTools): 내 앞/뒤, 크기, 좌우 뒤집기, 삭제

import { SHOT_W, SHOT_H, $ } from './state.js';
import { view, clientToCanvas } from './camera.js';
import { selected, select, hitTest, size, removeSelected, onSelect, refreshSelection } from './overlays.js';
import { ensureNeeded } from './models.js';

// ── 고르기·끌기 ──
// [Web API] Pointer Events: 마우스·터치·펜을 pointerdown/move/up 한 가지로 처리
let drag = null;                                          // { dx, dy }: 누른 점과 물체 중심의 차이 (끌 때 중심이 튀지 않게)
view.addEventListener('pointerdown', (e) => {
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

// ── 점선 상자: 매 프레임 render.js가 부름 ──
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
}

// ── 도구 버튼 ──
// 고른 물체가 바뀌면 도구를 보이거나 숨기고, 값을 그 물체에 맞춤
onSelect((o) => {
  $('#objectTools').hidden = !o;
  if (!o) return;
  $('#objSize').value = Math.round(o.scale * 100);
  $('#objLayer').textContent = o.layer === 'back' ? '내 앞으로' : '내 뒤로';   // 버튼 이름 = 누르면 일어나는 일
});
$('#objLayer').addEventListener('click', () => {
  const o = selected(); if (!o) return;
  o.layer = o.layer === 'back' ? 'front' : 'back';
  refreshSelection();                                     // 버튼 문구(내 앞으로/내 뒤로) 다시 맞춤
  ensureNeeded();                                         // 내 뒤로 보냈다면 카메라 속 나를 오려야 하므로 분할 모델 준비
});
$('#objSize').addEventListener('input', (e) => { const o = selected(); if (o) o.scale = Number(e.target.value) / 100; }); // 중심 기준으로 커지고 작아짐
$('#objFlip').addEventListener('click', () => { const o = selected(); if (o) o.flip = !o.flip; });
$('#objDelete').addEventListener('click', removeSelected);
