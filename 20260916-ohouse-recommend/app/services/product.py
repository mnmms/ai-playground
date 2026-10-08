# 상품 테이블(products)을 읽고 쓰는 함수들. API 파일에서 DB 코드를 분리해 두려고 따로 뒀다.
# 지금은 API에서 아직 부르지 않는다. (뼈대 단계)
from app.database import get_supabase
from app.schemas.product import ProductCreate, ProductRead
from app.models.product import ProductStatus


async def create_product(product: ProductCreate) -> dict:
    sb = get_supabase()
    # [Supabase] table().insert().execute(): products 테이블에 한 줄 넣는다.
    # [Pydantic] model_dump(): 스키마 객체를 dict로 바꿔 넘긴다.
    result = sb.table("products").insert(product.model_dump()).execute()
    return result.data[0]


async def get_product(product_id: str) -> dict | None:
    sb = get_supabase()
    # [Supabase] select("*").eq("id", ...): WHERE id = ... 와 같다.
    result = sb.table("products").select("*").eq("id", product_id).execute()
    return result.data[0] if result.data else None  # 없으면 None


async def update_product_status(product_id: str, status: ProductStatus) -> dict:
    sb = get_supabase()
    result = (
        sb.table("products")
        .update({"status": status.value})  # enum이 아니라 문자열 값("inactive")을 저장
        .eq("id", product_id)
        .execute()
    )
    return result.data[0]


async def list_products(category: str | None = None, limit: int = 20) -> list[dict]:
    sb = get_supabase()
    # 판매 중(active)인 것만 보여 준다. limit으로 한 번에 가져오는 양을 제한한다.
    query = sb.table("products").select("*").eq("status", "active").limit(limit)
    if category:
        query = query.eq("category", category)
    result = query.execute()
    return result.data
