// subject-upload.js — 사진을 올리면 사진 속 사람만 오려 "피사체"로 세우기 [Web API + MediaPipe]
//
// 인생네컷의 "연예인 프레임"처럼, 다른 사람 사진을 내 옆(뒤)에 세우는 기능.
// 사진은 서버로 가지 않고 이 기기 안에서만 처리합니다.

import { SHOT_W, SHOT_H, $ } from './state.js';
import { imageSegmenter, ensureNeeded } from './models.js';
import { cutoutImage } from './ai/segmentation.js';
import { addOverlay } from './overlays.js';
import { setNotice } from './status.js';

// [HTML] <input type="file" accept="image/*">: 폰에서는 앨범·카메라 선택 창이 뜸
$('#subjectFile').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';                                    // 같은 파일을 다시 골라도 change가 나도록 비움
  if (!file) return;
  setNotice('피사체 사진 처리 중…', 0);
  try {
    // [Web API] createImageBitmap: 파일을 그림 데이터로 디코딩. 긴 변이 1280px보다 크면 줄여 처리 시간을 아낌
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const src = document.createElement('canvas');
    src.width = Math.round(bmp.width * k); src.height = Math.round(bmp.height * k);
    src.getContext('2d').drawImage(bmp, 0, 0, src.width, src.height);
    bmp.close();

    // [MediaPipe] 분할(IMAGE 모드)로 사람만 오림. 사람을 못 찾으면 사진 전체를 넣음
    let img = cutoutImage(await imageSegmenter(), src);
    if (img) setNotice(''); else { img = src; setNotice('사진에서 사람을 찾지 못해 사진 전체를 넣었습니다.'); }

    // 처음 크기: 화면 높이의 75% (너무 넓으면 화면 폭의 60%), 위치: 오른쪽 아래, 내 뒤
    let h = SHOT_H * 0.75, w = (h * img.width) / img.height;
    if (w > SHOT_W * 0.6) { w = SHOT_W * 0.6; h = (w * img.height) / img.width; }
    addOverlay({ kind: 'subject', name: '피사체', img, baseW: w, baseH: h, cx: SHOT_W - w / 2 - 24, cy: SHOT_H - h / 2, layer: 'back' });
    ensureNeeded();                                       // 내 뒤에 세우려면 카메라 속 나를 오려야 함 → 분할 모델 준비
  } catch (err) {
    setNotice(`피사체를 넣지 못했습니다 (${err.message ?? err}).`);
  }
});
