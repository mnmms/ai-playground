// options.js — 옵션 버튼 (배경·얼굴 스티커·배치·프레임·타이머·처리 장치) [Web API: DOM 이벤트]
//
// 줄(.row[data-group])마다 클릭 하나만 듣고, 눌린 버튼의 data-v 값을 options에 넣음 (이벤트 위임)
// 선택 표시는 aria-pressed 속성 (CSS도 이걸 보고 색을 바꿈)

import { options } from './state.js';
import { ensure, resetModels } from './models.js';
import { renderStrip } from './strip.js';
import { updateUI } from './ui.js';

for (const row of document.querySelectorAll('.row[data-group]')) {
  row.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;                         // 촬영 중 잠긴 버튼 (ui.js)
    row.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    const g = row.dataset.group, v = b.dataset.v;
    options[g] = g === 'delay' ? Number(v) : v;
    if (g === 'bg' && v !== 'none') ensure('seg');        // 배경을 바꾸려면 분할 모델
    if (g === 'sticker' && v !== 'none') ensure('face');  // 얼굴 스티커는 얼굴 랜드마크 모델
    if (g === 'device') resetModels();                    // 처리 장치를 바꾸면 모델을 새로 만듦
    if (g === 'layout' || g === 'frame') renderStrip();   // 네컷 판 모양이 바뀜
    updateUI();
  });
}
