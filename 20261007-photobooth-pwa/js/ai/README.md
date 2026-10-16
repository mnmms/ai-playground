# 모델 쪽 (`js/ai/`): 직접 개선하는 곳

> 이 폴더와 [`lab/`](../../lab/)(모델 실험실)은 **사용자가 직접 모델을 개선하는 영역**입니다.
> Claude는 요청이 없으면 이 폴더의 파일을 수정하지 않습니다. 앱 쪽 작업 중에 모델 코드를 바꿔야 할 일이 생겨도 여기는 건드리지 않고 알려 줍니다.

앱의 카메라·옵션·네컷 판 코드와 모델 코드를 분리해 두었습니다. 모델은 "이미지 → 숫자(사람일 확률, 얼굴 점 좌표)"까지만 하고, 그림은 Canvas로 직접 그립니다.

## 파일 지도

| 파일 | 하는 일 | 바꾸는 경우 |
|---|---|---|
| [`config.js`](config.js) | **바꿔 볼 값을 한곳에** (모델 파일 주소, 마스크 기준, 흐림, 그라데이션 색, 얼굴 수, 속도 감시 기준) | 값만 조정할 때. **여기부터 시작** |
| [`vision.js`](vision.js) | MediaPipe 라이브러리 불러오기, 모델(작업 객체) 만들기, GPU → CPU 대체 | 모델을 바꾸거나 MediaPipe 옵션을 줄 때 |
| [`segmentation.js`](segmentation.js) | 분할 마스크 → 투명도 → 사람만 오려 내기, 배경 그리기 | 마스크 경계·배경 효과를 개선할 때 |
| [`face-stickers.js`](face-stickers.js) | 얼굴 랜드마크 점 → 얼굴 스티커 도형 그리기 | 스티커 모양·위치를 바꿀 때 |
| [`guard.js`](guard.js) | 효과를 켠 채 너무 느리면 끌지 판단 | 감시 방식을 바꿀 때 (기준 값은 config.js) |
| [`../models.js`](../models.js) | 모델을 필요할 때 한 번 불러오고, 처리 장치를 바꾸면 다시 만듦 | **앱과 이어지는 곳**: 바꾸면 앱 동작에 영향 |
| [`../../lab/`](../../lab/) | **모델 실험실**: 앱과 따로 모델 코드만 불러 사진·카메라에 돌려 봄 | 눈으로 보며 개선할 때 |

## 개선하는 순서

1. **실험실 열기** (이 앱 폴더에서 서버를 켜고 주소를 엽니다)

   ```bash
   python -m http.server 5173
   ```

   → http://localhost:5173/lab/ 에서 사진을 올리거나 카메라를 켭니다. 모델(배경 분할 / 얼굴 랜드마크)과 보기(원본 · 마스크 · 오린 사람 · 합성 · 점 · 스티커), 처리 장치(자동 / CPU만)를 고르면 결과와 처리 시간(ms)이 보입니다.
