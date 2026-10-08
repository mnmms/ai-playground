# Supabase(Postgres + pgvector) 클라이언트를 만든다.
from supabase import create_client, Client  # [Supabase] supabase-py: Supabase REST API용 파이썬 클라이언트
from app.config import settings

# 클라이언트를 한 번만 만들어 재사용하려고 모듈 변수에 보관한다. (요청마다 새로 만들면 느림)
_client: Client | None = None


def get_supabase() -> Client:
    """처음 부를 때만 클라이언트를 만든다. 서버 쪽 전용이라 service_role 키를 쓴다."""
    global _client
    if _client is None:
        # 키가 비어 있으면 여기서 에러가 난다 → 그래서 /health 같은 곳에서는 부르지 않는다.
        _client = create_client(settings.supabase_url, settings.supabase_service_role_key)
    return _client
