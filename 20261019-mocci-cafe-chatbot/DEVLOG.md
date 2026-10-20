# 개발 기록: 모찌 카페 챗봇 (vLLM · 의도 분류 · MCP · 음성)

수업에서 만든 카페 챗봇(OpenAI 호출 + SSE)을 로컬 LLM 기반으로 고도화한 기록입니다. 가장 큰 교훈은 **작은 모델(1.2B)에게는 판단만 시키고, 사실과 계산은 코드가 맡아야 한다**는 것입니다. 아래 4장의 문제들은 전부 수업 GPU 서버에 직접 붙여 보면서 만났습니다.

## 1. 전체 흐름

```mermaid
flowchart TD
    U[브라우저 index.html] -->|글 POST /cafe/chat| F[FastAPI routers/cafe.py]
    U -->|녹음 POST /cafe/voice| S[STT OpenAI] --> F
    F --> R{규칙으로 먼저 분류}
    R -->|직원 호출·실시간 좌석·재고| STAFF[MCP call_staff → 슬랙]
    R -->|주문 의사 주세요·주문할게| ORDER[주문 카드]
    R -->|그 외| V[vLLM 의도 분류 intent 하나]
    V -->|staff_needed| STAFF
    V -->|offtopic·greeting| FIX[고정 답변]
    V -->|order_calc·recommend·조건 검색| CODE[도구 실행 → 코드가 문장 생성]
    V -->|알레르기·옵션| GUARD[코드가 안전 문구]
    V -->|menu_info·store_info| ANS[vLLM 답변 생성 answer 하나]
    ORDER -->|확인 버튼| ORD[POST /cafe/order → MCP notify_order → 슬랙]
    STAFF & FIX & CODE & GUARD & ANS --> T[TTS OpenAI] --> U
```

SSE 이벤트 순서: `stt`(음성일 때) → `answer` → `debug` → `audio` … → `done` (`error`가 오면 글자 답변은 이미 보인 상태)

## 2. 비슷해 보이는 기술의 차이

| 비교 | 차이 | 여기서 고른 것 |
|---|---|---|
| SSE ↔ WebSocket | SSE는 서버→브라우저 한 방향, 요청 1번에 응답을 나눠 받음. WebSocket은 양방향 연결 유지. 말하는 동안 글자를 띄우는 것도 둘 다 가능(SSE는 음성 조각을 POST로 따로 올려야 해서 채널이 2개) | SSE. 요청 1번에 답을 나눠 받기만 하면 되어서 |
| 실시간 자막: Web Speech API ↔ 서버 스트리밍 STT | 전자는 브라우저가 인식(서버 불필요, Chrome·Edge만, 브라우저 서비스를 거침). 후자는 음성 조각을 계속 서버로 보내야 해서 WebSocket 등이 필요 | Web Speech API로 자막만, 최종 인식은 서버 STT |
| EventSource ↔ fetch + ReadableStream | EventSource는 GET만 됨 | POST로 보내야 해서 fetch로 직접 읽음 |
| vLLM tool calling ↔ 구조화 출력 + 코드 실행 | tool calling은 모델·파서 설정에 따라 불안정. 구조화 출력은 JSON 형식을 서버가 강제 | 구조화 출력(의도만) + 값 추출·도구 실행은 코드 |
| 프롬프트로 "JSON으로 답해" ↔ `response_format` | 전자는 형식이 깨질 수 있음. 후자는 서버가 스키마에 맞는 토큰만 생성 | `response_format`(json_schema) |
| 함수 직접 호출 ↔ MCP | MCP는 도구를 별도 프로세스·표준 규약으로 붙임. 슬랙 같은 외부 기능을 같은 방식으로 확장 | 직원 호출·주문 전달만 MCP, 메뉴 조회는 단순 함수 |
| `mcp` 1.x ↔ 2.x | 2.x에서 `FastMCP`가 `MCPServer`로 바뀜 | 예제가 많은 1.x(`mcp<2`)로 고정 |

