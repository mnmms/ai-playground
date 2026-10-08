# 개발 기록: 오늘의집 상품 추천 API (뼈대)

무엇을 어떤 기술로 만들었고, 왜 그렇게 했고, 어떤 문제가 있었는지 정리한 기록입니다.
실행 방법은 [README.md](README.md), 짧은 소감은 [note.md](note.md)에 있습니다.

> **먼저 알아 둘 것:** 이 폴더는 아직 **뼈대**입니다. 스크래핑, 임베딩, 유사도 검색은 만들지 않았고, 엔드포인트는 고정된 응답을 돌려줍니다. 이 문서는 "지금 있는 구조"와 "앞으로 채울 자리"를 구분해서 적습니다.

코드 주석과 이 문서에서 기능의 출처를 아래 표시로 구분합니다.

| 표시 | 뜻 | 설치 |
|---|---|---|
| **[Python]** | 파이썬 언어·표준 라이브러리 기능 | 없음 |
| **[FastAPI]** | FastAPI 웹 프레임워크 (`fastapi`, `uvicorn`) | `uv sync` |
| **[Pydantic]** | 데이터 검사 라이브러리 (`pydantic`) | `uv sync` |
| **[pydantic-settings]** | 환경 변수를 설정 객체로 읽는 라이브러리 | `uv sync` |
| **[Supabase]** | Supabase 파이썬 클라이언트 (`supabase`) | `uv sync` |
| **[pgvector]** | Postgres 벡터 확장 (DB 쪽 기능) | Supabase에서 활성화 |
| **[pytest]** | 테스트 도구 | `uv sync` (dev 그룹) |

---

## 1. 전체 흐름

```
(사용자)  스케치/이미지 업로드 ─▶ POST /api/user/upload ──┐
                                                         ▼
                                  [계획] jobs 테이블에 작업 기록 → inference 워커
                                         1. 스케치 정규화  2. 세그멘테이션/특징 추출
                                         3. 쿼리 임베딩    4. match_products()로 유사 상품 검색
                                                         │
(사용자)  결과 조회 ◀─ GET /api/user/recommend/{job_id} ◀─┘

(운영)    POST /api/admin/scrape ─▶ [계획] 오늘의집 스크래핑 → products 저장 → embedding 워커 → product_embeddings
(운영)    POST /api/admin/product/status ─▶ [계획] 상태 변경 → 판매중지/삭제면 임베딩 삭제
```

- **지금 되는 것:** 위 그림에서 엔드포인트(왼쪽·오른쪽 입구)와 요청·응답 모양, DB 테이블 정의 SQL까지입니다.
- **아직 없는 것:** `[계획]`으로 표시한 연결 전부입니다.

폴더 구조는 역할별로 나눴습니다: `api`(입구) → `services`(DB) → `workers`(오래 걸리는 작업), `schemas`(데이터 모양), `models`(상태 값).

## 2. 비슷해 보이는 기술의 차이

### FastAPI와 uvicorn

- **FastAPI**: "어떤 주소로 요청이 오면 어떤 함수를 실행할지"를 정의하는 **프레임워크**입니다. 요청 검사와 `/docs` 문서 화면도 만들어 줍니다.
- **uvicorn**: 그 FastAPI 앱을 실제로 네트워크에 열어 주는 **서버 프로그램**입니다. 그래서 실행 명령이 `uvicorn app.main:app`입니다. (`app.main` 파일의 `app` 객체를 서버로 띄우라는 뜻)

### Pydantic과 pydantic-settings

- **Pydantic**: 요청·응답 데이터가 약속한 타입인지 검사합니다. (`schemas/`)
- **pydantic-settings**: 같은 방식으로 **환경 변수(.env)** 를 읽습니다. (`config.py`) 키 값을 코드에 쓰지 않으려고 씁니다.

### Supabase 클라이언트와 DATABASE_URL

`.env.example`에는 Supabase 주소·키와 `DATABASE_URL`(Postgres 직접 접속)이 둘 다 있습니다. 지금 코드(`database.py`)는 **Supabase 클라이언트(REST)만** 씁니다. `DATABASE_URL`은 설정에 값만 있고 아직 쓰는 곳이 없습니다.

## 3. 기능별 설명

### 3-1. 앱 시작점과 상태 확인: [FastAPI] `FastAPI()`, `@app.get`

