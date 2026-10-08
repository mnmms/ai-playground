from pydantic import BaseModel
from app.models.product import ProductStatus


class ProductBase(BaseModel):
    name: str
    brand: str | None = None
    category: str
    price: int
    image_url: str
    source_url: str


class ProductCreate(ProductBase):
    ohouse_id: str


class ProductRead(ProductBase):
    id: str
    ohouse_id: str
    status: ProductStatus


class ScrapeRequest(BaseModel):
    category: str
    max_pages: int = 5


class ProductStatusUpdate(BaseModel):
    product_id: str
    status: ProductStatus


class RecommendedProduct(BaseModel):
    product: ProductRead
    similarity: float


class RecommendationResponse(BaseModel):
    job_id: str
    status: str
    products: list[RecommendedProduct]
