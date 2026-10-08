from fastapi import APIRouter, UploadFile, File
from app.schemas.product import RecommendationResponse

router = APIRouter()


@router.post("/upload", summary="스케치/이미지 업로드")
async def upload_image(file: UploadFile = File(...)):
    """사용자가 스케치 또는 이미지를 업로드하면 추천을 위한 작업을 시작합니다."""
    return {
        "filename": file.filename,
        "content_type": file.content_type,
        "message": "업로드 완료 - 추천 처리 시작",
    }


@router.get("/recommend/{job_id}", summary="추천 결과 조회", response_model=RecommendationResponse)
async def get_recommendations(job_id: str):
    """추천 작업 ID로 결과를 조회합니다."""
    return RecommendationResponse(
        job_id=job_id,
        status="pending",
        products=[],
    )
