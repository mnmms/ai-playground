---
date: 2026-09-16
title: 오늘의집 상품 유사 추천 API 뼈대 (FastAPI + Supabase pgvector)
kind: app
models: []                 # 아직 임베딩 모델을 정하지 않음 (workers/embedding.py의 TODO)
stack: [Python, FastAPI, Pydantic, Supabase, pgvector, pytest, uv]
status: wip
run: "uv sync && uv run uvicorn app.main:app --reload --port 8001 (이 폴더에서) → http://localhost:8001/docs (자세히: README.md)"
demo: []
cost:
verdict:
---

## 해 본 것

- 오늘의집 상품을 스크래핑해 두고, 사용자가 올린 스케치·이미지와 비슷한 상품을 찾아 주는 서비스의 **서버 뼈대**를 만듦
- FastAPI 앱 구조: `api`(사용자·운영 엔드포인트) → `services`(DB 읽기/쓰기) → `workers`(임베딩·추론) → `schemas`(요청·응답 모양) → `models`(상태 값)
- 엔드포인트 5개(`/health`, 업로드, 추천 결과 조회, 스크래핑 시작, 상품 상태 변경). 지금은 모두 **요청을 받아 고정된 응답만 돌려주는** 상태
- Supabase(Postgres) 테이블·벡터 검색 함수 SQL(`scripts/init_db.sql`): `products`, `product_embeddings`(512차원 벡터), `jobs`, `match_products()`
- `uv run pytest`로 뼈대 엔드포인트 5개를 확인하는 테스트

## 잘 된 것

- 폴더를 옮긴 뒤 `uv sync`로 환경을 다시 만들고 `uv run pytest`가 5개 통과함
- 서버를 띄워 `/health`(`{"status":"ok"}`), `/docs`(200), `/api/user/recommend/abc`(`status: pending`, 빈 목록) 응답을 확인함
- 키 없이도 뼈대가 동작함 (DB를 부르는 코드를 엔드포인트에서 아직 쓰지 않기 때문)

## 안 된 것 · 막힌 점

- 아직 **실제 기능이 없음**: 스크래핑, 파일 저장, 임베딩 생성, 유사도 검색, 작업(job) 상태 저장이 모두 TODO
- 임베딩 모델을 정하지 않음. DB 벡터 컬럼이 512차원으로 잡혀 있어서, 모델을 고르면 출력 차원에 맞춰 SQL을 바꿔야 함
- Supabase에 SQL을 실제로 실행해 본 적은 이 정리 과정에서 확인하지 않음 (`services/`의 DB 함수도 실제 DB로 시험하지 않음)

## 다음에 해 볼 것

- 임베딩 모델 고르기 (이미지·스케치 → 벡터. 차원 확인)
- 오늘의집 스크래핑 구현. 약관·robots 확인 먼저
- 업로드 파일 저장 → `jobs` 테이블에 작업 기록 → 워커가 처리 → 조회 API가 실제 상태를 읽도록 연결
- 상품 상태가 바뀌면 임베딩을 지우는 흐름 연결
