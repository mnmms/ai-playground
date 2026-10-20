# 모찌 카페 챗봇: vLLM + 의도 분류 + 도구 + 직원 호출(MCP) + 음성
# 터미널 기준 경로가 이 폴더여야 한다.
#   uv sync
#   uv run uvicorn main:app --reload      # 개발: http://127.0.0.1:8000
# 공개(임시 배포)는 README "임시 공개" 참고. (serve-public.ps1)
import os
from pathlib import Path
from fastapi import FastAPI, Request         # [FastAPI] 웹 서버 프레임워크
from fastapi.responses import FileResponse, JSONResponse   # [FastAPI] 파일·JSON 응답
from routers import cafe

# APP_ENV=production 이면 운영 모드: API 문서(/docs)를 숨겨서 공개했을 때 구조를 그대로 보여 주지 않는다.
PRODUCTION = os.getenv("APP_ENV") == "production"
app = FastAPI(
    docs_url=None if PRODUCTION else "/docs",
    redoc_url=None if PRODUCTION else "/redoc",
    openapi_url=None if PRODUCTION else "/openapi.json",
)

# 요청 본문 최대 크기 (녹음 2MB + 여유). 너무 큰 요청은 내용을 읽기 전에 거절한다.
MAX_BODY_BYTES = cafe.MAX_AUDIO_BYTES + 512 * 1024


# [FastAPI] 미들웨어: 모든 요청이 라우터에 닿기 전에 지나가는 곳
@app.middleware("http")
async def limit_body_size(request: Request, call_next):
    length = request.headers.get("content-length")
    if length and length.isdigit() and int(length) > MAX_BODY_BYTES:
        return JSONResponse({"detail": "요청이 너무 큽니다."}, status_code=413)
    return await call_next(request)


# 기본 주소로 접속하면 카페 챗봇 화면(정적 HTML 한 장)을 보여준다.
# 화면 파일은 서버가 템플릿으로 가공하지 않고 그대로 전달한다.
# no-cache: 화면을 고쳤는데 브라우저가 예전 파일을 계속 쓰는 일을 막는다. (매번 서버에 확인)
@app.get("/", include_in_schema=False)
def home():
    return FileResponse(Path(__file__).parent / "index.html", headers={"Cache-Control": "no-cache"})


# 터널·호스팅 서비스가 서버가 살아 있는지 확인하는 용도
@app.get("/healthz", include_in_schema=False)
def healthz():
    return {"ok": True}


# /cafe/chat, /cafe/voice, /cafe/order 를 연결한다.
app.include_router(cafe.router)
