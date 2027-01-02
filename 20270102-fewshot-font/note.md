---
date: 2027-01-02
title: 라벨 글씨체로 내 폰트 만들기 (MX-Font)
kind: try
models: [MX-Font]
stack: [Python, uv, PyTorch, Jupyter, potracer, fontTools, Playwright]
status: wip
run: "uv run jupyter lab label_font_train.ipynb"
demo: [demo/result.png, demo/compare_label.png, demo/compare_new.png]
cost:
verdict:
---

라벨 사진 한 장의 글씨체를 학습해 한글 전체를 만들고, 원하는 글귀와 캘린더에 쓸 폰트로 만든다. 전체 계획은 [DESIGN.md](DESIGN.md)에 있다.

## 해 본 것

- [MX-Font](https://github.com/clovaai/mxfont) 공개 가중치(중국어 폰트로 학습)로 한글 생성
- 글씨체 4개(주아, 검은고딕, 고운바탕, 나눔펜) × 15자, 예시는 "한글사랑" 4자
- 라벨 사진에서 글자 67개를 잘라 학습에 사용 (`label_font_train.ipynb`). 네 가지 상태를 비교

## 잘 된 것

- 한글을 배운 적 없는 모델인데 굵기와 획 느낌을 따라 함
- GPU 없이 실행됨: 60자 생성 13.8초 (글자당 0.23초, cpu)
- 라벨 학습(C)은 CPU로 10번만 해도 안 본 라벨 글자와의 차이가 0.087 → 0.081. 횟수가 적어 결론은 아님
- 모델 없이 원티드 산스의 획을 직접 고친 폰트가 라벨 사진과 훨씬 비슷함. 만드는 데 3초

## 안 된 것 · 막힌 점

- **ㅇ이 ㅁ으로 바뀜** (오→모, 아→마). 픽셀 차이(MAE)는 오히려 좋게 나와서 숫자만 보면 놓침
- `Cannot use weights_only=True with a checkpoint that is not in the zipfile format`: 가중치가 옛 형식. 텐서만 들어 있는지 확인하고, 해시 검사를 한 뒤 `weights_only=False`로 염
- 원본 코드의 `font.getsize()`가 Pillow 10에서 없어짐 → `getbbox()`로 바꿈
- CPU 학습은 2장 묶음 한 번에 약 7초라 실제 학습은 GPU로 해야 함. 10번 학습으로는 ㅇ이 아직 ㅁ으로 나옴
- 라벨 글자 높이가 28px뿐이라 그대로 예시로 쓰면 번진 모양까지 글씨체로 배움 → 일부러 번지게 만든 예시로 학습해 번짐을 무시하게 함
- 숫자가 좋아도 글자가 틀릴 수 있음: ㅇ 정확도 78%인데 눈으로 보면 라벨 글씨체에서는 ㅇ이 거의 ㅁ
- 만든 폰트가 글자 대신 검은 네모로 나옴: potracer는 참(True)을 흰색으로 봄 → 조건을 반대로 넣어 해결

## 다음에 해 볼 것

- 노트북 GPU로 전체 학습 후 A · B · C 비교
- 학습한 모델로 한글 2,350자 폰트 만들고 잘못 그린 글자 확인
- 글귀 라벨과 캘린더를 실제로 인쇄해 보기
