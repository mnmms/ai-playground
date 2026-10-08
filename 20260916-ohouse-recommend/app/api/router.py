# 사용자 API와 운영 API를 한 라우터로 묶는다.
from fastapi import APIRouter  # [FastAPI] 엔드포인트를 파일별로 나눠 담는 묶음
from app.api.user import router as user_router
from app.api.admin import router as admin_router

api_router = APIRouter()
# tags는 /docs 화면에서 엔드포인트를 그룹으로 보여 주는 이름이다.
api_router.include_router(user_router, prefix="/user", tags=["사용자 API"])
api_router.include_router(admin_router, prefix="/admin", tags=["운영 API"])
