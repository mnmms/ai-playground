import json   # [Python 표준] 메뉴 JSON 읽기
import re     # [Python 표준] 정규식: 질문 문장에서 가격·수량·메뉴 이름을 뽑는 데 사용
from pathlib import Path


# 서버가 실행하는 함수들. 호출할 때마다 최신 JSON을 읽습니다.
# LLM은 어떤 도구를 어떤 조건으로 쓸지만 정하고, 조회와 계산은 코드가 합니다.
# (직원 호출 도구는 MCP 서버 mcp_staff_server.py에 있습니다.)
def get_menu():
    path = Path(__file__).resolve().parent / "data" / "menu.json"
    return json.loads(path.read_text(encoding="utf-8"))


# 작은 모델의 컨텍스트(2048토큰)를 아끼려고 답변에 필요한 항목만 남깁니다.
KEEP = ["name", "price", "temperatures", "description", "is_signature", "is_new",
        "contains_caffeine", "contains_coffee_shot", "ingredients_note"]


# 조건에 맞는 메뉴만 골라 돌려줍니다. 조건이 없으면 전체 메뉴입니다.
def search_menu(max_price=None, temperature=None, coffee_free=None,
                caffeine_free=None, new_only=None, signature_only=None,
                names=None, include_notes=False):
    menu = get_menu()
    matched, unconfirmed = [], []
    for item in menu["menus"]:
        if names and item["name"] not in names:  # 질문에 메뉴 이름이 나오면 그 메뉴만 조회
            continue
        if max_price is not None and item["price"] > max_price:
            continue
        if temperature and temperature not in item["temperatures"]:
            continue
        if coffee_free and item.get("contains_coffee_shot") is not False:
            continue
        if new_only and not item.get("is_new"):
            continue
        if signature_only and not item.get("is_signature"):
            continue
        slim = {key: item[key] for key in KEEP if key in item}
        if caffeine_free:
            # null은 "확인되지 않음"이므로 안전하다고 단정하지 않고 따로 알려줍니다.
            caffeine = item.get("contains_caffeine")
            if caffeine is None:
                unconfirmed.append(slim)
                continue
            if caffeine:
                continue
        matched.append(slim)
    result = {"menus": matched, "unconfirmed_caffeine": unconfirmed}
    if include_notes:
        result["notes"] = menu.get("notes", [])
    return result


def _normalize(text):
    return "".join(str(text).split()).lower()


# 메뉴 이름으로 가격을 찾아 합계를 계산합니다. LLM이 직접 계산하지 않습니다.
def calculate_order(items):
    menus = get_menu()["menus"]
    lines, unknown, total = [], [], 0
    for entry in items:
        name = str(entry.get("name", "")).strip()
        key = _normalize(name)
        if not key:
            continue
        try:
            quantity = min(max(int(entry.get("quantity", 1)), 1), 99)
        except (TypeError, ValueError):
            quantity = 1
        # 이름이 정확히 같은 메뉴를 먼저 찾고, 없으면 하나로 좁혀지는 부분 일치만 허용
        found = [m for m in menus if _normalize(m["name"]) == key]
        if not found:
            found = [m for m in menus if key in _normalize(m["name"]) or _normalize(m["name"]) in key]
        if len(found) != 1:
            unknown.append(name)
            continue
        menu = found[0]
        subtotal = menu["price"] * quantity
        total += subtotal
        lines.append({"name": menu["name"], "quantity": quantity,
                      "unit_price": menu["price"], "subtotal": subtotal})
    return {"lines": lines, "total": total, "unknown": unknown}


# ---------------------------------------------------------------------------
# 값 추출: 작은 모델(1.2B)은 의도 분류는 잘하지만 가격·수량 같은 값을 예시에서 베끼곤 합니다.
# 그래서 LLM은 의도만 고르고, 조건과 주문 항목은 코드가 질문 문장에서 직접 뽑습니다.
# ---------------------------------------------------------------------------
PRICE_LIMIT = re.compile(r"(\d[\d,]*)?(만|천)?원(?:이하|이내|미만|아래|안쪽|까지|정도|쯤)")
NUMBER_WORDS = {"한": 1, "하나": 1, "두": 2, "둘": 2, "세": 3, "셋": 3, "네": 4, "넷": 4,
                "다섯": 5, "여섯": 6, "일곱": 7, "여덟": 8, "아홉": 9, "열": 10}
QUANTITY = re.compile(r"[을를]?(?:(\d+)|(" + "|".join(sorted(NUMBER_WORDS, key=len, reverse=True)) + r"))(?:잔|개|컵)")


def extract_filters(message):
    text = "".join(message.split()).lower()  # 띄어쓰기가 달라도 같게 보도록 공백을 모두 뺍니다.
    filters = {}
    price = PRICE_LIMIT.search(text)
    if price:
        digits, unit = price.group(1), price.group(2)
        number = int(digits.replace(",", "")) if digits else 1
        amount = number * {"만": 10000, "천": 1000}.get(unit, 1)
        if digits or unit:
            filters["max_price"] = amount
    hot = re.search(r"따뜻|뜨거|뜨끈|핫|hot", text)
    ice = re.search(r"차가|차갑|시원|아이스|ice", text)
    if hot and not ice:
        filters["temperature"] = "HOT"
    elif ice and not hot:
        filters["temperature"] = "ICE"
    if re.search(r"커피말고|커피는안|커피안|커피빼|커피없|논커피|커피가아닌|커피아닌", text):
        filters["coffee_free"] = True
    if re.search(r"카페인(?:이)?(?:없|프리|안|말고|피|빼)", text):
        filters["caffeine_free"] = True
    if re.search(r"신메뉴|신상|새로나온|새메뉴", text):
        filters["new_only"] = True
    if re.search(r"대표|시그니처|인기", text):
        filters["signature_only"] = True
    return filters


def extract_order_items(message):
    text = "".join(message.split())
    items = []
    for menu in get_menu()["menus"]:
        key = "".join(menu["name"].split())
        position = text.find(key)
        if position < 0:
            continue
        match = QUANTITY.match(text, position + len(key))
        quantity = 1
        if match:
            quantity = int(match.group(1)) if match.group(1) else NUMBER_WORDS[match.group(2)]
        items.append((position, {"name": menu["name"], "quantity": quantity}))
    return [item for _, item in sorted(items, key=lambda pair: pair[0])]


# "얼마야?"는 가격 문의이고 "주세요"는 주문 의사입니다. 가격만 물었는데 주문 확인을 띄우지 않도록 구분합니다.
ORDER_WORDS = re.compile(r"주문(?:할게|하겠|할래|해줘|해주세요|하고싶)|주세요|주실래|주시겠|줄래|시킬|시켜|할게|드릴게|사갈|가져갈|포장해줘|포장해주세요")
PRICE_WORDS = re.compile(r"얼마|가격|금액|합계|계산|비싸|몇원")


def wants_order(message):
    text = "".join(message.split())
    return bool(ORDER_WORDS.search(text)) and not PRICE_WORDS.search(text)


# 의도 분류 결과에 따라 서버가 실행할 수 있는 도구 목록
TOOLS = {
    "search_menu": search_menu,
    "calculate_order": calculate_order,
}
