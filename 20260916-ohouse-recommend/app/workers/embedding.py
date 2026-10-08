"""Embedding Worker - 상품 이미지/텍스트를 임베딩으로 변환하여 Vector DB에 저장"""
# 임베딩 = 이미지를 숫자 벡터로 바꾼 것. 벡터끼리 가까우면 비슷한 상품이라고 본다.

from app.database import get_supabase


async def process_embedding_job(product_id: str) -> dict:
    """상품 데이터를 가져와 임베딩을 생성하고 pgvector에 저장합니다."""
    sb = get_supabase()
    product = sb.table("products").select("*").eq("id", product_id).execute()
    if not product.data:
        return {"status": "error", "message": "상품 없음"}

    # TODO: 실제 임베딩 모델 연동. 어떤 모델을 쓸지는 아직 정하지 않았다.
    # (DB 쪽은 512차원 벡터 컬럼이라, 모델 출력 차원이 다르면 init_db.sql도 바꿔야 한다.)
    # embedding = model.encode(product.data[0])
    # sb.table("product_embeddings").insert({...}).execute()

    return {"status": "completed", "product_id": product_id}


async def delete_embedding(product_id: str) -> dict:
    """판매중지/삭제된 상품의 임베딩을 Vector DB에서 제거합니다."""
    sb = get_supabase()
    # 임베딩이 남아 있으면 판매 안 하는 상품이 추천에 나오므로 지운다.
    sb.table("product_embeddings").delete().eq("product_id", product_id).execute()
    return {"status": "deleted", "product_id": product_id}
