# 운영용 API: 스크래핑을 시작하고 상품 상태를 바꾼다. (지금은 뼈대: 요청을 받아 응답만 돌려줌)
from fastapi import APIRouter  # [FastAPI]
from app.schemas.product import ScrapeRequest, ProductStatusUpdate

router = APIRouter()


@router.post("/scrape", summary="스크래핑 트리거")
async def trigger_scrape(req: ScrapeRequest):
    """오늘의집 카테고리별 스크래핑을 시작합니다."""
    # [FastAPI + Pydantic] JSON 본문이 ScrapeRequest 모양이 아니면 FastAPI가 알아서 422 에러를 낸다.
    # TODO: 실제 스크래핑 작업을 jobs 테이블에 넣는 코드는 아직 없다.
    return {"message": f"스크래핑 시작: {req.category}", "status": "queued"}


@router.post("/product/status", summary="상품 상태 변경")
async def update_product_status(update: ProductStatusUpdate):
    """상품 상태를 변경하고 관련 이벤트를 발행합니다."""
    # 판매중지/삭제 상품은 추천에서 빠져야 해서, 상태 변경이 임베딩 삭제로 이어지게 할 계획이다.
    # TODO: services.update_product_status 호출과 workers.embedding.delete_embedding 연결은 아직 없다.
    return {
        "product_id": update.product_id,
        "new_status": update.status,
        "message": "상태 변경 이벤트 발행됨",
    }
