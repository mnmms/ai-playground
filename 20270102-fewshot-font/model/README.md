# 모델 실험: AI로 라벨 글씨체 배우기

글자 몇 개를 보고 나머지를 그리는 모델 [MX-Font](https://github.com/clovaai/mxfont)로 라벨 글씨체를 배울 수 있는지 봅니다. **결과는 [RESULTS.md](RESULTS.md)**, 설계는 [../DESIGN.md](../DESIGN.md)에 있습니다.

| 순서 | 파일 | 하는 일 | GPU |
|---|---|---|---|
| 1 | `1_infer.ipynb` | 추가 학습 없이 한글을 그려 보기 | 없어도 됨 |
| 2 | `2_train.ipynb` | 라벨 글씨체 학습, 네 가지 상태 비교 | **필요** (CPU는 동작 확인만) |
| 3 | `make_font.py` | 학습한 모델로 TTF 만들기 | 있으면 빠름 |
| | `fontlib.py` | 위 세 파일이 함께 쓰는 함수 | |

## 실행

**Windows에서는 WSL 터미널에서 실행합니다.** PowerShell에서 `uv sync`를 하면 CPU용 PyTorch가 깔려 GPU를 못 씁니다.

```bash
cd 20270102-fewshot-font
uv sync
uv run python -c "import torch; print(torch.cuda.is_available())"     # True가 나와야 GPU 사용
mkdir -p outputs        # 라벨 사진을 outputs/label.png로 넣기 (원본 크기 1179x2556 그대로)
uv run jupyter lab model/2_train.ipynb
```

**Run → Run All Cells**를 누르고, 1번 칸 출력이 `장치: cuda`인지 확인합니다. 학습이 끝나면:

```bash
uv run python model/make_font.py --chars "오히려 좋아"     # 몇 글자만 확인
uv run python model/make_font.py                          # 자주 쓰는 한글 2,350자 → outputs/MyLabelAI.ttf
```

## 문제가 생기면

- **`Cannot use weights_only=True ...`**: 가중치가 옛 형식이라 나는 에러. 해시를 확인한 뒤 여는 방식으로 해결해 둠
- **`'FreeTypeFont' object has no attribute 'getsize'`**: 원본 MX-Font 코드를 최신 Pillow로 돌리면 남. `getbbox()`로 바꿔 둠
- **내려받기가 중간에 끊김**: `outputs/mxfont`와 `outputs/fonts`만 지우고 다시 실행
- **`CUDA out of memory`**: `2_train.ipynb` 1번 칸의 `batch=8`을 `4`로 줄이기 (8은 약 5GB로 계산한 값, GPU에서 직접 재지는 않음)
- **`줄 위치를 1179x2556 사진에 맞춰 뒀는데 ...`**: 옮기면서 사진 크기가 줄어든 것. 원본 파일을 넣기

MX-Font 코드와 가중치는 MIT(NAVER Corp.), 학습용 폰트는 Google Fonts의 OFL, potracer는 GPL입니다. 모두 실행할 때 내려받습니다.