## 3. 기능별 설명

| 기능 | 출처 | 이유 | 코드 위치 |
|---|---|---|---|
| vLLM 연결 | [openai SDK], [vLLM] OpenAI 호환 API | base_url만 바꾸면 같은 코드로 로컬 LLM 사용. 서버가 꺼졌을 때 오래 기다리지 않게 timeout 30초·재시도 끔 | `client.py` |
| 의도 분류 (Decision API) | [vLLM] `response_format` | 답을 만들기 전에 질문 종류를 정해 처리 경로를 나눔. 스키마는 `intent` 하나 | `routers/cafe.py` `ROUTER_SCHEMA`, `ROUTER_PROMPT`, `clean_route` |
| 규칙 우선 분류 | [Python 표준] 문자열 포함 검사 | "직원 불러", "자리 있어?", "주세요" 같은 분명한 표현은 모델이 놓치면 안 되므로 LLM 없이 먼저 처리 | `STAFF_KEYWORDS`, `wants_order` |
| 값 추출 | [Python 표준] 정규식 | 모델이 가격·수량을 예시에서 베껴서 코드가 직접 뽑음 | `cafe_tools.py` `extract_filters`, `extract_order_items` |
| 도구 | [Python] 함수 | 조회·계산은 코드가 해서 틀릴 수 없게 함 | `search_menu`, `calculate_order`, `TOOLS` |
| 코드가 답하는 경우 | [Python] 문자열 | 금액·목록·알레르기는 모델이 틀리면 위험해서 문장도 코드가 생성 | `order_text`, `list_text`, `allergy_text` |
| 답변 생성 | [vLLM] `response_format` | 재료·설명 같은 자유 서술만 모델이 답함. 필요한 자료만 프롬프트에 넣어 2048 컨텍스트를 아낌 | `answer_prompt`, `menu_text`, `answer_stream` |
| 컨텍스트 초과 대비 | [openai SDK] `BadRequestError` | 400이 오면 대화 기록과 부가 자료를 빼고 한 번 더 시도 | `ask_llm`, `answer_stream`의 `tight` 루프 |
| 직원 호출·주문 전달 | [mcp SDK] stdio 서버·클라이언트, [Slack] Incoming Webhook | FastAPI가 MCP 클라이언트가 되어 서버 프로세스를 띄우고 `call_staff`·`notify_order` 호출 | `mcp_staff_server.py`, `cafe.py` `call_mcp_tool`, `call_staff`, `confirm_order` |
| 슬랙 안전장치 | [Slack] 메시지 규칙 | `<!channel>` 같은 입력이 멘션되지 않게 `<`, `>`, `&` 이스케이프. 웹훅 주소가 로그·오류에 나오지 않게 함 | `escape_slack`, `post_to_slack` |
| 호출 간격 제한 | [Python] `time.monotonic` | 같은 요청을 연달아 보내 채널이 도배되지 않게 20초 간격 | `STAFF_COOLDOWN` |
| 주문 확인 단계 | [JavaScript] DOM | 음성 인식이 틀려도 접수 전에 손님이 내용을 확인. 서버는 화면이 보낸 금액을 믿지 않고 다시 계산 | `index.html` `addOrderCard`, `cafe.py` `/cafe/order` |
| 실시간 자막 | [Web API] SpeechRecognition | 말하는 동안 글자를 띄워 인식이 틀렸는지 바로 보게 함 | `index.html` `startCaption` |
| 녹음 | [Web API] getUserMedia, MediaRecorder | 서버 STT에 보낼 파일을 만듦 | `index.html` `startRecording` |
| SSE 수신 | [Web API] fetch, ReadableStream | POST로 보내고 응답을 조각으로 읽음 | `index.html` `readStream` |
| TTS와 시간 읽기 | [OpenAI API] audio.speech | 답변을 mp3 조각으로 SSE에 실어 보냄. 이모지·Markdown 기호는 빼고 "19:30"은 "오후 일곱시 삼십분"으로 바꿔 읽게 함 | `speech_text`, `speak_times` |
| 디버그 패널 | [JavaScript] | 의도·도구·단계별 ms를 보여 줘서 설명·점검에 씀 | `debug` 이벤트, `index.html` `addDebug` |
| 손님별 대화 분리 | [Web API] sessionStorage·crypto.randomUUID, [Python] OrderedDict | 공개하면 대화가 한 덩어리로 섞이므로 탭마다 식별자를 만들어 기록을 따로 보관(1시간·500명·40개까지) | `guard.py` `SessionStore`, `index.html` `SESSION_ID` |
| 호출 횟수 제한 | [FastAPI] 의존성(Depends), [Python] deque 슬라이딩 윈도우 | OpenAI 요금·슬랙 도배 방지. IP별 한도 + 전체 합계 한도 | `guard.py` `RateLimiter`, `make_limit`, `cafe.py` `limit_*` |
| 터널 뒤 손님 IP | [Cloudflare] `CF-Connecting-IP` 헤더 | 터널 뒤에서는 모든 연결이 127.0.0.1로 보여서, 로컬에서 온 연결일 때만 이 헤더를 믿음(바깥에서 위조 불가) | `guard.py` `client_ip` |
| 크기·형식 제한 | [FastAPI] 미들웨어, pydantic `Field` | 큰 파일로 STT 요금을 유발하지 못하게 내용을 읽기 전에 거절 | `main.py` `limit_body_size`, `cafe.py` `/voice` |
| 운영 모드 | [FastAPI] `docs_url=None`, [python-dotenv] `override` | `APP_ENV=production`이면 `/docs` 숨김, `.env.production`이 `.env`보다 우선 | `main.py`, `client.py` |
| 임시 공개 | [Cloudflare] 빠른 터널(cloudflared) | 계정 없이 https 주소를 붙임. 서버는 127.0.0.1에만 열고 터널로만 노출 | `serve-public.ps1` |