- **무엇:** 앱 객체를 만들고 라우터를 `/api` 아래에 붙이며, `/health`로 서버 상태를 알려 줍니다.
- **왜:** 서버가 떴는지 DB와 무관하게 확인할 주소가 필요합니다. DB를 부르지 않아서 키가 없어도 응답합니다.
- **코드:** [app/main.py](app/main.py)

### 3-2. 엔드포인트 묶기: [FastAPI] `APIRouter`

- **무엇:** 사용자용(`/api/user`)과 운영용(`/api/admin`)을 파일로 나눠 하나로 합칩니다. `tags`가 `/docs`의 그룹 이름이 됩니다.
- **왜:** 사용자와 운영자의 기능이 섞이면 나중에 권한을 나누기 어렵습니다. (지금은 인증이 없음)
- **코드:** [app/api/router.py](app/api/router.py), [user.py](app/api/user.py), [admin.py](app/api/admin.py)

### 3-3. 파일 업로드: [FastAPI] `UploadFile`, `File(...)`

- **무엇:** 브라우저가 보낸 `multipart/form-data` 파일을 받아 이름·종류를 돌려줍니다.
- **왜 아직 저장 안 함:** 저장 위치(로컬 / Supabase Storage)와 처리 방식을 정하지 못했습니다.
- **코드:** [app/api/user.py](app/api/user.py) `upload_image`

### 3-4. 요청·응답 모양: [Pydantic] `BaseModel`

- **무엇:** `ProductBase → ProductCreate / ProductRead`처럼 공통 필드를 물려받고, 상태는 `ProductStatus` enum으로 제한합니다.
- **왜:** 모양이 틀린 요청은 FastAPI가 422로 막아 주고, `response_model`로 응답 형식도 `/docs`에 보입니다.
- **코드:** [app/schemas/product.py](app/schemas/product.py), [app/models/product.py](app/models/product.py)

### 3-5. 설정 읽기: [pydantic-settings] `BaseSettings`

- **무엇:** `.env`와 환경 변수에서 Supabase 주소·키, 포트 등을 읽습니다.
- **왜:** 키를 코드·git에 넣지 않으려고 `.env`에만 둡니다. `.env.example`에는 키 이름과 로컬 기본값만 있습니다.
- **코드:** [app/config.py](app/config.py)

### 3-6. DB 접근: [Supabase] `create_client`, `table().select()/insert()/update()`

- **무엇:** 클라이언트를 한 번만 만들어 재사용(`get_supabase`)하고, `services/product.py`에서 products 테이블을 읽고 씁니다.
- **왜 services로 분리:** API 파일에 DB 코드가 섞이지 않게 하려는 구조입니다.
- **현재 상태:** 어느 엔드포인트도 아직 `services`를 부르지 않아, 이 코드는 **실제 DB로 실행해 본 적이 없습니다.**
- **코드:** [app/database.py](app/database.py), [app/services/product.py](app/services/product.py)

### 3-7. 벡터 DB 정의: [pgvector] `vector(512)`, `<=>`, `ivfflat`

- **무엇:** `product_embeddings.embedding`에 512차원 벡터를 저장하고, `match_products()`가 코사인 거리(`<=>`)로 가까운 상품을 `1 - 거리`(유사도)로 돌려줍니다. 판매 중(`active`)인 상품만, 기준값(기본 0.7) 이상만 나옵니다.
- **왜 512차원:** 쓸 임베딩 모델이 정해지지 않았는데 컬럼이 먼저 512로 잡혀 있습니다. 모델을 정하면 출력 차원에 맞춰 바꿔야 합니다. (확인 필요)
- **ivfflat 인덱스:** 벡터가 많을 때 검색을 빠르게 하는 근사 방식입니다. 데이터가 적으면 효과가 작습니다.
- **코드:** [scripts/init_db.sql](scripts/init_db.sql)

### 3-8. 워커: 임베딩·추론 (자리만 있음)

- **무엇:** `embedding.py`는 상품을 읽어 임베딩을 저장(TODO), 판매중지 상품의 임베딩을 삭제(코드 있음). `inference.py`는 사용자 이미지 처리 4단계의 설명만 있고 구현이 없습니다.
- **왜 분리:** 임베딩·추론은 시간이 오래 걸려 요청 처리와 따로 돌릴 계획이기 때문입니다. 어떤 방식으로 돌릴지(큐, 백그라운드 작업 등)는 정하지 않았습니다.
- **코드:** [app/workers/embedding.py](app/workers/embedding.py), [app/workers/inference.py](app/workers/inference.py)

### 3-9. 테스트: [pytest] + [FastAPI] `TestClient`

