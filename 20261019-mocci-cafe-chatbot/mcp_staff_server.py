"""직원 호출 MCP 서버.

FastAPI 서버가 MCP 클라이언트가 되어 이 프로세스를 띄우고(stdio) `call_staff` 도구를 호출합니다.
도구는 슬랙 Incoming Webhook으로 직원 채널에 알림을 보냅니다.

직접 확인하기: uv run mcp dev mcp_staff_server.py
"""
import logging
import os
from pathlib import Path

import httpx                              # [httpx] HTTP 클라이언트 (슬랙 웹훅 호출)
from dotenv import load_dotenv            # [python-dotenv] .env 읽기
from mcp.server.fastmcp import FastMCP    # [mcp SDK 1.x] MCP 서버. 2.x에서는 MCPServer로 이름이 바뀌어 1.x(<2)에 고정

# 이 폴더의 .env에서 SLACK_WEBHOOK_URL을 읽습니다.
load_dotenv(Path(__file__).with_name(".env"))

# httpx는 요청 주소를 INFO 로그로 남기는데, 슬랙 웹훅 주소는 비밀 값이라 콘솔에 보이면 안 됩니다.
logging.getLogger("httpx").setLevel(logging.WARNING)

mcp = FastMCP("mocci-cafe-staff", log_level="WARNING")


# 슬랙은 <, >, &를 특수 문자로 해석합니다. 손님 말에 <!channel> 같은 것이 있어도 멘션되지 않게 바꿉니다.
def escape_slack(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def post_to_slack(text: str) -> None:
    url = os.getenv("SLACK_WEBHOOK_URL")
    if not url:
        raise RuntimeError("SLACK_WEBHOOK_URL이 설정되지 않았습니다.")
    try:
        httpx.post(url, json={"text": text}, timeout=10).raise_for_status()
    except httpx.HTTPError as error:
        # httpx 오류 메시지에는 웹훅 주소가 들어 있으므로 종류만 알립니다.
        raise RuntimeError(f"슬랙 전송에 실패했습니다. ({type(error).__name__})") from None


# [mcp SDK] @mcp.tool()로 등록한 함수가 MCP 도구가 됩니다. 함수 이름·인자·docstring이 그대로 도구 설명이 됩니다.
@mcp.tool()
def call_staff(reason: str, customer_message: str) -> str:
    """손님이 직원을 필요로 할 때 슬랙 직원 채널에 호출 알림을 보냅니다.

    Args:
        reason: 호출 사유 (예: 예약 요청, 환불 문의, 주문 변경)
        customer_message: 손님이 한 말
    """
    post_to_slack(f"🔔 *직원 호출*\n사유: {escape_slack(reason[:100])}\n손님 말: {escape_slack(customer_message[:500])}")
    return "직원 호출 알림을 보냈습니다."


@mcp.tool()
def notify_order(items: str, total: int) -> str:
    """손님이 확인한 주문 내용을 슬랙 직원 채널에 전달합니다. 결제는 카운터에서 합니다.

    Args:
        items: 주문 내역 (예: 아메리카노 2잔, 딸기라떼 1잔)
        total: 합계 금액(원)
    """
    post_to_slack(f"🧾 *주문 접수* (결제는 카운터에서)\n{escape_slack(items[:300])}\n합계 {total:,}원")
    return "주문 내용을 직원에게 전달했습니다."


if __name__ == "__main__":
    mcp.run()  # stdio로 통신합니다. 이 프로세스는 표준 출력에 다른 내용을 출력하면 안 됩니다.