## 4. 실제로 부딪힌 문제

**1) JSON을 닫지 못하고 공백만 계속 출력**
- 증상: 분류가 매번 `fallback`으로 떨어지고 3초 이상 걸림. 원문을 보니 내용은 맞는데 `}` 뒤에 줄바꿈·공백만 토큰 한도까지 이어짐.
- 원인: 중첩된 스키마(`filters` 객체 + `null` 허용 `anyOf` + 배열)를 1.2B 모델이 끝맺지 못함.
- 해결: 스키마를 `{"intent": ...}` 하나로 줄임. 0.4초대, 10개 질문이 모두 파싱됨.
- 배운 점: 구조화 출력이 형식을 "허용"해도 작은 모델은 끝내는 법을 잊을 수 있다. 스키마는 작을수록 좋다.

**2) 프롬프트 예시를 그대로 베낌**
- 증상: 거의 모든 질문에 `max_price: 5000`이 붙고, 주문 질문에서 `order_items`가 비어 있음. "따뜻한 말차라떼 얼마야"에 "우리 매장에 있는 메뉴도 아니에요"라고 답함(말투 예시 문장).
- 원인: 예시 속 값·문장을 모델이 정답처럼 복사.
- 해결: 값 추출은 정규식(코드)으로, 말투 예시 문장은 `cafe_info.md`에서 제거.
- 배운 점: 작은 모델에게 예시는 양날의 검이다. 값은 코드가 뽑는 편이 확실하다.

**3) 틀리면 위험한 답을 자신 있게 함**
- 증상: "우유 알레르기인데 말차라떼 마셔도 돼?" → "네, 주문 가능합니다!" / "디카페인으로 변경하면 얼마야?" → "추가 비용 없이 변경 가능" / "지금 네 명 앉을 자리 있어?" → "네, 4인석이 있어요" / 카페인이 있는 메뉴에 "카페인은 확인되지 않았으니 안심하세요".
- 원인: 프롬프트에 "단정하지 마라"를 적어도 1.2B 모델이 어김.
- 해결: 알레르기·변경 옵션은 코드가 안전 문구로 답하고(`allergy_text`, `OPTION_REPLY`), 실시간 좌석·재고는 직원 호출로 넘김. 금액·목록 문장도 코드가 생성.
- 배운 점: 프롬프트 규칙은 부탁일 뿐이다. 틀리면 안 되는 것은 코드로 막는다.

