# 앱의 시작점. `uvicorn app.main:app`이 이 파일의 `app`을 찾아 서버로 띄운다.
from fastapi import FastAPI  # [FastAPI] 웹 API 프레임워크 (요청 → 함수 연결, /docs 문서 자동 생성)
from app.api.router import api_router
from app.config import settings

# [FastAPI] title/description은 http://localhost:8001/docs 에 그대로 표시된다.
app = FastAPI(
    title="오늘의집 상품 추천 서비스",
    description="오늘의집 상품 스크래핑 기반 유사 상품 추천 API",
    version="0.1.0",
)

# [FastAPI] 사용자/운영 라우터를 /api 아래로 묶는다. (/api/user/..., /api/admin/...)
app.include_router(api_router, prefix="/api")


# [FastAPI] 서버가 살아 있는지 보는 용도. DB에 접속하지 않으므로 키 없이도 동작한다.
@app.get("/health")
async def health_check():
    return {"status": "ok", "env": settings.app_env}
