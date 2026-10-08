from fastapi import APIRouter
from app.schemas.product import ScrapeRequest, ProductStatusUpdate

router = APIRouter()


@router.post("/scrape", summary="스크래핑 트리거")
async def trigger_scrape(req: ScrapeRequest):
    """오늘의집 카테고리별 스크래핑을 시작합니다."""
    return {"message": f"스크래핑 시작: {req.category}", "status": "queued"}


@router.post("/product/status", summary="상품 상태 변경")
async def update_product_status(update: ProductStatusUpdate):
    """상품 상태를 변경하고 관련 이벤트를 발행합니다."""
    return {
        "product_id": update.product_id,
        "new_status": update.status,
        "message": "상태 변경 이벤트 발행됨",
    }
