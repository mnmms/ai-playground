// sticker-pack.js — 스티커 팩: 그림 스티커를 골라 화면에 놓기 [Web API: fetch·Image + DOM]
//
// stickers/index.json        → { "packs": ["muhan", …] }  팩 목록
// stickers/<팩>/index.json   → { name, credit, items: [{ file, name }] }  팩 안의 스티커
// 썸네일을 누르면 그 스티커를 카메라 화면 가운데에 "내 앞" 물체로 놓음.
// 놓은 뒤에는 피사체와 똑같이 끌어서 옮기고, 크기·회전을 바꿀 수 있음 (overlays.js · transform-ui.js)
//
// stickers/ 폴더가 없으면(공개 배포본: 다른 작가 그림이라 .vercelignore로 뺌) 이 줄을 숨기고 끝냄.

import { SHOT_W, SHOT_H, $ } from './state.js';
import { addOverlay, overlays } from './overlays.js';

// [Web API] fetch로 JSON 읽기. 없거나 실패하면 null
async function getJson(url) {
  try {
    const r = await fetch(url);
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

// [Web API] 그림 불러오기. decode()가 끝나야 캔버스에 바로 그릴 수 있음
async function loadImage(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

// 스티커 하나를 화면에 놓기: 처음 폭 = 화면 폭의 35% (세로로 긴 스티커는 높이 45%까지), 가운데에서 조금씩 비켜 놓음
function place(img, name) {
  let w = SHOT_W * 0.35, h = (w * img.naturalHeight) / img.naturalWidth;
  if (h > SHOT_H * 0.45) { h = SHOT_H * 0.45; w = (h * img.naturalWidth) / img.naturalHeight; }
  const shift = (overlays.length % 5) * 18;               // 여러 개를 놓아도 정확히 겹치지 않게
  addOverlay({ kind: 'sticker', name, img, baseW: w, baseH: h, cx: SHOT_W / 2 + shift, cy: SHOT_H * 0.35 + shift, layer: 'front' });
}

async function init() {
  const index = await getJson('stickers/index.json');
  if (!index?.packs?.length) return;                      // 스티커 폴더 없음 → 줄 숨긴 채로 끝
  const grid = $('#packGrid'), credits = [];
  for (const pack of index.packs) {
    const info = await getJson(`stickers/${pack}/index.json`);
    if (!info) continue;
    if (info.credit) credits.push(`${info.name}: ${info.credit}`);
    for (const item of info.items) {
      const src = `stickers/${pack}/${item.file}`;
      // 썸네일 버튼 (그림은 브라우저가 알아서 받음). 누를 때 원본을 불러 화면에 놓음
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'pack-item'; b.title = item.name;
      b.innerHTML = `<img src="${src}" alt="${item.name}" loading="lazy">`;
      b.addEventListener('click', async () => place(await loadImage(src), item.name));
      grid.appendChild(b);
    }
  }
  if (!grid.children.length) return;
  $('#packCredit').textContent = credits.length ? `그림 ${credits.join(', ')}` : '';
  $('#packRow').hidden = false;
}

init();