**4) 없는 메뉴를 주문했다고 지어냄**
- 증상: "캐모마일 주문할게" → "아메리카노 3,500원 주문했어요!" (슬랙에도 알림 없음).
- 원인: 메뉴 조회로 분류된 뒤 모델이 없는 메뉴를 있는 메뉴로 바꿈. 주문을 처리하지도 않았는데 처리했다고 말함.
- 해결: "주세요", "주문할게" 같은 주문 의사는 LLM 없이 코드가 주문 흐름으로 보냄. 메뉴를 못 찾으면 "어떤 메뉴인지 모르겠어요. 우리 메뉴는 …"만 안내.
- 배운 점: "했다"고 말하는 문장은 실제로 한 일이 있을 때만 코드가 만들게 한다.

**5) 가격만 물었는데 주문하는 것처럼 보임**
- 증상: "…면 얼마야?"에도 "이대로 맞아요 / 아니에요" 버튼이 나오고 누르면 "카운터에서 이대로 말하세요".
- 원인: 금액 질문과 주문 의사를 구분하지 않고 항상 확인 단계를 보여 줌.
- 해결: `wants_order()`(주문 표현이 있고 가격 표현이 없으면 주문)로 구분하고 서버가 `confirm` 값을 내려 줌. 화면은 `confirm`일 때만 버튼을 그림.

**6) `cafe_info.md`가 두 번 들어감 (테스트가 잡음)**
- 증상: 답변 규칙 자리에 매장 정보 전체가 중복으로 들어가 프롬프트가 부풀음. 2048 컨텍스트에서 위험.
- 원인: `partition("## 답변 기준")`이 안내 문구 속 같은 글자(첫 등장)에서 나눔.
- 해결: 줄 맨 앞 제목에만 반응하는 정규식(`^## 답변 기준`)으로 나누고, 매장 정보가 규칙 쪽에 섞이지 않는지 테스트 추가.

**7) 웹훅 주소가 콘솔에 찍힘**
- 증상: MCP 서버 로그에 `HTTP Request: POST https://hooks...` 형태로 주소가 그대로 나옴.
- 원인: httpx가 요청 주소를 INFO 로그로 남김. 시연 화면에 비밀 값이 보일 수 있음.
- 해결: httpx 로그 레벨을 WARNING으로, MCP 서버도 `log_level="WARNING"`. 오류 메시지는 종류만 알림.

**8) MCP 서버 프로세스가 환경변수를 받지 못함**
- 증상: 시스템 환경변수로만 웹훅을 설정하면 직원 호출이 "실패".
- 원인: `stdio_client`가 자식 프로세스에 환경변수를 거의 물려주지 않음.
- 해결: `SLACK_WEBHOOK_URL`만 명시적으로 넘기고, 서버도 `.env`를 직접 읽음.

**9) 브라우저 캐시 때문에 수정이 안 보임**
- 증상: 화면 파일을 고쳤는데 TTS 실패 안내가 그대로 안 뜸. 서버는 맞게 보내고 있었음.
- 원인: 브라우저가 이전 `index.html`을 캐시. 정적 파일을 그대로 보내서 캐시 갱신이 느림.
- 해결: 강력 새로고침(Ctrl+Shift+R). 관련해 "답변 끝에 상태 문구를 무조건 지우는" 버그도 고침.

**10) `mcp` 2.x에서 `FastMCP`가 사라짐**
- 증상: `uv add mcp`로 2.3.0이 설치되어 `mcp.server.fastmcp` import 오류.
- 해결: `mcp<2`로 고정(1.30). 자료·예제가 대부분 1.x 기준이라 따라 하기 쉬움.

