"""공개(프로덕션) 운영을 위한 보호 장치: 손님별 대화 분리, 호출 횟수 제한.

서버 한 대·한 프로세스에서만 동작하는 단순한 메모리 방식입니다. 서버를 재시작하면 모두 초기화됩니다.
(서버를 여러 대로 늘리면 Redis 같은 공용 저장소로 바꿔야 합니다.)
"""
import re
import time
from collections import OrderedDict, deque
from fastapi import HTTPException, Request   # [FastAPI] 요청 객체와 오류 응답

# 화면이 만들어 보내는 대화 식별자(UUID)의 모양. 이 모양이 아니면 대화 기록을 쓰지 않습니다.
SESSION_ID_PATTERN = re.compile(r"^[A-Za-z0-9-]{8,64}$")
LOOPBACK = {"127.0.0.1", "::1", "localhost"}


class SessionStore:
    """손님(브라우저 탭)마다 대화 기록을 따로 보관합니다.

    예전에는 서버 전체가 기록 하나를 공유해서, 공개하면 A 손님의 말이 B 손님의 LLM 입력에 들어갔습니다.
    session_id가 없거나 모양이 이상하면 기록을 저장하지도 읽지도 않습니다(그 요청은 이전 대화를 모름).
    """

    def __init__(self, max_sessions=500, ttl_seconds=3600, max_messages=40):
        self.max_sessions, self.ttl, self.max_messages = max_sessions, ttl_seconds, max_messages
        self._data = OrderedDict()   # session_id → (마지막 사용 시각, 메시지 목록). 오래 안 쓴 것이 앞쪽

    def _valid(self, session_id):
        return isinstance(session_id, str) and bool(SESSION_ID_PATTERN.match(session_id))

    def _expire(self, now):
        for key in [k for k, (used, _) in self._data.items() if now - used > self.ttl]:
            del self._data[key]

    def get(self, session_id):
        if not self._valid(session_id):
            return []
        self._expire(time.monotonic())
        entry = self._data.get(session_id)
        return list(entry[1]) if entry else []

    def add(self, session_id, turns):
        if not self._valid(session_id):
            return
        now = time.monotonic()
        self._expire(now)
        messages = (self._data.get(session_id, (now, []))[1] + list(turns))[-self.max_messages:]
        self._data[session_id] = (now, messages)
        self._data.move_to_end(session_id)
        while len(self._data) > self.max_sessions:   # 너무 많아지면 가장 오래 안 쓴 손님부터 지웁니다.
            self._data.popitem(last=False)


class RateLimiter:
    """키(손님 IP 또는 전체)별로 "window초 동안 limit번"까지만 허용합니다. (슬라이딩 윈도우)"""

    def __init__(self):
        self._hits = {}

    def check(self, key, limit, window):
        """허용하면 0, 막으면 다시 시도할 때까지 남은 초를 돌려줍니다."""
        now = time.monotonic()
        hits = self._hits.setdefault(key, deque())
        while hits and now - hits[0] > window:
            hits.popleft()
        if len(hits) >= limit:
            return max(1, int(window - (now - hits[0])) + 1)
        hits.append(now)
        return 0


def client_ip(request: Request):
    """손님 IP. Cloudflare Tunnel 뒤에서는 연결이 항상 내 컴퓨터(127.0.0.1)에서 오므로,
    그럴 때만 Cloudflare가 붙여 주는 CF-Connecting-IP 헤더를 믿습니다. (바깥에서 직접 온 요청의 헤더는 믿지 않음)"""
    host = request.client.host if request.client else "unknown"
    if host in LOOPBACK:
        return request.headers.get("cf-connecting-ip") or host
    return host


def make_limit(limiter, name, per_ip, window, global_name=None, global_limit=None, global_window=3600):
    """FastAPI 의존성을 만듭니다. 엔드포인트에 Depends(...)로 붙이면 넘을 때 429를 돌려줍니다."""

    def dependency(request: Request):
        wait = limiter.check((name, client_ip(request)), per_ip, window)
        if wait:
            raise HTTPException(status_code=429, detail=f"요청이 너무 많아요. {wait}초 뒤에 다시 시도해 주세요.",
                                headers={"Retry-After": str(wait)})
        if global_name:
            # 전체 합계 한도: 누가 보내든 OpenAI 요금·슬랙 알림이 이 이상 나가지 않게 막는 마지막 안전장치
            wait = limiter.check(("global", global_name), global_limit, global_window)
            if wait:
                raise HTTPException(status_code=429, detail="지금은 사용량이 많아 잠시 쉬고 있어요. 나중에 다시 시도해 주세요.",
                                    headers={"Retry-After": str(wait)})

    return dependency
