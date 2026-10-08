from fastapi import FastAPI
from app.api.router import api_router
from app.config import settings

app = FastAPI(
    title="오늘의집 상품 추천 서비스",
    description="오늘의집 상품 스크래핑 기반 유사 상품 추천 API",
    version="0.1.0",
)

app.include_router(api_router, prefix="/api")


@app.get("/health")
async def health_check():
    return {"status": "ok", "env": settings.app_env}
