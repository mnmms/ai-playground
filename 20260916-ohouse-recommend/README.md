# 오늘의집 상품 추천 API (뼈대)

오늘의집 상품을 스크래핑해 두고, 스케치·이미지와 비슷한 상품을 추천하는 FastAPI 서버의 뼈대입니다. **지금은 실제 추천·스크래핑이 없고, 요청을 받아 정해진 응답만 돌려줍니다.** 기록과 소감은 [note.md](note.md), 쓴 기술·이유·한계는 [DEVLOG.md](DEVLOG.md)에 있습니다.

## 준비물

- Python 3.11 이상
- [uv](https://docs.astral.sh/uv/) (패키지·가상환경 관리)
- 지금 뼈대를 실행하는 데는 **API 키나 DB가 필요 없습니다.** Supabase는 나중에 DB 코드를 연결할 때 필요합니다. (그때 `.env.example`을 `.env`로 복사해 값을 채웁니다. `.env`는 git에 올라가지 않습니다.)

## 실행 (내 컴퓨터)

**1. 이 폴더로 이동**

Windows (PowerShell):

```powershell
cd <ai-playground 경로>\20260916-ohouse-recommend
```

macOS (터미널):

```bash
cd <ai-playground 경로>/20260916-ohouse-recommend
```

**2. 패키지 설치 + 서버 실행** (Windows · macOS 같음)

```bash
uv sync
uv run uvicorn app.main:app --reload --port 8001
```

**3. 브라우저에서 열기**

| 주소 | 무엇 |
|---|---|
| http://localhost:8001/docs | 엔드포인트 목록과 직접 호출해 보는 화면 (Swagger) |
| http://localhost:8001/health | 서버가 살아 있는지 확인 |

## 사용법

`/docs`에서 각 엔드포인트의 "Try it out"을 누르면 호출해 볼 수 있습니다. 모두 고정된 응답을 돌려줍니다.

| 엔드포인트 | 하는 일 (지금) |
|---|---|
| `POST /api/user/upload` | 올린 파일의 이름·종류만 돌려줌 (저장하지 않음) |
| `GET /api/user/recommend/{job_id}` | 항상 `pending` + 빈 목록 |
| `POST /api/admin/scrape` | `{"category": "조명", "max_pages": 3}`을 받고 "queued" 메시지만 돌려줌 |
| `POST /api/admin/product/status` | 상태 변경 요청을 받고 메시지만 돌려줌 (DB 변경 없음) |

## 테스트

```bash
uv run pytest
```

엔드포인트 5개를 확인하며, DB 없이 통과합니다.

## DB 만들기 (나중에)

[scripts/init_db.sql](scripts/init_db.sql)을 Supabase SQL Editor(또는 `psql`)에서 실행하면 `products`, `product_embeddings`, `jobs` 테이블과 `match_products()` 검색 함수가 만들어집니다. pgvector 확장이 필요합니다. 이 SQL은 아직 실제 DB에서 실행해 확인하지 않았습니다.

## 문제가 생기면

| 증상 | 원인 / 해결 |
|---|---|
| `uv run pytest`에서 `uv trampoline failed to canonicalize script path` | 폴더 이름을 바꾸거나 옮기면 `.venv` 안 실행 파일이 옛 경로를 기억해서 생깁니다. `.venv` 폴더를 지우고 `uv sync`를 다시 실행합니다. (실제로 폴더명을 바꾸다 만난 문제) |
| `uvicorn`이 `Address already in use` / 포트 사용 중 | 8001을 다른 프로그램이 쓰는 경우입니다. `--port 8002`처럼 다른 번호로 실행합니다. |
| 나중에 DB 함수를 부를 때 키 관련 에러 | `.env`에 `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`를 채웠는지 확인합니다. (`.env.example` 참고) |

## 파일

```
app/main.py            앱 시작점, /health
app/api/               사용자(user)·운영(admin) 엔드포인트
app/schemas/           요청·응답 모양 (Pydantic)
app/models/            상품 상태 값
app/services/          products 테이블 읽기/쓰기 (아직 API에서 안 부름)
app/workers/           임베딩·추론 작업 (TODO)
app/config.py          .env 설정
app/database.py        Supabase 클라이언트
scripts/init_db.sql    테이블·검색 함수
tests/                 pytest
.claude/launch.json    Claude Code에서 서버를 띄우는 설정 (포트 8001)
```
