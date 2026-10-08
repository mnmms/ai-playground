"""Inference Worker - 사용자 이미지를 분석하여 유사 상품을 검색"""


async def process_inference_job(job_id: str, image_path: str) -> dict:
    """사용자 업로드 이미지를 처리하여 유사 상품을 검색합니다.

    1. 스케치 정규화
    2. 세그멘테이션 / 특징 추출
    3. 쿼리 임베딩 생성
    4. Vector DB 유사도 검색
    """
    # TODO: 추론 파이프라인 구현
    return {"job_id": job_id, "status": "completed", "results": []}
