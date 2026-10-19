# 모찌 카페 챗봇: vLLM + 의도 분류 + 도구 + 직원 호출(MCP) + 음성
# 터미널 기준 경로가 이 폴더여야 한다.
#   uv sync
#   uv run uvicorn main:app --reload      # http://127.0.0.1:8000
from pathlib import Path
from fastapi import FastAPI                  # [FastAPI] 웹 서버 프레임워크
from fastapi.responses import FileResponse   # [FastAPI] 파일을 그대로 응답으로 보냄
from routers import cafe

app = FastAPI()


# 기본 주소로 접속하면 카페 챗봇 화면(정적 HTML 한 장)을 보여준다.
# 화면 파일은 서버가 템플릿으로 가공하지 않고 그대로 전달한다.
@app.get("/", include_in_schema=False)
def home():
    return FileResponse(Path(__file__).parent / "index.html")


# /cafe/chat, /cafe/voice, /cafe/order 를 연결한다.
app.include_router(cafe.router)