- **무엇:** 서버를 띄우지 않고 `TestClient`로 엔드포인트를 호출해 응답을 확인합니다. 5개.
- **한계:** 뼈대의 고정 응답만 확인합니다. 실제 동작(DB, 추천 품질)은 시험하지 않습니다.
- **코드:** [tests/test_api.py](tests/test_api.py)

## 4. 실제로 부딪힌 문제

### 폴더 이름을 바꾼 뒤 `uv run pytest`가 실패

- **증상:** `error: uv trampoline failed to canonicalize script path`
- **원인:** 폴더를 `ohouse-recommend` → `20260916-ohouse-recommend`로 옮기자, `.venv/Scripts/` 안의 실행 파일(pytest.exe 등)이 옛 경로를 기억하고 있어서 실행하지 못했습니다. `uv sync`는 "이미 맞다"고 판단해 고쳐 주지 않았습니다.
- **해결:** `.venv`를 지우고 `uv sync`로 다시 만들었습니다. (`uv.lock`이 있어 같은 버전으로 복구됨, 5개 테스트 통과)
- **배운 점:** 가상환경은 절대 경로가 박혀 있어 폴더를 옮기면 다시 만들어야 합니다.

## 5. 확인 방법과 한계

**확인한 것 (이 정리 과정에서 직접 실행)**

- `uv run pytest` → 5 passed
- `uv run uvicorn app.main:app --port 8001` 실행 후
  - `GET /health` → `{"status":"ok","env":"development"}`
  - `GET /docs` → 200
  - `GET /api/user/recommend/abc` → `{"job_id":"abc","status":"pending","products":[]}`

**확인하지 못한 것 / 한계**

- Supabase에 연결해 본 적 없음. `services/`와 `workers/`의 DB 코드는 실행 검증이 없음
- `init_db.sql`을 실제 DB에 실행해 보지 않음 (문법·pgvector 동작 미확인)
- 추천 품질, 응답 시간, 비용은 잰 것이 없음 (기능이 없어서)
- 인증이 없음: 운영용 `/api/admin/*`을 누구나 호출할 수 있는 구조. 배포 전에 반드시 필요

## 6. Claude가 혼자 정한 것 (바꿀 수 있음)

- **폴더 이름·날짜:** 폴더 규칙(`<YYYYMMDD>-<이름>`)에 맞추려고 `ohouse-recommend`를 `20260916-ohouse-recommend`로 바꿨습니다. 날짜 2026-09-16은 파일 수정 시각(mtime) 기준입니다. 실제로 시작한 날과 다를 수 있습니다.
- **`kind: app`, `status: wip`:** 서버 앱이라 app으로 했고, 평가는 사용자가 정하기 전이라 wip입니다. `verdict`는 비워 뒀습니다.
- **코드 주석:** 규칙에 따라 무엇을·왜·출처를 주석으로 달았습니다. 동작은 바꾸지 않았습니다. "계획"으로 적은 설명은 코드의 TODO·함수 설명에서 읽어 낸 의도이며, 원래 설계 의도와 다를 수 있습니다.
- **포트 8001:** `.env.example`의 `APP_PORT`와 `.claude/launch.json`에 이미 있던 값입니다. 다른 앱(포토부스 5173)과 겹치지 않게 그대로 둡니다.

## 7. 더 써 볼 모델과 아이디어

아직 정하지 않았고, 후보만 적습니다. 어느 것도 이 폴더에서 시험하지 않았습니다.

- **이미지 임베딩 모델:** 이미지·스케치를 벡터로 바꿀 모델 (CLIP 계열 등). 스케치 입력에 얼마나 맞는지 직접 비교해 볼 만합니다. 정하면 `vector(512)` 차원도 맞춥니다.
- **스케치 정규화:** 세그멘테이션·윤곽 추출로 손그림을 정리한 뒤 임베딩하는 방법 (`inference.py`의 1~2단계)
- **작업 처리 방식:** 업로드 → 큐 → 워커 → 조회 흐름을 `jobs` 테이블로 구현. FastAPI 백그라운드 작업 / 별도 워커 프로세스 중 선택
- **스크래핑:** 오늘의집 이용약관·robots.txt를 먼저 확인한 뒤 진행

## 8. 다음에 할 일

1. 임베딩 모델 고르기 → `init_db.sql` 차원 맞추기
2. Supabase 로컬(`supabase start`)에 SQL 실행해 보기
3. `upload` → 저장 → `jobs` 기록 → 조회 API 연결
4. 운영 API 인증 추가
