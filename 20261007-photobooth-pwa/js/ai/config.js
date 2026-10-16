// ai/config.js — 모델 쪽에서 바꿔 볼 값을 한곳에 모음 [JS]
//
// 모델을 직접 개선할 때는 여기 값부터 바꿔 보면 됩니다. 이 객체는 "바꿀 수 있는" 일반 객체라서
//   - 앱: 이 파일의 값을 그대로 씀 (vision.js · segmentation.js · guard.js가 읽음)
//   - 모델 실험실(lab/index.html): 슬라이더로 값을 바꿔 가며 결과를 눈으로 보고, 마음에 드는 값을 여기에 옮겨 적음
// 값을 바꾸고 앱에서 확인하려면 브라우저를 새로고침합니다 (서비스 워커가 새 파일을 먼저 받아옴).

export const AI_CONFIG = {
  // MediaPipe Tasks Vision 라이브러리 버전. 실제로 있는 버전이어야 함 (0.10.22로 적었다가 404, DEVLOG 문제 1)
  mediapipe: { version: '1.1.0' },

  // Google이 배포하는 학습된 모델 파일 (다른 모델로 바꿔 보려면 주소만 바꾸면 됨. 입력·출력 형태가 같아야 함)
  models: {
    // 셀피 분할: 픽셀마다 "사람일 확률" (입력 256×256)
    segmenter: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
    // 얼굴 랜드마크: 얼굴마다 점 478개 (얼굴 찾기 + 점 찍기 두 모델이 묶인 .task 파일)
    face: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  },

  // 얼굴 랜드마크: 최대 몇 명까지 찾을지. 늘릴수록 느려짐
  face: { numFaces: 4 },

  // 분할 마스크: 사람일 확률 → 투명도. low 아래는 완전 투명, high 위는 완전 불투명, 사이는 서서히
  //   (그대로 쓰면 경계가 번지고, 0.5로 딱 자르면 계단처럼 보여서 중간을 택했음)
  mask: { low: 0.3, high: 0.7 },

  // 배경 효과
  background: {
    blurPx: 14,                                             // 흐림 정도
    pastel: ['#ffd6e7', '#e5dbff', '#c5f6fa'],              // 파스텔 대각선 그라데이션 (시작, 가운데, 끝)
    studio: ['#f1f3f5', '#adb5bd'],                         // 스튜디오 원형 그라데이션 (가운데, 바깥)
  },

  // 사진에서 사람만 오려 낼 때 이 투명도(0~255)를 넘는 픽셀만 "내용"으로 보고 둘레에 맞춰 자름
  cutout: { trimAlpha: 40 },

  // 속도 감시 (guard.js): 효과를 켠 채 fps가 slowFps 미만인 상태가 slowSeconds초 이어지면 효과를 끔
  guard: { slowFps: 2, slowSeconds: 4 },
};
