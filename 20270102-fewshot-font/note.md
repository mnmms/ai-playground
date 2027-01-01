---
date: 2027-01-02
title: 예시 글자 4개로 한글 폰트 따라 만들기 (MX-Font 추론)
kind: try
models: [MX-Font]
stack: [Python, uv, PyTorch, Jupyter]
status: wip
run: "uv run jupyter lab mxfont_infer.ipynb"
demo: [demo/result.png]
cost:
verdict:
---

처음 보는 글씨체의 글자 4개만 보여 주고 나머지 글자를 그리게 해 본다. 전체 계획은 [DESIGN.md](DESIGN.md)에 있다.

## 해 본 것

- [MX-Font](https://github.com/clovaai/mxfont) 공개 가중치(중국어 폰트로 학습)로 한글 생성
- 글씨체 4개(주아, 검은고딕, 고운바탕, 나눔펜) × 15자, 예시는 "한글사랑" 4자

## 잘 된 것

- 한글을 배운 적 없는 모델인데 굵기와 획 느낌을 따라 함
- GPU 없이 실행됨: 60자 생성 13.8초 (글자당 0.23초, cpu)

## 안 된 것 · 막힌 점

- **ㅇ이 ㅁ으로 바뀜** (오→모, 아→마). 픽셀 차이(MAE)는 오히려 좋게 나와서 숫자만 보면 놓침
- `Cannot use weights_only=True with a checkpoint that is not in the zipfile format`: 가중치가 옛 형식. 텐서만 들어 있는지 확인하고, 해시 검사를 한 뒤 `weights_only=False`로 염
- 원본 코드의 `font.getsize()`가 Pillow 10에서 없어짐 → `getbbox()`로 바꿈

## 다음에 해 볼 것

- 글자를 제대로 읽을 수 있는지 재는 지표(OCR) 붙이기
- 예시에 ㅇ이 든 글자를 넣으면 나아지는지 보기
