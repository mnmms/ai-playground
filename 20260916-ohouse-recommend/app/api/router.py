from fastapi import APIRouter
from app.api.user import router as user_router
from app.api.admin import router as admin_router

api_router = APIRouter()
api_router.include_router(user_router, prefix="/user", tags=["사용자 API"])
api_router.include_router(admin_router, prefix="/admin", tags=["운영 API"])
