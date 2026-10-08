"""Embedding Worker - 상품 이미지/텍스트를 임베딩으로 변환하여 Vector DB에 저장"""

from app.database import get_supabase


async def process_embedding_job(product_id: str) -> dict:
    """상품 데이터를 가져와 임베딩을 생성하고 pgvector에 저장합니다."""
    sb = get_supabase()
    product = sb.table("products").select("*").eq("id", product_id).execute()
    if not product.data:
        return {"status": "error", "message": "상품 없음"}

    # TODO: 실제 임베딩 모델 연동
    # embedding = model.encode(product.data[0])
    # sb.table("product_embeddings").insert({...}).execute()

    return {"status": "completed", "product_id": product_id}


async def delete_embedding(product_id: str) -> dict:
    """판매중지/삭제된 상품의 임베딩을 Vector DB에서 제거합니다."""
    sb = get_supabase()
    sb.table("product_embeddings").delete().eq("product_id", product_id).execute()
    return {"status": "deleted", "product_id": product_id}
