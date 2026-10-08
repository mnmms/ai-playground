from app.database import get_supabase
from app.schemas.product import ProductCreate, ProductRead
from app.models.product import ProductStatus


async def create_product(product: ProductCreate) -> dict:
    sb = get_supabase()
    result = sb.table("products").insert(product.model_dump()).execute()
    return result.data[0]


async def get_product(product_id: str) -> dict | None:
    sb = get_supabase()
    result = sb.table("products").select("*").eq("id", product_id).execute()
    return result.data[0] if result.data else None


async def update_product_status(product_id: str, status: ProductStatus) -> dict:
    sb = get_supabase()
    result = (
        sb.table("products")
        .update({"status": status.value})
        .eq("id", product_id)
        .execute()
    )
    return result.data[0]


async def list_products(category: str | None = None, limit: int = 20) -> list[dict]:
    sb = get_supabase()
    query = sb.table("products").select("*").eq("status", "active").limit(limit)
    if category:
        query = query.eq("category", category)
    result = query.execute()
    return result.data
