from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    supabase_url: str = "http://localhost:54321"
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    database_url: str = "postgresql://postgres:postgres@localhost:54322/postgres"
    app_env: str = "development"
    app_port: int = 8001

    model_config = {"env_file": ".env"}


settings = Settings()
