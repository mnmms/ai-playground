// overlays.js — 카메라 화면 위에 놓인 "물체" 목록 (올린 사진의 피사체 등) [Canvas]
//
// 물체 하나 = {
//   kind: 'subject'(올린 사진에서 오린 사람) | 'sticker'(스티커 팩),  name: 이름,
//   img: 그릴 그림(캔버스·이미지),
//   cx, cy: 중심 위치(카메라 화면 캔버스 좌표),  baseW, baseH: 크기 100%일 때 폭·높이,
//   scale: 크기 배율,  rot: 회전(라디안),  flip: 좌우 뒤집기,
//   layer: 'back'(내 뒤: 배경과 나 사이) | 'front'(내 앞: 맨 위)
// }
// 위치를 "중심"으로 저장하는 이유: 회전·크기 조절이 모두 중심 기준이라 계산이 단순해짐
//
// 이 파일은 목록과 계산만 담당하고, 마우스·버튼 처리는 transform-ui.js가 합니다.

export const overlays = [];
let selectedIndex = -1;
const listeners = [];

export const size = (o) => ({ w: o.baseW * o.scale, h: o.baseH * o.scale });
export const selected = () => overlays[selectedIndex] ?? null;

// 고른 물체가 바뀌면 알려 줄 함수 등록 (transform-ui.js가 도구 버튼을 보이고 숨기는 데 씀)
export function onSelect(fn) { listeners.push(fn); }
export function select(i) { selectedIndex = i; refreshSelection(); }
// 고른 물체의 값(층·크기 등)이 바뀌었을 때 도구 표시를 다시 맞추라고 알림
export function refreshSelection() { listeners.forEach((fn) => fn(selected())); }

export function addOverlay(o) {
  overlays.push({ scale: 1, rot: 0, flip: false, layer: 'front', ...o });
  select(overlays.length - 1);
}
export function removeSelected() {
  if (selectedIndex < 0) return;
  overlays.splice(selectedIndex, 1);
  select(-1);
}

// 내 뒤에 둔 물체가 있는가 (있으면 카메라 속 나를 오려 그 위에 다시 얹어야 함 → models.js의 needSeg)
export const hasBackOverlay = () => overlays.some((o) => o.layer === 'back');

// layer('back'/'front')에 속한 물체를 그림
//   [Canvas] 중심으로 옮기고(translate) → 돌리고(rotate) → 뒤집고(scale -1) → 중심 기준으로 그림
//   물체는 카메라처럼 거울 반전하지 않음 (올린 사진의 글자가 뒤집히지 않게)
export function drawOverlays(ctx, layer) {
  for (const o of overlays) {
    if (o.layer !== layer) continue;
    const { w, h } = size(o);
    ctx.save();
    ctx.translate(o.cx, o.cy);
    ctx.rotate(o.rot);
    if (o.flip) ctx.scale(-1, 1);
    ctx.drawImage(o.img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
}

// 점 p(캔버스 좌표)를 누른 물체 번호 (없으면 -1)
//   위에 그려진 것부터 확인: 내 앞 → 내 뒤, 같은 층이면 나중에 넣은 것 먼저
//   회전된 물체는 점을 물체 기준 좌표로 되돌려(-rot 회전) 사각형 안인지 봄
export function hitTest(p) {
  const order = overlays.map((_, i) => i)
    .sort((a, b) => (overlays[b].layer === 'front') - (overlays[a].layer === 'front') || b - a);
  return order.find((i) => {
    const o = overlays[i], { w, h } = size(o);
    const dx = p.x - o.cx, dy = p.y - o.cy, c = Math.cos(-o.rot), s = Math.sin(-o.rot);
    const lx = dx * c - dy * s, ly = dx * s + dy * c;    // 물체 기준 좌표
    return Math.abs(lx) <= w / 2 && Math.abs(ly) <= h / 2;
  }) ?? -1;
}
