# 모찌 카페 챗봇 (vLLM · 의도 분류 · MCP · 음성)

말이나 글로 메뉴·가격·영업시간을 물어보면 답해 주는 카페 안내 챗봇입니다. 작은 로컬 LLM(vLLM)에게는 **질문의 의도만 고르게** 하고, 가격 계산·메뉴 검색·알레르기 같은 위험한 답은 **코드가 직접** 처리합니다. 직원이 필요한 요청(예약·주문·호출)은 MCP 도구로 슬랙에 전달합니다.

```text
브라우저 ─ 글 / 🎤 음성(실시간 자막) ─▶ FastAPI ─▶ 의도 분류(vLLM) ─▶ 도구·코드·고정 답변 ─▶ 답변 + TTS 음성(SSE)
                                         └─▶ STT(OpenAI)                └─▶ MCP ─▶ 슬랙
```

## 준비물

- Python 3.11 이상, [`uv`](https://docs.astral.sh/uv/)
- OpenAI API 키 (음성 인식·합성용)
- **vLLM 서버**: OpenAI 호환 API를 내는 vLLM이 떠 있어야 합니다. GPU(NVIDIA)가 필요해서 보통 다른 컴퓨터나 서버에 띄우고 주소만 넣습니다.
  수업 때 쓴 실행 예시 (Docker, 포트 8111):

  ```bash
  docker run --name vllm-exercise --gpus all --shm-size 2g -p 8111:8000 \
    -v vllm-hf-cache:/root/.cache/huggingface vllm/vllm-openai:latest \
    LGAI-EXAONE/EXAONE-4.0-1.2B --host 0.0.0.0 --max-model-len 2048 --max-num-seqs 1 \
    --gpu-memory-utilization 0.8 --enforce-eager
  ```

  `--max-model-len 2048`로 띄운 작은 서버라서, 코드도 프롬프트를 짧게 쓰도록 만들었습니다.
- (선택) 슬랙 Incoming Webhook 주소: 직원 호출·주문 전달용

## 실행 (내 컴퓨터)

Windows PowerShell:

```powershell
cd 20261019-mocci-cafe-chatbot
uv sync
Copy-Item .env.example .env      # .env를 열어 OPENAI_API_KEY, VLLM_BASE_URL 등을 채웁니다
uv run uvicorn main:app --reload
```

macOS:

```bash
cd 20261019-mocci-cafe-chatbot
uv sync
cp .env.example .env             # .env를 열어 OPENAI_API_KEY, VLLM_BASE_URL 등을 채웁니다
uv run uvicorn main:app --reload
```

브라우저에서 <http://127.0.0.1:8000> 을 엽니다. (API 문서: `/docs`)

테스트 (외부 서버를 부르지 않습니다):

```bash
uv run python -m unittest discover -s tests
```

## 임시 공개 (내 컴퓨터 + Cloudflare Tunnel)

시연용으로 내 컴퓨터의 서버에 https 주소를 붙여 다른 사람이 접속하게 합니다. [`cloudflared`](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)가 필요하고 계정은 필요 없습니다.

Windows PowerShell:

```powershell
cd 20261019-mocci-cafe-chatbot
.\serve-public.ps1               # 개발 서버와 포트가 겹치면: .\serve-public.ps1 -Port 8765
```

출력에 나오는 `https://무작위이름.trycloudflare.com`이 공개 주소입니다. 멈추려면 Ctrl+C (서버도 같이 꺼지고 주소가 바로 닫힙니다).

- **내 컴퓨터가 켜져 있고 Tailscale에 연결돼 있는 동안만** 열립니다. 수업 GPU 서버의 vLLM 주소(`100.x`)는 내 tailnet에서만 닿아서, 같은 컴퓨터에서 서버를 돌려야 합니다.
- 주소를 아는 사람은 누구나 열 수 있습니다. 링크를 아무 데나 올리지 마세요.
- `APP_ENV=production`으로 실행되어 `/docs`가 숨겨지고 `.env.production`의 값(운영용 `VLLM_BASE_URL`)이 `.env`보다 우선합니다.
- 서버는 `127.0.0.1`에서만 열리고 바깥에서는 터널로만 들어옵니다.

공개했을 때를 위한 보호 장치 (모두 `.env`로 한도를 바꿀 수 있습니다):

| 보호 | 기본값 | 막는 것 |
|---|---|---|
| 손님별 대화 분리 | 탭마다 `session_id`, 1시간 보관, 500명까지 | 다른 손님의 말이 내 대화에 섞임 |
| 글 질문 / 음성 / 주문 호출 제한 (IP별) | 분당 20 / 8 / 5 (`RATE_CHAT_PER_MIN` 등) | 한 사람이 반복 호출 |
| 전체 합계 한도 | OpenAI 호출 시간당 400, 슬랙 시간당 60 (`RATE_PAID_PER_HOUR`, `RATE_SLACK_PER_HOUR`) | 여러 명이 합쳐서 요금·슬랙 도배 |
| 크기 제한 | 글 300자, 녹음 2MB·오디오만, 요청 본문 2.5MB | 큰 파일로 STT 요금 유발 |

> 이 구조는 **서버 한 대·메모리 저장**입니다. 클라우드(Vercel·Render 등)에 올리려면 (1) 클라우드에서 닿는 LLM 주소(공개 vLLM 또는 호스팅 모델)가 필요하고, (2) 서버리스가 아닌 컨테이너 호스트여야 하며(MCP가 프로세스를 띄움), (3) 대화·호출 제한을 Redis 같은 공용 저장소로 옮겨야 합니다.

## 사용법

| 이렇게 말하면 | 이렇게 동작합니다 |
|---|---|
| "5천 원 이하 메뉴 추천해 줘" | 조건에 맞는 메뉴를 코드가 검색해서 나열 |
| "아메리카노 두 잔이랑 딸기라떼 한 잔이면 얼마야?" | 합계를 코드가 계산해 금액 카드만 표시 (가격 문의) |
| "아메리카노 두 잔 주세요" | 금액 카드 + "이대로 맞아요" 버튼 → 누르면 슬랙으로 접수 |
| "내일 2시로 예약해 줘" | 슬랙으로 접수, "접수되었습니다. 확정 시 알림톡으로 발송됩니다." |
| "직원 불러줘" | 슬랙으로 호출, "요청이 처리되었습니다" |
| "우유 알레르기 있는데 말차라떼 마셔도 돼?" | 안전하다고 단정하지 않고 등록된 재료 정보만 전달 |
| "오늘 몇 시까지 영업해?" | 매장 정보로 LLM이 답변, 음성은 "오전 열시부터 오후 여덟시까지"처럼 시간을 한글로 읽음 |

- 🎤를 누르고 말하면 입력창 위에 글자가 실시간으로 나타납니다(Chrome·Edge). 한 번 더 누르면 서버로 보내 최종 인식합니다.
- 🛠 디버그를 켜면 의도, 호출한 도구, 단계별 시간(ms)이 보입니다.
- 챗봇 말투와 매장 정보는 `docs/cafe_info.md`, 메뉴는 `data/menu.json`을 고치면 바로 반영됩니다. 서버 재시작이 필요 없습니다.

> "알림톡으로 발송됩니다"는 안내 문구일 뿐, 알림톡을 보내는 기능은 없습니다. 지금은 슬랙 전달까지만 합니다.

## 문제가 생기면

| 증상 | 원인과 해결 |
|---|---|
| "로컬 LLM 서버(vLLM)에 연결하지 못했습니다" (503) | `.env`의 `VLLM_BASE_URL`이 틀렸거나 서버가 꺼져 있음. 브라우저에서 `{VLLM_BASE_URL}/models`가 열리는지 확인 |
| 화면을 고쳤는데 그대로임 | 브라우저가 이전 HTML을 캐시함. **Ctrl+Shift+R** (macOS는 Cmd+Shift+R) |
| 답은 나오는데 "음성 생성에 실패했습니다" | `OPENAI_API_KEY`가 없거나 틀림 |
| 직원 호출·주문 전달이 "실패" | `.env`에 `SLACK_WEBHOOK_URL`이 없거나 틀림. 웹훅 주소는 비밀 값이라 로그에 남기지 않습니다 |
| `ImportError: FastMCP` 또는 `MCPServer` 관련 오류 | `mcp` 2.x가 설치됨. 이 폴더는 `mcp<2`(1.x)에 맞춰져 있으니 `uv sync`로 맞춤 |
| 🎤를 눌러도 글자가 안 뜸 | Web Speech API는 Chrome·Edge만 지원하고 마이크 권한이 필요함. 글자가 안 떠도 녹음과 서버 인식은 동작 |
| 답변이 어색하거나 틀림 (자유 서술 질문) | 1.2B 모델의 한계. 사실을 나열하는 질문은 코드가 답하지만 재료·설명 질문은 모델이 답함 |

## 파일

- `note.md`: 평가 기록
- `DEVLOG.md`: 개발 기록 (설계, 부딪힌 문제, 한계)
- `main.py`: 서버 시작 · `index.html`: 화면(정적 파일 한 장)
- `routers/cafe.py`: 의도 분류 → 도구·고정 답변·LLM 답변 → TTS (SSE) · `/cafe/order`
- `cafe_tools.py`: 메뉴 검색·금액 계산·질문에서 값 추출
- `mcp_staff_server.py`: 직원 호출·주문 전달 MCP 서버 (슬랙 웹훅)
- `client.py`: vLLM·OpenAI 클라이언트
- `docs/cafe_info.md`, `data/menu.json`: 매장 정보·말투·메뉴
- `guard.py`: 손님별 대화 분리·호출 횟수 제한 · `serve-public.ps1`: 임시 공개 실행
- `tests/test_cafe.py`: 테스트 73개
