// ai/vision.js — MediaPipe 라이브러리 불러오기와 작업(모델) 만들기 [MediaPipe]
//
// MediaPipe Tasks Vision = Google의 브라우저용 비전 AI 라이브러리.
// 모델이 하는 일은 "이미지 → 숫자"(사람일 확률 마스크, 얼굴 점 좌표)뿐이고, 그림은 Canvas로 직접 그립니다.

// 라이브러리 본체(JS)와 실행 엔진(WebAssembly) 위치. 버전을 고정해야 캐시와 동작이 안정적
//   주의: 버전은 실제로 있는지 확인 (0.10.22로 적었다가 404가 났던 이슈, DEVLOG 이슈 1)
const VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.1.0';
// Google이 배포하는 학습된 모델 파일
//   셀피 분할: 픽셀마다 "사람일 확률" (입력 256×256)
const SEG_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
//   얼굴 랜드마크: 얼굴마다 점 478개 (얼굴 찾기 + 점 찍기 두 모델이 묶인 .task 파일)
const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

let lib, fileset;
async function vision() {
  // [JS] 동적 import: 효과를 처음 고를 때만 라이브러리를 받음 (첫 화면을 빨리 띄우려고)
  lib ??= await import(`${VISION}/vision_bundle.mjs`);
  // [MediaPipe] FilesetResolver: 브라우저에 맞는 WebAssembly 엔진 파일을 찾아 불러옴
  fileset ??= await lib.FilesetResolver.forVisionTasks(`${VISION}/wasm`);
  return lib;
}

// [MediaPipe] delegate = 모델 계산을 어디서 할지
//   'GPU' = 사용자 기기의 그래픽 칩(WebGL). 폰에도 GPU가 있음. 서버 GPU가 아님
//   'CPU' = 사용자 기기의 CPU(WebAssembly, XNNPACK)
// prefer 'auto'면 GPU 먼저, 실패하면(지원 안 하는 기기) CPU로 다시 만듦
async function create(Task, options, prefer) {
  const tries = prefer === 'CPU' ? ['CPU'] : ['GPU', 'CPU'];
  let lastError;
  for (const delegate of tries) {
    try {
      // [MediaPipe] createFromOptions: 모델 파일을 받아 실행 가능한 작업 객체를 만듦
      const task = await Task.createFromOptions(fileset, { ...options, baseOptions: { ...options.baseOptions, delegate } });
      return { task, delegate };
    } catch (e) { lastError = e; }
  }
  throw lastError;
}

// 셀피 분할 작업
//   mode 'VIDEO': 카메라 프레임용(segmentForVideo). 이전 프레임 정보를 써서 빠르고 덜 떨림. 대신 시각 값이 계속 커져야 함
//   mode 'IMAGE': 올린 사진 한 장용(segment). 같은 모델이라도 모드마다 작업 객체를 따로 만들어야 함
export async function loadSegmenter(prefer = 'auto', mode = 'VIDEO') {
  const { ImageSegmenter } = await vision();
  return create(ImageSegmenter, {
    baseOptions: { modelAssetPath: SEG_MODEL },
    runningMode: mode,
    outputConfidenceMasks: true,    // 픽셀마다 0~1 확률 (부드러운 경계에 필요)
    outputCategoryMask: false,      // 0/1로 딱 잘린 마스크는 안 씀 (경계가 계단처럼 보임)
  }, prefer);
}

// 얼굴 랜드마크 작업
export async function loadFace(prefer = 'auto') {
  const { FaceLandmarker } = await vision();
  return create(FaceLandmarker, {
    baseOptions: { modelAssetPath: FACE_MODEL },
    runningMode: 'VIDEO',
    numFaces: 4,                    // 최대 몇 명까지 찾을지. 늘릴수록 느려짐
  }, prefer);
}
