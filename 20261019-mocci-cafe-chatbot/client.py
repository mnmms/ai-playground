import os
from pathlib import Path
from dotenv import load_dotenv   # [python-dotenv] .env 파일의 값을 환경변수로 읽어 옴
from openai import OpenAI        # [openai SDK] OpenAI와 OpenAI 호환 서버(vLLM)를 같은 방식으로 호출

# .env 불러오기 (OPENAI_API_KEY, SLACK_WEBHOOK_URL, VLLM_BASE_URL, VLLM_MODEL ...)
# 키와 서버 주소는 코드에 쓰지 않고 .env에만 둡니다. (.env는 git에 올라가지 않음)
load_dotenv()
# 운영 모드(APP_ENV=production)에서는 .env.production의 값이 .env보다 우선합니다. (예: 운영용 vLLM 주소)
if os.getenv("APP_ENV") == "production":
    load_dotenv(Path(__file__).with_name(".env.production"), override=True)

# [OpenAI API] 음성 인식(STT)과 음성 합성(TTS)에 사용. OPENAI_API_KEY 환경변수를 자동으로 읽습니다.
client = OpenAI()

# [vLLM] 의도 분류와 답변 생성을 맡는 로컬 LLM.
# vLLM 서버는 OpenAI 호환 API(/v1/chat/completions 등)를 제공하므로 base_url만 바꿔 같은 SDK를 씁니다.
# 서버가 꺼져 있을 때 오래 기다리지 않도록 timeout을 짧게, 재시도는 끕니다. (openai SDK 기본은 10분·2회 재시도)
# 기본 주소는 내 컴퓨터에 vLLM을 8001번으로 띄운 경우입니다. (FastAPI가 8000번을 쓰므로 겹치지 않게)
# os.getenv(...) or 기본값: .env.example을 복사해 값을 비워 둔 줄(VLLM_BASE_URL=)도 "설정 없음"으로 보고 기본값을 씁니다.
# (os.getenv("X", 기본값)은 값이 빈 문자열이면 기본값이 아니라 빈 문자열을 돌려줍니다)
llm = OpenAI(
    base_url=os.getenv("VLLM_BASE_URL") or "http://localhost:8001/v1",
    api_key=os.getenv("VLLM_API_KEY") or "EMPTY",   # vLLM은 키를 검사하지 않지만 SDK는 값이 있어야 합니다.
    timeout=float(os.getenv("VLLM_TIMEOUT") or "30"),
    max_retries=0,
)
# GET {VLLM_BASE_URL}/models 로 확인한 이름과 같아야 합니다.
LLM_MODEL = os.getenv("VLLM_MODEL") or "LGAI-EXAONE/EXAONE-4.0-1.2B"
