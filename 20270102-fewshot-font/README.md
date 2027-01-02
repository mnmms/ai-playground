# 라벨 글씨체로 내 폰트 만들기 (MX-Font)

글자 몇 개를 보여 주면 그 글씨체로 다른 글자를 그리는 모델을 돌려 보고, 라벨 사진의 글씨체를 학습시킵니다. 계획은 [DESIGN.md](DESIGN.md), 결과 기록은 [note.md](note.md)에 있습니다.

![결과](demo/result.png)

## 준비물

- 내 컴퓨터: [uv](https://docs.astral.sh/uv/), git, 인터넷(첫 실행 때 모델과 폰트를 받음). API 키는 필요 없음. 라벨 글씨체 학습에는 NVIDIA GPU 권장
- Colab: 구글 계정만 있으면 됨

## 바로 쓰기 (모델 없이, GPU 필요 없음)

원티드 산스의 획을 라벨처럼 직접 고친 폰트입니다. 몇 초면 만들어집니다.

```bash
uv sync
uv run python edit_font.py                         # outputs/MyLabelClean.ttf
uv run playwright install chromium                 # 처음 한 번만. WSL에서는 --with-deps를 붙인다
uv run python make_image.py label                  # templates/phrase.txt의 글귀
uv run python make_image.py calendar --month 2027-02
```

모델로 만든 폰트를 쓰려면 `make_image.py`에 `--font outputs/MyLabel.ttf`를 붙입니다.

## 노트북

| 노트북 | 하는 일 | GPU |
|---|---|---|
| `mxfont_infer.ipynb` | 추가 학습 없이 돌려 보기 | 없어도 됨 |
| `label_font_train.ipynb` | 라벨 글씨체 학습, 네 가지 상태 비교 | **필요** (CPU는 동작 확인만) |

## 라벨 글씨체 학습 (GPU)

**Windows에서는 WSL 터미널에서 실행합니다.** PowerShell에서 `uv sync`를 하면 CPU용 PyTorch가 깔려 GPU를 못 씁니다.

```bash
git fetch origin && git switch feat/fewshot-font     # master에 합친 뒤에는 생략
cd 20270102-fewshot-font
uv sync
uv run python -c "import torch; print(torch.cuda.is_available())"     # True가 나와야 GPU 사용
mkdir -p outputs       # 여기에 라벨 사진을 label.png로 넣기 (원본 크기 1179x2556 그대로)
uv run jupyter lab label_font_train.ipynb
```

**Run → Run All Cells**를 누릅니다. 1번 칸 출력이 `장치: cuda`인지 확인하세요. 학습한 모델은 `outputs/model_C.pth`에 저장됩니다.

macOS는 같은 명령이지만 CPU로 돌아갑니다.

## 폰트 만들기

학습이 끝나 `outputs/model_C.pth`가 생긴 뒤 실행합니다.

```bash
uv run python make_font.py --chars "오히려 좋아"   # 먼저 몇 글자만 확인
uv run python make_font.py                        # 자주 쓰는 한글 2,350자
```

`outputs/MyLabel.ttf`가 나옵니다. 설치하면 피그마나 워드에서도 쓸 수 있습니다. 만들지 않은 한글은 원티드 산스 모양으로 남습니다.

## 글귀 라벨 · 캘린더 만들기

```bash
uv run playwright install --with-deps chromium     # 처음 한 번만
uv run python make_image.py label --text templates/phrase.txt
uv run python make_image.py calendar --month 2027-02 --phrase "천천히 해도 괜찮아"
```

`outputs/`에 PNG와 인쇄용 PDF가 생깁니다. 캘린더는 A4 가로이고 공휴일 표시는 없습니다. 번짐 세기는 `--wobble`(흔들림), `--blur`(흐림)로 바꿉니다.

새 모양은 `templates/`에 HTML을 추가해 늘립니다.

## 추론만 해 보기

Windows PowerShell · macOS 같은 명령입니다.

```bash
cd 20270102-fewshot-font
uv sync
uv run jupyter lab mxfont_infer.ipynb
```

5번 칸의 `REF_CHARS`(예시 글자), `TARGETS`(만들 글자), `STYLES`(글씨체)를 바꿔 볼 수 있습니다.

Colab: [열기](https://colab.research.google.com/github/mnmms/ai-playground/blob/master/20270102-fewshot-font/mxfont_infer.ipynb) → 런타임 → 모두 실행 (`master`에 합친 뒤부터 열림, 직접 확인하지는 않음)

## 문제가 생기면

- **`Cannot use weights_only=True ...`**: 가중치가 옛 형식이라 나는 에러. 노트북에서는 해시를 확인한 뒤 여는 방식으로 해결해 둠
- **`'FreeTypeFont' object has no attribute 'getsize'`**: 원본 MX-Font 코드를 최신 Pillow로 돌리면 남. 노트북은 `getbbox()`로 바꿔 둠
- **내려받기가 중간에 끊김**: `outputs/mxfont`와 `outputs/fonts`만 지우고 다시 실행 (`outputs/` 전체를 지우면 라벨 사진과 학습한 모델도 사라짐)
- **`CUDA out of memory`**: `label_font_train.ipynb` 1번 칸의 `batch=8`을 `4`로 줄이기 (8은 약 5GB로 계산한 값, GPU에서 직접 재지는 않음)
- **`줄 위치를 1179x2556 사진에 맞춰 뒀는데 ...`**: 메신저로 옮기면서 사진 크기가 줄어든 것. 원본 파일을 넣기

## 라이선스

MX-Font 코드와 가중치: MIT (NAVER Corp.). 폰트: Google Fonts와 원티드 산스, 모두 OFL. potracer는 GPL. 라벨 사진은 남의 상품 사진이라 올리지 않습니다. 모델과 폰트는 실행할 때 내려받고 이 레포에는 넣지 않습니다.
