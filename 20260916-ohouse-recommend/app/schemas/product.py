# 요청·응답의 모양(스키마). 모양이 틀리면 FastAPI가 자동으로 에러를 돌려준다.
from pydantic import BaseModel  # [Pydantic] 타입으로 데이터를 검사·변환하는 라이브러리
from app.models.product import ProductStatus


class ProductBase(BaseModel):
    """상품의 공통 필드. 생성/조회 스키마가 이걸 이어받는다."""
    name: str
    brand: str | None = None  # 브랜드가 없는 상품도 있어서 비워 둘 수 있다
    category: str
    price: int
    image_url: str
    source_url: str  # 스크래핑한 오늘의집 상품 페이지 주소


class ProductCreate(ProductBase):
    """스크래핑한 상품을 저장할 때 쓴다. ohouse_id는 중복 저장을 막는 고유 키다."""
    ohouse_id: str


class ProductRead(ProductBase):
    """DB에서 읽은 상품. DB가 만든 id와 현재 상태가 붙는다."""
    id: str
    ohouse_id: str
    status: ProductStatus


class ScrapeRequest(BaseModel):
    category: str
    max_pages: int = 5  # 한 번에 너무 많이 긁지 않도록 기본 5쪽까지


class ProductStatusUpdate(BaseModel):
    product_id: str
    status: ProductStatus  # 위 enum에 없는 값이면 422 에러


class RecommendedProduct(BaseModel):
    product: ProductRead
    similarity: float  # 코사인 유사도 (init_db.sql의 match_products가 계산한 값)


class RecommendationResponse(BaseModel):
    job_id: str
    status: str  # pending / processing / completed / failed (jobs 테이블과 같은 값)
    products: list[RecommendedProduct]