2. **값부터 바꿔 보기:** 실험실의 슬라이더(마스크 low·high, 흐림, 최대 얼굴 수)는 `AI_CONFIG`를 바로 바꿉니다. 마음에 드는 값을 `config.js`에 옮겨 적습니다(실험실 아래에 붙여넣을 형태로 보여 줌).
3. **코드를 고치기:** `segmentation.js` · `face-stickers.js` · `vision.js`를 고치고 실험실을 새로고침하면 바로 반영됩니다. 새로고침 후에도 예전 결과가 보이면 **Ctrl+Shift+R**(강력 새로고침)을 합니다. `python -m http.server`는 캐시 설정이 없어서 브라우저가 예전 파일을 쓰는 경우가 있습니다.
4. **앱에서 확인:** 앱(http://localhost:5173/)에서 같은 효과를 켜 보고 상태 줄의 `ms`(모델이 한 프레임을 처리하는 시간)를 봅니다. 33ms를 넘으면 30fps가 안 나옵니다. 폰에서는 꼭 폰으로 확인합니다(PC보다 훨씬 느릴 수 있음).

## 앱과 만나는 약속 (바꾸면 앱도 같이 고쳐야 함)

| 함수 | 받는 것 → 돌려주는 것 | 쓰는 곳 |
|---|---|---|
| `loadSegmenter(prefer, mode)` · `loadFace(prefer)` | 장치(`'auto'`/`'CPU'`), 모드 → `{ task, delegate }` | `models.js` |
| `cutPerson(video, mask)` | 카메라 프레임 + 분할 마스크 → 사람만 남긴 캔버스(원본과 같은 크기) | `render.js` |
| `cutoutImage(segmenter, source)` | 올린 사진 → 사람 둘레에 맞춰 자른 투명 캔버스(없으면 `null`) | `subject-upload.js` |
| `drawBackground(ctx, kind, w, h, drawFrame, video)` | 배경 종류(`none`·`blur`·`pastel`·`studio`) | `render.js` |
| `drawFaceStickers(ctx, kind, faces, toView)` | 스티커 종류(`cat`·`glasses`·`blush`·`angry`), 얼굴 점들, 점 → 화면 좌표 함수 | `render.js` |
| `shouldDisableEffects(fps, active)` | 1초마다 fps → 효과를 꺼야 하면 `true` | `render.js` |

- 효과 종류 이름(`cat` 등)은 `index.html` 버튼의 `data-v` 값과 같아야 합니다.
- 얼굴 스티커는 **화면 좌표**(자르기·좌우 반전이 이미 반영된 좌표)로 그립니다. `toView`가 전면 카메라는 반전, 후면은 반전 없이 바꿔 주므로, 스티커 코드에서 좌우를 가정하지 않습니다(눈 좌우도 화면 x로 정함, DEVLOG 문제 3).

## MediaPipe를 쓸 때 주의

- **VIDEO 모드**는 시각 값(`timestamp`)이 매번 커져야 합니다. 같은 값을 두 번 넣으면 오류가 납니다 (`render.js`, 실험실이 `Math.max(now, 이전 + 1)`로 처리).
- 결과 객체는 쓰고 나서 `result.close()`로 메모리를 풀어 줍니다. 안 하면 계속 늘어납니다.
- 같은 모델이라도 **모드마다 작업 객체를 따로** 만듭니다(카메라는 VIDEO, 올린 사진은 IMAGE).
- GPU 모드에서 마스크를 JS 배열로 꺼내면 GPU → CPU 복사 비용이 듭니다(`getAsFloat32Array`).
- 처음 쓸 때만 모델 파일을 내려받고 서비스 워커가 캐시합니다. 모델 파일 주소를 바꾸면 처음에는 다시 받습니다.
- 관찰 하나: 미리보기 창(소프트웨어 GPU)에서 사진 한 장으로 얼굴 랜드마크를 돌렸을 때 GPU는 0명, CPU는 1명을 찾았습니다. 같은 사진·같은 모델이라 원인은 확인하지 못했고, 실제 기기에서 다시 봐야 합니다.

## 새 모델·효과를 추가하는 순서 (예: 손 랜드마크)

1. `vision.js`에 `loadHand(prefer)` 추가 (`create(HandLandmarker, …)`), 모델 주소는 `config.js`에.
2. 그리는 코드를 `js/ai/`에 새 파일로 (`hand-effects.js` 등).
3. `models.js`의 `ensure()`에 종류 추가, `state.js`의 `models`에 자리 추가 (앱 쪽 연결).
4. `render.js`에서 호출 (앱 쪽 연결), `index.html`에 옵션 버튼, `options.js`에 처리.
5. `sw.js`의 `MODULES`에 새 파일을 넣고 `SHELL` 캐시 버전을 올립니다 (안 하면 오프라인에서 새 파일이 빠짐).
6. `lab/lab.js`에 보기를 추가해 실험실에서도 확인합니다.

3~4번은 앱 쪽 파일이라 Claude에게 맡겨도 되고, 직접 하셔도 됩니다.

## 개선 아이디어

- **마스크 경계 부드럽게:** 마스크를 살짝 흐리거나, 이전 프레임과 섞어 떨림을 줄이기 (`segmentation.js`의 `maskToAlpha`). 머리카락·옷 가장자리가 거칠고 뒤쪽 사람 일부가 남는 문제 (note.md).
- **얼굴을 못 찾는 경우:** 고개를 숙인 작은 얼굴을 못 찾음 (note.md). MediaPipe의 `FaceLandmarker` 옵션(`minFaceDetectionConfidence`, `minFacePresenceConfidence`, `minTrackingConfidence`)을 `vision.js`에서 줘 보고 `config.js`로 뺄 수 있습니다.
- **폰에서 느릴 때:** 입력 크기를 줄이거나, 모델을 2프레임에 한 번만 돌리고 사이에는 마지막 마스크·점을 재사용하기. 효과를 켠 채 4초 연속 2fps 미만이면 효과를 끄는 감시는 이미 있음(`guard.js`).
- **다른 분할 모델 비교:** MediaPipe가 배포하는 다른 분할 모델(`selfie_multiclass`, `deeplab` 등)로 `config.js`의 주소를 바꿔 비교. 출력 형태(마스크 개수·종류)가 달라서 `segmentation.js`를 같이 고쳐야 할 수 있어 먼저 확인이 필요합니다.
- **스티커를 그림 파일(PNG)로:** 지금은 Canvas 도형입니다 (`face-stickers.js`).

## 기록 규칙

- 값을 바꾸면 이유를 `config.js` 주석에 한 줄 남깁니다 (예: "low 0.3 → 0.4: 뒤쪽 사람이 덜 남음, 대신 머리카락이 잘림").
- 처리 시간(ms)·fps는 **실제로 잰 것만** 적습니다. 어떤 기기에서 쟀는지(PC · 폰, GPU · CPU)도 같이.
- 시행착오는 `DEVLOG.md` 4절 표(증상 · 원인 · 해결 · 배운 점)에 한 줄 추가합니다.
