# 환경 변수(.env)를 읽어 설정 값으로 쓴다. 키 값은 코드에 쓰지 않고 .env에만 둔다.
from pydantic_settings import BaseSettings  # [pydantic-settings] 환경 변수 → 타입이 있는 설정 객체


class Settings(BaseSettings):
    # 필드 이름(소문자)이 환경 변수(대문자, 예: SUPABASE_URL)와 자동으로 짝지어진다.
    # 기본값은 로컬 Supabase(`supabase start`)의 주소다. 비밀 키는 기본값을 비워 둔다.
    supabase_url: str = "http://localhost:54321"
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    database_url: str = "postgresql://postgres:postgres@localhost:54322/postgres"
    app_env: str = "development"
    app_port: int = 8001

    # [pydantic-settings] 현재 폴더의 .env 파일도 읽는다. (git에는 올라가지 않음)
    model_config = {"env_file": ".env"}


# 앱 전체가 공유하는 설정 객체. 다른 파일에서 `from app.config import settings`로 쓴다.
settings = Settings()
