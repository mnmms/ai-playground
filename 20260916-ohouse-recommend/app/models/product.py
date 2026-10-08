# 상품 상태 값. DB의 products.status 컬럼(scripts/init_db.sql)과 같은 값을 쓴다.
from enum import Enum  # [Python] 정해진 값만 허용하는 목록 타입


# str을 같이 상속하면 JSON으로 바꿀 때 "active"처럼 문자열 그대로 나간다.
class ProductStatus(str, Enum):
    ACTIVE = "active"      # 판매 중 → 추천 대상
    INACTIVE = "inactive"  # 판매중지 → 추천에서 뺌
    DELETED = "deleted"    # 삭제됨
