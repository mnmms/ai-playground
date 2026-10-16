// main.js — 앱 시작점 (index.html이 이 파일 하나만 불러옴) [JS ES 모듈]
//
// 각 모듈은 import될 때 자기 버튼·이벤트를 스스로 등록합니다. 여기서는 모듈을 모으고 시작 순서만 정합니다.
//
//   state.js          공유 값 (상수·옵션·촬영 상태·모델)
//   camera.js         카메라 켜기·끄기, 자르기·거울 반전, 좌표 변환
//   render.js         매 프레임 그리기 (겹치는 순서)
//   models.js         AI 모델 불러오기·바꾸기        ai/vision.js · ai/segmentation.js · ai/face-stickers.js
//   overlays.js       화면에 놓인 물체(피사체·스티커) 목록·그리기·찾기
//   transform-ui.js   물체 고르기·옮기기·조절 도구
//   subject-upload.js 사진 → 사람 오려 피사체로
//   sticker-pack.js   스티커 팩: 그림 스티커를 골라 화면에 놓기 (stickers/ 폴더가 있을 때만)
//   options.js        옵션 버튼
//   shoot.js          촬영 (타이머·한 컷)
//   strip.js          네컷 판 그리기·저장·공유
//   ui.js · status.js 버튼 상태, 상태 줄
//   ai/               모델 쪽 (직접 개선하는 영역, js/ai/README.md): config(값) · vision(모델 만들기) · segmentation · face-stickers · guard(느리면 효과 끄기)
//   pwa.js            서비스 워커·앱 설치

import './options.js';
import './transform-ui.js';
import './subject-upload.js';
import './sticker-pack.js';
import './shoot.js';
import './pwa.js';
import { renderStrip } from './strip.js';
import { updateUI } from './ui.js';
import { startLoop } from './render.js';
import { startCamera } from './camera.js';

renderStrip();      // 빈 네컷 판
updateUI();         // 버튼 상태
startLoop();        // 매 프레임 그리기 시작 (카메라가 켜지면 그려짐)
startCamera();      // 카메라 켜기 (권한 창)