**11) 공개 전 점검에서 찾은 문제 (프로덕션에서 되는지 따져 봄)**
- 증상(점검 결과): 이대로 올리면 (1) 클라우드에서 vLLM에 닿지 않고, (2) 대화 기록이 서버 전체에서 하나라 손님끼리 섞이고, (3) 누구나 음성·주문을 무제한 호출해 OpenAI 요금과 슬랙 알림이 폭주할 수 있음.
- 원인: (1) 수업 vLLM 주소가 Tailscale 사설망(`100.x`, http)이라 내 tailnet 안에서만 열림, (2) 개발 중에는 손님이 나 하나라 전역 리스트로 충분했음, (3) 인증·제한이 없었음. 직원 호출만 20초 간격 제한이 있었고 주문 전달은 제한이 없었음.
- 해결: 손님별 세션, IP별+전체 호출 제한, 크기·형식 제한, 운영 모드(`/docs` 숨김), 서버는 `127.0.0.1`에만 열고 Cloudflare 터널로만 공개. vLLM이 사설망에 있으므로 클라우드 배포 대신 **같은 컴퓨터에서 서버를 돌리고 터널만 붙이는** 임시 공개로 정함.
- 배운 점: "로컬에서 되니까 프로덕션에서도 된다"는 틀렸다. 접근 가능한 네트워크, 동시 사용자, 요금이 나가는 경로를 따로 점검해야 한다.

**12) `.env.example`을 복사해 값을 비워 두면 서버가 시작되지 않음 (테스트가 잡음)**
- 증상: `RATE_CHAT_PER_MIN=` 처럼 빈 줄이 있으면 `int("")` 오류, `VLLM_BASE_URL=`이면 주소가 빈 문자열.
- 원인: `os.getenv("X", 기본값)`은 값이 **빈 문자열이면 기본값이 아니라 빈 문자열**을 돌려줌.
- 해결: `os.getenv("X") or 기본값`으로 통일하고, 빈 설정으로 시작되는지 테스트에 추가.

## 5. 확인 방법과 한계

확인한 것:
- `uv run python -m unittest discover -s tests` 53개 통과. OpenAI·vLLM·슬랙을 모두 가짜로 바꿔 외부 호출 없이 동작을 검증.
- 수업 GPU 서버의 실제 vLLM(EXAONE 1.2B)에 붙여 여러 질문(가격·추천·카페인·알레르기·영업시간·주문·예약·잡담)을 돌려 분류와 답변을 확인.
- 가짜 슬랙 웹훅(로컬 서버)을 띄워 MCP → 전송까지 실제로 한 바퀴 확인. 이스케이프(`<!channel>` → `&lt;!channel&gt;`)와 쿨다운, 웹훅 없을 때 "실패" 응답도 확인.
- Chrome으로 화면을 열어 주문 카드, 디버그 패널, 추천 질문, 확인 버튼 표시를 확인.
- **임시 공개(Cloudflare 빠른 터널) 후 인터넷 쪽에서 확인**: https 연결, 화면 `cache-control: no-cache`, `/docs`·`/redoc`·`/openapi.json` 404, SSE가 터널을 지나도 조각 단위로 도착(답변 0.25초 → 음성 조각 이어서), 손님 A의 대화는 쌓이고(3) 다른 손님 B는 새로 시작(1), `/cafe/order` 5번 뒤 429(`Retry-After: 60`), 3MB 본문 413·오디오 아님 415·301자 글 422. 서버는 `127.0.0.1`에만 열림. 한도 확인에는 잘못된 주문(400)만 써서 슬랙으로는 아무것도 보내지 않음.

