// models.js — AI 모델을 필요할 때 한 번 불러오고, 처리 장치를 바꾸면 다시 만들기 [MediaPipe]
//
// 모델은 효과를 처음 고를 때만 받습니다 (첫 화면을 빨리 띄우고, 안 쓰는 모델은 받지 않으려고).

import { options, models, timing } from './state.js';
import { loadSegmenter, loadFace } from './ai/vision.js';
import { hasBackOverlay } from './overlays.js';
import { renderStatus, setLoadError } from './status.js';

// 카메라 속 나를 오려야 하는가: 배경을 바꾸거나, 내 뒤에 둔 물체가 있으면
export const needSeg = () => options.bg !== 'none' || hasBackOverlay();

// 카메라용 모델이 아직 없으면 불러옴. kind: 'seg'(배경 분할) / 'face'(얼굴 랜드마크)
export async function ensure(kind) {
  if (models[kind]) return;                               // 이미 있거나 불러오는 중
  models[kind] = 'loading'; setLoadError('');
  try {
    models[kind] = await (kind === 'seg' ? loadSegmenter(options.device) : loadFace(options.device));
    timing[kind] = 0;
  } catch (e) {
    models[kind] = null;
    setLoadError(`모델을 불러오지 못했습니다 (${e.message ?? e}). 인터넷 연결을 확인해 주세요.`);
  }
  renderStatus();
}

// 피사체 사진용 분할 모델 (IMAGE 모드, 사진을 처음 올릴 때 한 번)
export async function imageSegmenter() {
  if (!models.segImage) models.segImage = await loadSegmenter(options.device, 'IMAGE');
  return models.segImage.task;
}

// 지금 옵션·화면 상태에 필요한 모델을 모두 준비 (배경·내 뒤 물체 → 분할, 얼굴 스티커 → 랜드마크)
export function ensureNeeded() {
  if (needSeg()) ensure('seg');
  if (options.sticker !== 'none') ensure('face');
}

// 처리 장치(자동/CPU)를 바꾸면 만든 모델을 모두 닫고, 쓰던 것만 새 장치로 다시 만듦
export function resetModels() {
  for (const k of ['seg', 'face', 'segImage']) {
    if (models[k]?.task) models[k].task.close();          // [MediaPipe] 작업이 잡은 메모리·GPU 자원 해제
    models[k] = null;
  }
  timing.seg = 0; timing.face = 0;
  ensureNeeded();
}
