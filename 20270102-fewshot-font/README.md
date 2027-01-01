# few-shot 한글 폰트 생성 (MX-Font)

예시 글자 4개를 보여 주면 그 글씨체로 다른 글자를 그리는 모델을 돌려 봅니다. 계획은 [DESIGN.md](DESIGN.md), 결과 기록은 [note.md](note.md)에 있습니다.

![결과](demo/result.png)

## 준비물

- 내 컴퓨터: [uv](https://docs.astral.sh/uv/), git, 인터넷(첫 실행 때 모델과 폰트를 받음). GPU와 API 키는 필요 없음
- Colab: 구글 계정만 있으면 됨

## 실행 (Colab)

[Colab에서 열기](https://colab.research.google.com/github/mnmms/ai-playground/blob/master/20270102-fewshot-font/mxfont_infer.ipynb) → **런타임 → 모두 실행**

(이 링크는 `master`에 합친 뒤부터 열립니다. Colab에서 직접 실행해 보지는 않았습니다.)

## 실행 (내 컴퓨터)

Windows PowerShell · macOS 같은 명령입니다.

```bash
cd 20270102-fewshot-font
uv sync
uv run jupyter lab mxfont_infer.ipynb
```

브라우저가 열리면 **Run → Run All Cells**. 결과 그림은 `outputs/result.png`에 저장됩니다.

## 사용법

5번 칸의 값을 바꾸고 그 아래를 다시 실행합니다.

- `REF_CHARS`: 예시로 보여 줄 글자
- `TARGETS`: 생성할 글자 (예시와 겹치면 멈춤)
- `STYLES`: 따라 할 글씨체

## 문제가 생기면

- **`Cannot use weights_only=True ...`**: 가중치가 옛 형식이라 나는 에러. 노트북에서는 해시를 확인한 뒤 여는 방식으로 해결해 둠
- **`'FreeTypeFont' object has no attribute 'getsize'`**: 원본 MX-Font 코드를 최신 Pillow로 돌리면 남. 노트북은 `getbbox()`로 바꿔 둠
- **내려받기가 중간에 끊김**: `outputs/` 폴더를 지우고 다시 실행

## 라이선스

MX-Font 코드와 가중치: MIT (NAVER Corp.). 폰트: Google Fonts의 OFL 폰트. 둘 다 실행할 때 내려받고 이 레포에는 넣지 않습니다.