못 한 것 · 한계:
- **귀로 들어 보는 확인은 아직 안 함.** 공개 주소로 실제 TTS 호출은 성공(mp3 수신)했고, 그 mp3를 `/cafe/voice`에 다시 올리자 STT가 "아메리카노 3,500원입니다."로 정확히 인식(STT 약 0.8초)했지만, 재생 소리와 "오후 일곱시 삼십분" 같은 읽기는 직접 들어 보지 않음.
- **마이크로 직접 말하는 실시간 자막은 확인하지 못함.** 문법 검사와 구조만 확인.
- 내가 직접 실제 슬랙 채널로 보낸 적은 없음. (가짜 웹훅까지만)
- 자유 서술 답변(재료·설명)은 1.2B 모델 품질에 그대로 의존. 가끔 어색한 문장이 나옴.
- 대화 기록은 서버 전체가 하나를 공유하고, 재시작하면 사라짐.
- "알림톡으로 발송됩니다"는 안내 문구일 뿐 알림톡 기능은 없음.
- 시간·ms는 디버그 패널에서 몇 번 본 값이고, 정식으로 재지 않음.

## 6. 혼자 정한 것 (바꿀 수 있음)

- 폴더 이름 `20261019-mocci-cafe-chatbot`(작업 시작일 기준), 화면·서버 파일 이름을 `index.html`, `main.py`로 단순화.
- 수업 GPU 서버의 내부 IP를 코드에서 빼고 `.env`의 `VLLM_BASE_URL`로 받게 함(기본값은 `localhost:8001`).
- `mcp<2`로 고정.
- 말투는 수업 때 정한 "예의 없는 직원" 그대로 유지(`docs/cafe_info.md`). 다만 메뉴·가격은 조회 결과대로만 말하게 규칙을 덧붙임.
- 예약 요청은 슬랙 "사유"를 "예약 요청"으로 표시, 직원 호출 간격 20초, 대화 기록 LLM 전달 길이(분류 3개·답변 5개).
- 추천 질문 버튼은 LLM이 아니라 의도별로 정해 둔 질문(작은 모델이 어색하게 만들어서).
- 주문·예약 접수 문구는 사용자가 정한 대로 "접수되었습니다. 확정 시 알림톡으로 발송됩니다."
- 공개 방식은 클라우드 배포 대신 내 컴퓨터 + Cloudflare 빠른 터널(사용자가 선택). 호출 한도 기본값(분당 글 20·음성 8·주문 5, 시간당 OpenAI 400·슬랙 60)은 시연용으로 내가 정한 값이고 `.env`로 바꿀 수 있음. 정해진 근거가 있는 숫자는 아님.
- 접근 암호 없이 주소를 아는 사람은 누구나 쓰게 둠(한도로만 보호). 필요하면 `ACCESS_CODE` 같은 입장 암호를 추가할 수 있음.

## 7. 더 써 볼 모델과 아이디어

- 같은 질문 세트를 7~8B급 모델(예: EXAONE·Qwen 계열)로 돌려 코드가 대신 답하던 부분을 모델이 얼마나 대신할 수 있는지 비교.
- vLLM tool calling(`--enable-auto-tool-choice`)과 지금의 "구조화 출력 + 코드 실행"을 같은 모델로 비교.
- 서버 STT를 로컬로(vLLM에서 Whisper 서빙)와 WebSocket 스트리밍 인식.
- 답변 검증(가격·메뉴명을 `menu.json`과 대조), 세션별 대화 분리, 분류 정확도 평가표(질문 10개 + 정답 의도).

## 8. 다음에 할 일

- [ ] 마이크로 직접 말해 실시간 자막과 서버 인식 결과를 확인하고 이 문서 5장에 기록
- [ ] TTS 소리와 시간 읽기("오후 일곱시 삼십분")를 귀로 확인 (호출은 이미 성공 확인)
- [ ] 실제 슬랙 채널로 주문·예약·호출 한 번씩 보내 보기
- [ ] `status`와 `verdict`는 직접 정하기 (`note.md`)
- [ ] 데모 그림·GIF를 `demo/`에 넣고 `note.md`의 `demo`에 적기
