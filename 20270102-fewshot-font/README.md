# 내 라벨 폰트

좋아하는 천 라벨의 글씨체로 폰트를 만들고, 그 폰트로 글귀와 다이어리용 작은 달력을 만듭니다.

![웹 화면](demo/web_phrase.png)

## 폴더 안내

| 폴더 · 파일 | 무엇인가 | 언제 보나 |
|---|---|---|
| **[web/](web/)** | 글을 치면 이 폰트로 보여 주는 웹 화면 | **바로 써 볼 때** |
| **[font/](font/)** | 완성된 폰트 파일과 만드는 코드 | 폰트를 설치하거나 고칠 때 |
| **[model/](model/)** | AI 모델(MX-Font)로 만들어 본 실험과 [학습 결과](model/RESULTS.md) | 모델 실험을 볼 때 |
| [DEVLOG.md](DEVLOG.md) | 폰트를 만든 과정, 부딪힌 문제 | 어떻게 만들었는지 궁금할 때 |
| [DESIGN.md](DESIGN.md) | 모델 실험 설계와 기술 결정 기록 | 왜 그렇게 했는지 볼 때 |
| [note.md](note.md) | 짧은 기록과 평가 | |

```
font/build_font.py ──▶ font/MyLabelClean.ttf           컴퓨터에 설치
                  └──▶ web/fonts/MyLabelClean.woff2 ──▶ web/index.html ──▶ PNG · PDF

model/  완성된 폰트와 상관없는 별도 실험. 지우거나 안 돌려도 위는 그대로 동작한다
```

## 웹 화면 쓰기

설치할 것이 없습니다. `web/index.html`을 더블클릭해 브라우저로 엽니다.

- **글귀**: 제목과 글을 치면 오른쪽에 바로 보입니다. 줄마다 ①②③, 1. 2. 3., •, - 를 붙이고, 제목과 글귀의 굵기 · 크기 · 잉크 번짐을 각각 조절할 수 있습니다. 오른쪽 미리보기에서 제목과 글귀를 각각 끌어 옮기고 모서리를 끌어 크기를 바꿉니다. 카드의 가로 · 세로 가운데와, 위아래 여백이 같아지는 자리에서 분홍 안내선이 진해지며 붙습니다. **이미지 저장**으로 PNG를 받습니다.
- **되돌리기**: Ctrl+Z로 되돌리고 Ctrl+Shift+Z(또는 Ctrl+Y)로 다시 앞으로 갑니다. 글, 위치, 크기, 색 모두 됩니다.
- **색**: 천, 글자, 휴일(달력), 바깥 중 하나를 누르고 팔레트에서 고릅니다. 없는 색은 직접 고를 수 있습니다. 기본은 흰색 천에 블랙 글자이고, 천과 글자 색은 달력과 PDF에도 들어갑니다.
- **달력**: 한 변 4~8cm 정사각형입니다. **인쇄용 PDF 저장**은 A4에 여러 장을 실제 크기로 늘어놓고 자르는 선을 넣습니다. 6cm면 12달이 A4 한 장에 들어갑니다.

인쇄할 때 배율을 **100%(실제 크기)**로 두세요. "용지에 맞춤"이면 크기가 달라집니다. 공휴일과 대체공휴일은 다른 색으로 나오고, 선거일과 임시공휴일은 표시되지 않습니다.

## 폰트 쓰기

`font/MyLabelClean.ttf`와 `font/MyLabelCleanBold.ttf`를 설치하면 피그마나 워드에서 **My Label Clean**의 보통 · 굵게로 나옵니다.

폰트를 고쳐 다시 만들 때 (Windows PowerShell · macOS 같은 명령, [uv](https://docs.astral.sh/uv/) 필요):

```bash
cd 20270102-fewshot-font
uv sync
uv run python font/build_font.py
```

## 모델 실험 돌리기

[model/README.md](model/README.md)를 보세요. 학습에는 NVIDIA GPU가 필요합니다.

## 문제가 생기면

- **웹에 "폰트를 불러오지 못했어요"**: `index.html`만 따로 옮기면 납니다. `web` 폴더째로 옮기기
- **인쇄한 달력이 6cm가 아님**: 인쇄 창의 배율을 100%로 바꾸기

## 라이선스

폰트는 [원티드 산스](https://github.com/wanteddev/wanted-sans)를 고친 것이라 같은 SIL Open Font License를 따릅니다([font/OFL.txt](font/OFL.txt)). 폰트 파일만 따로 팔 수 없습니다. 라벨 사진은 남의 상품 사진이라 올리지 않습니다.
