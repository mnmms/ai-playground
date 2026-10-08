# 사용자용 API: 스케치/이미지를 올리고, 추천 결과를 조회한다. (지금은 뼈대: 실제 추천은 아직 없음)
from fastapi import APIRouter, UploadFile, File  # [FastAPI] UploadFile = 파일 업로드 요청을 받는 타입
from app.schemas.product import RecommendationResponse

router = APIRouter()


@router.post("/upload", summary="스케치/이미지 업로드")
async def upload_image(file: UploadFile = File(...)):
    """사용자가 스케치 또는 이미지를 업로드하면 추천을 위한 작업을 시작합니다."""
    # [FastAPI] multipart/form-data로 온 파일의 이름·종류만 돌려준다.
    # TODO: 아직 파일을 저장하거나 inference 워커를 부르지 않는다. (뼈대 단계)
    return {
        "filename": file.filename,
        "content_type": file.content_type,
        "message": "업로드 완료 - 추천 처리 시작",
    }


# [FastAPI] response_model: 돌려주는 값이 이 모양(Pydantic)인지 검사하고 /docs에 예시로 보여 준다.
@router.get("/recommend/{job_id}", summary="추천 결과 조회", response_model=RecommendationResponse)
async def get_recommendations(job_id: str):
    """추천 작업 ID로 결과를 조회합니다."""
    # 업로드한 뒤 결과가 나올 때까지 기다리는 구조(작업 ID로 조회)라서 이 주소가 따로 있다.
    # TODO: jobs 테이블에서 실제 상태를 읽어야 한다. 지금은 항상 pending + 빈 목록.
    return RecommendationResponse(
        job_id=job_id,
        status="pending",
        products=[],
    )
