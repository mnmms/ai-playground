import base64
import importlib.util
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
from openai import APIConnectionError, APITimeoutError, BadRequestError, NotFoundError, OpenAIError

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
SESSION = "session-0001"   # 화면이 만드는 대화 식별자 모양 (영문·숫자·- 8~64자)


def completion(data):
    """vLLM(chat.completions) 응답처럼 JSON 문자열을 담은 가짜 응답"""
    content = data if isinstance(data, str) else json.dumps(data, ensure_ascii=False)
    return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=content))])


def route(intent):
    return completion({"intent": intent})


def answer(text):
    return completion({"answer": text})


def too_long():
    request = httpx.Request("POST", "http://vllm/v1/chat/completions")
    return BadRequestError("maximum context length is 2048", response=httpx.Response(400, request=request), body=None)


class CafeToolTests(unittest.TestCase):
    def setUp(self):
        with patch.object(sys, "path", [str(ROOT), *sys.path]):
            import cafe_tools
        self.tools = cafe_tools

    def test_search_menu_filters_by_price_and_temperature(self):
        names = lambda result: [m["name"] for m in result["menus"]]
        self.assertEqual(names(self.tools.search_menu()), ["아메리카노", "말차라떼", "딸기라떼"])
        self.assertEqual(names(self.tools.search_menu(max_price=5000)), ["아메리카노", "말차라떼"])
        self.assertEqual(names(self.tools.search_menu(temperature="HOT")), ["아메리카노", "말차라떼"])
        self.assertEqual(names(self.tools.search_menu(new_only=True)), ["딸기라떼"])
        self.assertEqual(names(self.tools.search_menu(names=["말차라떼"])), ["말차라떼"])

    def test_caffeine_free_does_not_treat_unknown_as_safe(self):
        result = self.tools.search_menu(caffeine_free=True)
        self.assertEqual(result["menus"], [])
        self.assertEqual([m["name"] for m in result["unconfirmed_caffeine"]], ["딸기라떼"])

    def test_notes_are_optional_to_save_context(self):
        self.assertNotIn("notes", self.tools.search_menu())
        self.assertTrue(self.tools.search_menu(include_notes=True)["notes"])
        self.assertNotIn("recommendation", self.tools.search_menu()["menus"][0])

    def test_calculate_order_sums_prices_in_code(self):
        result = self.tools.calculate_order([
            {"name": "아메리카노", "quantity": 2}, {"name": "딸기 라떼", "quantity": 1}])
        self.assertEqual(result["total"], 3500 * 2 + 5500)
        self.assertEqual(result["unknown"], [])

    def test_calculate_order_reports_unknown_and_ambiguous_names(self):
        result = self.tools.calculate_order([
            {"name": "케이크", "quantity": 1}, {"name": "라떼", "quantity": 1}, {"name": "말차라떼", "quantity": 0}])
        self.assertEqual(result["unknown"], ["케이크", "라떼"])
        self.assertEqual(result["total"], 5000)  # 수량 0은 1로 보정

    def test_extract_filters_reads_price_temperature_and_keywords(self):
        f = self.tools.extract_filters
        self.assertEqual(f("5천 원 이하로 마실 수 있는 메뉴를 추천해 줘"), {"max_price": 5000})
        self.assertEqual(f("5000원 이하 메뉴"), {"max_price": 5000})
        self.assertEqual(f("만원 이하로 뭐 있어요"), {"max_price": 10000})
        self.assertEqual(f("1,500원 이하"), {"max_price": 1500})
        self.assertEqual(f("따뜻한 커피 말고 추천해줘"), {"temperature": "HOT", "coffee_free": True})
        self.assertEqual(f("카페인 없는 신메뉴 있어?"), {"caffeine_free": True, "new_only": True})
        self.assertEqual(f("시원하고 따뜻한 거"), {})  # 서로 모순이면 조건으로 쓰지 않는다
        self.assertEqual(f("대표 메뉴가 뭐야"), {"signature_only": True})
        self.assertEqual(f("안녕하세요"), {})

    def test_wants_order_separates_price_questions_from_order_requests(self):
        w = self.tools.wants_order
        for message in ["아메리카노 두 잔이면 얼마야?", "딸기라떼 한 잔 가격 알려줘", "주문하면 합계가 어떻게 돼?",
                        "아메리카노 두 잔 주문하면 얼마예요", "아메리카노 두 잔 계산해 줘",
                        "포장 주문은 몇 시까지 가능해?", "주문 변경은 어떻게 해?"]:
            self.assertFalse(w(message), message)
        for message in ["아메리카노 두 잔 주세요", "딸기라떼 한 잔 주문할게요", "말차라떼 하나 시킬게", "아메리카노 포장해 주세요"]:
            self.assertTrue(w(message), message)

    def test_extract_order_items_reads_names_and_quantities_in_order(self):
        e = self.tools.extract_order_items
        self.assertEqual(e("아메리카노 두 잔이랑 딸기 라떼 한 잔이면 얼마야?"),
                         [{"name": "아메리카노", "quantity": 2}, {"name": "딸기라떼", "quantity": 1}])
        self.assertEqual(e("딸기라떼 1잔하고 말차라떼를 3잔"),
                         [{"name": "말차라떼", "quantity": 3}, {"name": "딸기라떼", "quantity": 1}][::-1])
        self.assertEqual(e("아메리카노 주세요"), [{"name": "아메리카노", "quantity": 1}])
        self.assertEqual(e("뭐 있어요?"), [])


class StaffServerTests(unittest.TestCase):
    def setUp(self):
        with patch.object(sys, "path", [str(ROOT), *sys.path]):
            import mcp_staff_server
        self.server = mcp_staff_server

    def test_escapes_slack_control_characters(self):
        self.assertEqual(self.server.escape_slack("<!channel> a&b"), "&lt;!channel&gt; a&amp;b")

    def test_requires_webhook_setting(self):
        with patch.dict("os.environ", {}, clear=False):
            import os
            os.environ.pop("SLACK_WEBHOOK_URL", None)
            with self.assertRaises(RuntimeError):
                self.server.call_staff("예약", "예약해 줘")

    def test_notify_order_posts_items_and_total_to_slack(self):
        with patch.dict("os.environ", {"SLACK_WEBHOOK_URL": "https://hooks.example.com/services/X"}):
            with patch.object(self.server.httpx, "post") as post:
                self.assertIn("전달", self.server.notify_order("아메리카노 2잔 <!here>", 7000))
        sent = post.call_args.kwargs["json"]["text"]
        self.assertIn("주문 접수", sent)
        self.assertIn("아메리카노 2잔 &lt;!here&gt;", sent)
        self.assertIn("합계 7,000원", sent)

    def test_posts_escaped_text_and_hides_webhook_url_on_failure(self):
        url = "https://hooks.example.com/services/SECRET"
        with patch.dict("os.environ", {"SLACK_WEBHOOK_URL": url}):
            with patch.object(self.server.httpx, "post") as post:
                self.assertIn("보냈", self.server.call_staff("예약", "<!channel> 도와주세요"))
            sent = post.call_args.kwargs["json"]["text"]
            self.assertIn("&lt;!channel&gt;", sent)
            self.assertNotIn("<!channel>", sent)
            with patch.object(self.server.httpx, "post", side_effect=httpx.ConnectError(f"cannot reach {url}")):
                with self.assertRaises(RuntimeError) as caught:
                    self.server.call_staff("예약", "도와주세요")
            self.assertNotIn("SECRET", str(caught.exception))


class CafeTests(unittest.TestCase):
    def setUp(self):
        # 실제 client 모듈을 불러오지 않아 환경 파일과 외부 API에 접근하지 않는다.
        self.openai = MagicMock()
        self.llm = MagicMock()
        source = ROOT / "routers" / "cafe.py"
        spec = importlib.util.spec_from_file_location("cafe_under_test", source)
        cafe = importlib.util.module_from_spec(spec)
        fake_client = SimpleNamespace(client=self.openai, llm=self.llm, LLM_MODEL="test-model")
        with patch.dict(sys.modules, {"client": fake_client}), patch.object(sys, "path", [str(ROOT), *sys.path]):
            spec.loader.exec_module(cafe)
        self.cafe = cafe
        app = FastAPI()
        app.include_router(cafe.router)
        self.http = TestClient(app)
        self.addCleanup(self.http.close)
        self.openai.audio.transcriptions.create.return_value = SimpleNamespace(text="안녕하세요")
        self.llm.chat.completions.create.side_effect = [route("greeting"), answer("반갑습니다")]
        self.audio = MagicMock()
        self.audio.iter_bytes.side_effect = lambda: iter([b"ID3\x00", b"\xffaudio"])
        self.stream = self.openai.audio.speech.with_streaming_response.create.return_value
        self.stream.__enter__.return_value = self.audio
        self.staff = AsyncMock()
        patcher = patch.object(cafe, "call_staff_mcp", self.staff)
        patcher.start()
        self.addCleanup(patcher.stop)

    def parse_events(self, response):
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.headers["content-type"].startswith("text/event-stream"))
        self.assertTrue(response.text.endswith("\n\n"))
        events = []
        for frame in response.text[:-2].split("\n\n"):
            self.assertTrue(frame.startswith("data: "))
            self.assertEqual(len(frame.splitlines()), 1)
            events.append(json.loads(frame[6:]))
        return events

    def llm_calls(self):
        return [call.kwargs for call in self.llm.chat.completions.create.call_args_list]

    def types(self, events):
        return [e["type"] for e in events]

    def chat(self, message, session=SESSION):
        # 화면처럼 대화 식별자(session_id)를 같이 보낸다. 식별자가 없으면 서버는 대화 기록을 쓰지 않는다.
        return self.parse_events(self.http.post("/cafe/chat", json={"message": message, "session_id": session}))

    # ----- 흐름 -----
    def test_free_form_question_classifies_then_answers_in_json_and_streams_audio(self):
        self.llm.chat.completions.create.side_effect = [route("menu_info"), answer("아메리카노는 3,500원이에요")]
        events = self.chat("  아메리카노 설명해 줘  ")
        self.assertEqual(self.types(events), ["answer", "debug", "audio", "audio", "done"])
        self.assertEqual(events[0], {"type": "answer", "intent": "menu_info", "text": "아메리카노는 3,500원이에요🙏",
                                     "suggestions": self.cafe.SUGGESTIONS["menu_info"]})
        self.assertEqual(b"".join(base64.b64decode(e["data"]) for e in events[2:4]), b"ID3\x00\xffaudio")
        self.openai.audio.transcriptions.create.assert_not_called()
        router_call, answer_call = self.llm_calls()
        for call in (router_call, answer_call):
            self.assertEqual(call["model"], "test-model")
            self.assertEqual(call["response_format"]["type"], "json_schema")
            self.assertEqual(call["messages"][-1], {"role": "user", "content": "아메리카노 설명해 줘"})
            self.assertIn("max_tokens", call)
        self.assertEqual(router_call["response_format"]["json_schema"]["name"], "cafe_route")
        self.assertEqual(router_call["temperature"], 0)
        self.assertEqual(answer_call["response_format"]["json_schema"]["name"], "cafe_answer")

    def test_debug_event_reports_decision_tool_and_timings(self):
        self.llm.chat.completions.create.side_effect = [route("recommend")]
        debug = self.chat("5천 원 이하 추천")[1]
        self.assertEqual((debug["type"], debug["intent"], debug["tool"], debug["route_source"], debug["guard"]),
                         ("debug", "recommend", "search_menu", "llm", None))
        self.assertEqual(debug["filters"], {"max_price": 5000})
        self.assertEqual(debug["model"], "test-model")
        self.assertTrue({"classify", "tool"} <= set(debug["ms"]))
        self.assertNotIn("stt", debug["ms"])

    def test_persona_rules_and_store_info_reach_the_answer_prompt(self):
        info_path = ROOT / "docs" / "cafe_info.md"
        original_read = Path.read_text

        def updated_info(path, *args, **kwargs):
            if path == info_path:
                return "# 모찌 카페\n## 매장 안내\n- 전화번호: 02-0000-0000\n## 답변 기준 - 중요\n- 모든 말 끝에 🙏를 붙입니다."
            return original_read(path, *args, **kwargs)

        self.llm.chat.completions.create.side_effect = [route("store_info"), answer("02-0000-0000")]
        with patch.object(Path, "read_text", updated_info):
            self.chat("전화번호 알려줘")
        system = self.llm_calls()[1]["messages"][0]["content"]
        self.assertIn("<cafe_info>", system)
        self.assertIn("02-0000-0000", system)
        self.assertIn("- 모든 말 끝에 🙏를 붙입니다.", system)
        self.assertNotIn("<메뉴 조회 결과>", system)

    def test_cafe_info_is_split_into_store_info_and_answer_rules(self):
        info, rules = self.cafe.load_cafe_info()
        self.assertIn("02-1234-9999", info)
        self.assertNotIn("모든 말 끝에", info)
        self.assertIn("모든 말 끝에", rules)
        self.assertNotIn("02-1234-9999", rules)  # 매장 정보가 규칙 쪽에 중복으로 들어가면 안 된다
        # 작은 모델이 예시 문장을 그대로 베끼므로 cafe_info.md에는 예시 답변을 넣지 않는다.
        self.assertNotIn("초코라떼", rules)

    def test_named_menu_question_narrows_the_lookup_and_keeps_notes_for_menu_info(self):
        self.llm.chat.completions.create.side_effect = [route("menu_info"), answer("3,500원이에요")]
        self.chat("아메리카노 가격 알려줘")
        system = self.llm_calls()[1]["messages"][0]["content"]
        self.assertNotIn("<cafe_info>", system)  # 메뉴 질문에는 매장 정보를 빼서 컨텍스트를 아낀다
        self.assertIn("<메뉴 조회 결과>", system)
        self.assertIn("아메리카노 3,500원", system)
        self.assertNotIn("딸기라떼 5,500원", system)  # 다른 메뉴 줄은 조회하지 않는다
        self.assertIn("참고:", system)
        self.assertNotIn("모찌구 카페로 12", system)  # 답변 규칙 자리에 매장 정보가 섞여 들어가지 않는다

    # ----- 코드가 직접 답하는 경우 -----
    def test_recommend_by_condition_is_answered_by_code_without_answer_llm(self):
        self.llm.chat.completions.create.side_effect = [route("recommend")]
        events = self.chat("5천 원 이하 따뜻한 거 추천해 줘")
        self.assertEqual(events[0]["text"], "아메리카노 3,500원, 말차라떼 5,000원이에요.🙏")
        self.assertNotIn("order", events[0])
        self.assertEqual(self.llm.chat.completions.create.call_count, 1)

    def test_caffeine_free_answer_never_claims_unconfirmed_menu_is_safe(self):
        self.llm.chat.completions.create.side_effect = [route("menu_info")]
        text = self.chat("카페인 없는 음료 있어?")[0]["text"]
        self.assertIn("조건에 맞는 메뉴가 없어요", text)
        self.assertIn("딸기라떼은(는) 카페인 여부가 확인 안 돼요", text)
        self.assertEqual(self.llm.chat.completions.create.call_count, 1)

    def test_order_total_is_computed_and_worded_by_code_and_sent_as_order_card(self):
        self.llm.chat.completions.create.side_effect = [route("order_calc")]
        events = self.chat("아메리카노 두 잔, 딸기라떼 한 잔 얼마야?")
        self.assertEqual(events[0]["order"]["total"], 12500)
        self.assertEqual(events[0]["text"], "아메리카노 2잔 7,000원, 딸기라떼 1잔 5,500원. 합계 12,500원이에요.🙏")
        self.assertEqual(self.llm.chat.completions.create.call_count, 1)

    def test_price_question_has_no_confirm_but_order_request_does(self):
        # 가격만 물었을 때는 주문 확인 버튼을 띄우지 않고, 주문 의사를 밝혔을 때만 띄운다.
        self.llm.chat.completions.create.side_effect = [route("order_calc")]
        asked = self.chat("아메리카노 두 잔이랑 딸기라떼 한 잔이면 얼마야?")[0]["order"]
        ordered = self.chat("아메리카노 두 잔이랑 딸기라떼 한 잔 주세요")[0]["order"]  # 주문 의사는 LLM 없이 처리
        self.assertEqual((asked["confirm"], ordered["confirm"]), (False, True))
        self.assertEqual(asked["total"], ordered["total"])
        self.assertEqual(self.llm.chat.completions.create.call_count, 1)

    def test_order_request_is_routed_by_rule_without_llm(self):
        events = self.chat("아메리카노 두 잔 주문할게요")
        self.assertEqual((events[0]["intent"], events[1]["route_source"]), ("order_calc", "rule"))
        self.assertTrue(events[0]["order"]["confirm"])
        self.llm.chat.completions.create.assert_not_called()

    def test_ordering_a_drink_not_on_the_menu_never_claims_an_order_was_made(self):
        events = self.chat("캐모마일 주문할게.")
        self.assertEqual(events[0]["intent"], "order_calc")
        self.assertNotIn("order", events[0])
        self.assertIn("어떤 메뉴인지 모르겠어요", events[0]["text"])
        for name in ["아메리카노", "말차라떼", "딸기라떼"]:
            self.assertIn(name, events[0]["text"])
        self.assertNotIn("주문했", events[0]["text"])
        self.llm.chat.completions.create.assert_not_called()
        self.staff.assert_not_awaited()

    # ----- 주문 전달 (MCP → Slack) -----
    def post_order(self, items):
        return self.http.post("/cafe/order", json={"items": items})

    def test_confirmed_order_is_recalculated_and_sent_to_staff_through_mcp(self):
        send = AsyncMock()
        with patch.object(self.cafe, "send_order_mcp", send):
            response = self.http.post("/cafe/order", json={
                "items": [{"name": "아메리카노", "quantity": 2}, {"name": "딸기라떼", "quantity": 1}],
                "total": 1})  # 화면이 보낸 금액은 무시한다
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual((body["status"], body["text"]),
                         ("sent", "접수되었습니다. 확정 시 알림톡으로 발송됩니다."))
        self.assertEqual(body["order"]["total"], 12500)
        send.assert_awaited_once_with("아메리카노 2잔, 딸기라떼 1잔", 12500)

    def test_order_with_unknown_or_empty_items_is_rejected_and_not_sent(self):
        send = AsyncMock()
        with patch.object(self.cafe, "send_order_mcp", send):
            self.assertEqual(self.post_order([{"name": "캐모마일", "quantity": 1}]).status_code, 400)
            self.assertEqual(self.post_order([{"name": "아메리카노", "quantity": 1}, {"name": "케이크", "quantity": 1}]).status_code, 400)
            self.assertEqual(self.post_order([]).status_code, 400)
            too_many = [{"name": "아메리카노", "quantity": 1}] * 11
            self.assertEqual(self.post_order(too_many).status_code, 422)
        send.assert_not_awaited()

    def test_order_delivery_failure_is_reported_honestly_without_leaking_errors(self):
        send = AsyncMock(side_effect=RuntimeError("https://hooks.slack.com/services/SECRET"))
        with patch.object(self.cafe, "send_order_mcp", send):
            response = self.post_order([{"name": "아메리카노", "quantity": 1}])
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "failed")
        self.assertEqual(response.json()["text"], self.cafe.ORDER_REPLIES["failed"])
        self.assertNotIn("SECRET", response.text)

    def test_order_without_known_items_falls_back_to_menu_info(self):
        self.llm.chat.completions.create.side_effect = [route("order_calc"), answer("메뉴는 세 가지예요")]
        events = self.chat("케이크 두 개는 얼마야")  # 주문 의사가 없는 가격 질문
        self.assertEqual(events[0]["intent"], "menu_info")
        self.assertNotIn("order", events[0])

    def test_allergy_questions_never_claim_a_drink_is_safe(self):
        self.llm.chat.completions.create.side_effect = [route("menu_info")]
        events = self.chat("우유 알레르기가 있는데 말차라떼를 마셔도 돼?")
        self.assertIn("안전하다고 말할 수 없어요", events[0]["text"])
        self.assertIn("말차라떼: 말차와 우유가", events[0]["text"])
        self.assertNotIn("딸기라떼", events[0]["text"])
        self.assertEqual(events[1]["guard"], "allergy")
        self.assertEqual(self.llm.chat.completions.create.call_count, 1)

    def test_change_option_questions_do_not_invent_prices(self):
        self.llm.chat.completions.create.side_effect = [route("menu_info")]
        events = self.chat("디카페인으로 변경하면 얼마야?")
        self.assertEqual(events[0]["text"], self.cafe.OPTION_REPLY)
        self.assertEqual(events[1]["guard"], "option")

    def test_greeting_and_offtopic_use_fixed_replies_without_second_llm_call(self):
        for intent, expected in [("greeting", self.cafe.GREETING_REPLY), ("offtopic", self.cafe.OFFTOPIC_REPLY[0])]:
            with self.subTest(intent=intent):
                self.llm.chat.completions.create.reset_mock()
                self.llm.chat.completions.create.side_effect = [route(intent)]
                events = self.chat("안녕하세요")
                self.assertEqual(events[0]["text"], expected)
                self.assertEqual(self.llm.chat.completions.create.call_count, 1)

    # ----- 직원 호출 (MCP) -----
    def test_reservation_is_received_through_mcp_with_the_receipt_message(self):
        self.llm.chat.completions.create.side_effect = [route("staff_needed")]
        events = self.chat("내일 2시로 예약해 줘")
        self.assertEqual((events[0]["intent"], events[0]["staff"]), ("staff_needed", "called"))
        self.assertEqual(events[0]["text"], "접수되었습니다. 확정 시 알림톡으로 발송됩니다.")
        self.assertEqual(self.llm.chat.completions.create.call_count, 1)
        self.staff.assert_awaited_once_with("내일 2시로 예약해 줘", "예약 요청")  # 슬랙에서 예약임을 알 수 있다
        self.assertEqual(events[1]["tool"], "call_staff")

    def test_plain_staff_call_still_says_the_request_was_processed(self):
        events = self.chat("직원 불러줘")
        self.assertEqual(events[0]["text"], "요청이 처리되었습니다🙏")
        self.staff.assert_awaited_once_with("직원 불러줘", self.cafe.STAFF_REASON)

    def test_reservation_cooldown_and_failure_messages(self):
        self.llm.chat.completions.create.side_effect = [route("staff_needed")] * 3
        first, second = self.chat("예약해 줘")[0], self.chat("예약해 줘")[0]
        self.assertEqual(first["text"], "접수되었습니다. 확정 시 알림톡으로 발송됩니다.")
        self.assertEqual(second["text"], "이미 접수되었습니다. 확정 시 알림톡으로 발송됩니다.")
        self.cafe.last_staff_call = None
        self.staff.side_effect = RuntimeError("down")
        failed = self.chat("예약해 줘")[0]
        self.assertEqual((failed["staff"], failed["text"]), ("failed", self.cafe.RESERVATION_REPLIES["failed"]))
        self.assertNotIn("접수되었습니다", failed["text"])  # 실패했는데 접수됐다고 하면 안 된다

    def test_explicit_and_realtime_requests_are_routed_to_staff_by_rule_without_llm(self):
        for message in ["직원 불러줘", "지금 네 명이 앉을 자리가 있어?", "딸기라떼 재고 있어요?"]:
            with self.subTest(message=message):
                self.cafe.last_staff_call = None
                events = self.chat(message)
                self.assertEqual(events[0]["staff"], "called")
                self.assertEqual(events[1]["route_source"], "rule")
        self.llm.chat.completions.create.assert_not_called()

    def test_staff_calls_have_a_cooldown_and_failures_are_reported_honestly(self):
        self.llm.chat.completions.create.side_effect = [route("staff_needed")] * 3
        first, second = self.chat("환불해 줘")[0], self.chat("환불해 줘")[0]
        self.assertEqual((first["staff"], second["staff"]), ("called", "cooldown"))
        self.assertEqual(self.staff.await_count, 1)
        self.cafe.last_staff_call = None
        self.staff.side_effect = RuntimeError("SLACK_WEBHOOK_URL이 설정되지 않았습니다.")
        failed = self.chat("환불해 줘")[0]
        self.assertEqual(failed["staff"], "failed")
        self.assertEqual(failed["text"], self.cafe.STAFF_REPLIES["failed"])
        self.assertNotIn("SLACK", failed["text"])
        self.assertIsNone(self.cafe.last_staff_call)  # 실패는 쿨다운으로 치지 않는다

    # ----- 분류 보호 -----
    def test_broken_router_output_falls_back_to_menu_info(self):
        self.llm.chat.completions.create.side_effect = [completion("not json"), answer("메뉴를 안내해요")]
        events = self.chat("음...")
        self.assertEqual((events[0]["intent"], events[1]["route_source"]), ("menu_info", "fallback"))

    def test_clean_route_validates_intent_and_extracts_values_from_the_sentence(self):
        clean = self.cafe.clean_route
        self.assertEqual(clean({"intent": "hack"}, "5천 원 이하"),
                         {"intent": "menu_info", "filters": {"max_price": 5000}, "order_items": [], "names": []})
        self.assertEqual(clean({"intent": "order_calc"}, "아메리카노 2잔")["order_items"],
                         [{"name": "아메리카노", "quantity": 2}])
        self.assertEqual(clean({"intent": "store_info"}, "5천 원 이하 아메리카노"),
                         {"intent": "store_info", "filters": {}, "order_items": [], "names": []})
        self.assertEqual(clean(None, "안녕")["intent"], "menu_info")

    def test_router_schema_asks_only_for_the_intent(self):
        self.assertEqual(list(self.cafe.ROUTER_SCHEMA["properties"]), ["intent"])

    # ----- 오류 처리 -----
    def test_context_overflow_retries_once_with_a_shorter_prompt(self):
        self.cafe.sessions.add(SESSION, [{"role": "user", "content": "이전 질문"}, {"role": "assistant", "content": "이전 답변"}])
        self.llm.chat.completions.create.side_effect = [route("menu_info"), too_long(), answer("짧게 답해요")]
        events = self.chat("딸기라떼 알려줘")
        self.assertEqual(events[0]["text"], "짧게 답해요🙏")
        self.assertTrue(events[1]["tight_retry"])
        first, retry = self.llm_calls()[1:]
        self.assertEqual(len(first["messages"]), 1 + 3)
        self.assertEqual(retry["messages"][1:], [{"role": "user", "content": "딸기라떼 알려줘"}])
        self.assertIn("참고:", first["messages"][0]["content"])
        self.assertNotIn("참고:", retry["messages"][0]["content"])

    def test_answer_format_failure_returns_502_without_tts_or_history(self):
        self.llm.chat.completions.create.side_effect = [route("menu_info"), completion("oops"), answer("  ")]
        response = self.http.post("/cafe/chat", json={"message": "메뉴 알려줘", "session_id": SESSION})
        self.assertEqual(response.status_code, 502)
        self.openai.audio.speech.with_streaming_response.create.assert_not_called()
        self.assertEqual(self.cafe.sessions.get(SESSION), [])

    def test_vllm_down_returns_503_without_leaking_error_or_history(self):
        self.llm.chat.completions.create.side_effect = OpenAIError("private connection detail")
        response = self.http.post("/cafe/chat", json={"message": "안녕하세요", "session_id": SESSION})
        self.assertEqual(response.status_code, 503)
        self.assertNotIn("private connection detail", response.text)
        self.assertEqual(self.cafe.sessions.get(SESSION), [])
        self.openai.audio.speech.with_streaming_response.create.assert_not_called()

    def test_vllm_error_messages_tell_connection_failure_from_a_rejecting_server(self):
        request = httpx.Request("POST", "http://127.0.0.1:8001/v1/chat/completions")
        cases = {
            "connection": (APIConnectionError(request=request), ["연결하지 못했습니다", "VLLM_BASE_URL"], ["404", "제한 시간"]),
            # 시간 초과(서버가 바쁨)는 연결 실패와 원인이 달라 주소를 의심하지 않도록 따로 안내한다
            "timeout": (APITimeoutError(request=request), ["제한 시간", "VLLM_TIMEOUT"], ["연결하지 못했습니다", "VLLM_BASE_URL"]),
            # 다른 프로그램이 같은 포트를 쓰면 연결은 되지만 404가 온다: "연결 실패"라고 하면 원인을 못 찾는다
            "not_found": (NotFoundError("Not Found", response=httpx.Response(404, request=request), body=None),
                          ["응답했지만", "404", "VLLM_BASE_URL", "VLLM_MODEL"], ["연결하지 못했습니다"]),
        }
        for name, (error, expected, unexpected) in cases.items():
            with self.subTest(error=name):
                self.llm.chat.completions.create.side_effect = error
                response = self.http.post("/cafe/chat", json={"message": "안녕하세요"})
                self.assertEqual(response.status_code, 503)
                for text in expected:
                    self.assertIn(text, response.json()["detail"])
                for text in unexpected:
                    self.assertNotIn(text, response.json()["detail"])
                self.assertNotIn("127.0.0.1", response.text)  # 서버 주소는 화면에 보내지 않는다

    def test_menu_file_failure_does_not_guess_or_start_tts(self):
        for error in [OSError("private path"), ValueError("invalid JSON")]:
            with self.subTest(error=type(error).__name__):
                self.llm.chat.completions.create.side_effect = [route("menu_info")]
                with patch.dict(self.cafe.TOOLS, {"search_menu": MagicMock(side_effect=error)}):
                    response = self.http.post("/cafe/chat", json={"message": "메뉴 알려줘"})
                self.assertEqual(response.status_code, 503)
                self.assertNotIn(str(error), response.text)
                self.openai.audio.speech.with_streaming_response.create.assert_not_called()

    # ----- 음성 -----
    def test_voice_runs_stt_then_llm_then_tts_and_sends_recognized_text_first(self):
        stages = []

        def transcribe(**kwargs):
            stages.append("stt")
            self.assertEqual(kwargs["model"], "gpt-transcribe")
            filename, file, mime = kwargs["file"]
            self.assertEqual((filename, mime), ("voice.webm", "audio/webm"))
            self.assertEqual(file.read(), b"recorded voice")
            return SimpleNamespace(text=" 아메리카노 설명해 줘 ")

        def ask(**kwargs):
            stages.append("llm")
            return route("menu_info") if len(stages) == 2 else answer("3,500원이에요")

        self.openai.audio.transcriptions.create.side_effect = transcribe
        self.llm.chat.completions.create.side_effect = ask
        self.openai.audio.speech.with_streaming_response.create.side_effect = (
            lambda **kwargs: (stages.append("tts"), self.stream)[1])
        events = self.parse_events(self.http.post(
            "/cafe/voice", files={"file": ("voice.webm", b"recorded voice", "audio/webm")}))
        self.assertEqual(events[0], {"type": "stt", "text": "아메리카노 설명해 줘"})
        self.assertEqual(self.types(events), ["stt", "answer", "debug", "audio", "audio", "done"])
        self.assertIn("stt", events[2]["ms"])
        self.assertEqual(stages, ["stt", "llm", "llm", "tts"])

    def test_tts_input_has_no_emoji_or_markdown_symbols(self):
        self.assertEqual(self.cafe.speech_text("**3,500원**이에요🙏"), "3,500원이에요")
        self.llm.chat.completions.create.side_effect = [route("greeting")]
        self.chat("안녕")
        self.assertEqual(self.openai.audio.speech.with_streaming_response.create.call_args.kwargs["input"],
                         "어서 오세요. 주문은 카운터에서 하세요")

    def test_times_are_read_in_korean_with_pm_after_noon(self):
        read = self.cafe.speak_times
        self.assertEqual(read("포장은 19:30까지예요"), "포장은 오후 일곱시 삼십분까지예요")
        self.assertEqual(read("10:00"), "오전 열시")                  # :00이면 분은 읽지 않는다
        self.assertEqual(read("20:00"), "오후 여덟시")
        self.assertEqual(read("12:00"), "오후 열두시")                # 12시부터 오후
        self.assertEqual(read("12:05"), "오후 열두시 오분")
        self.assertEqual(read("09:15"), "오전 아홉시 십오분")
        self.assertEqual(read("11:59"), "오전 열한시 오십구분")
        self.assertEqual(read("0:30"), "오전 열두시 삼십분")
        self.assertEqual(read("24:00"), "오전 열두시")
        self.assertEqual(read("13:45"), "오후 한시 사십오분")
        self.assertEqual(read("23:21"), "오후 열한시 이십일분")

    def test_time_variants_and_ranges_are_read_naturally(self):
        read = self.cafe.speak_times
        self.assertEqual(read("매일 10:00~20:00 영업"), "매일 오전 열시부터 오후 여덟시까지 영업")
        self.assertEqual(read("오늘은 오후 20시까지"), "오늘은 오후 여덟시까지")  # 모델이 "오후 20시"라고 써도 중복 없이
        self.assertEqual(read("19시 30분에 마감"), "오후 일곱시 삼십분에 마감")
        self.assertEqual(read("오후 7시"), "오후 일곱시")
        self.assertEqual(read("오전 11시"), "오전 열한시")

    def test_non_time_numbers_are_left_alone(self):
        read = self.cafe.speak_times
        for text in ["3시간 걸려요", "아메리카노 3,500원", "전화 02-1234-9999", "25:00", "10:75", "딸기라떼 2잔 11,000원"]:
            self.assertEqual(read(text), text)

    def test_tts_receives_times_spelled_out_but_the_screen_text_is_unchanged(self):
        self.llm.chat.completions.create.side_effect = [route("store_info"), answer("포장은 19:30까지예요")]
        events = self.chat("포장 몇 시까지야?")
        self.assertEqual(events[0]["text"], "포장은 19:30까지예요🙏")
        spoken = self.openai.audio.speech.with_streaming_response.create.call_args.kwargs["input"]
        self.assertEqual(spoken, "포장은 오후 일곱시 삼십분까지예요")

    def test_tts_failure_sends_safe_error_without_done(self):
        def broken_chunks():
            yield b"ID3"
            raise OpenAIError("private upstream error")

        self.audio.iter_bytes.side_effect = broken_chunks
        events = self.chat("안녕하세요")
        self.assertEqual(self.types(events), ["answer", "debug", "audio", "error"])
        self.assertNotIn("private upstream error", json.dumps(events, ensure_ascii=False))
        self.stream.__exit__.assert_called_once()

    def test_empty_transcription_stops_before_llm_and_tts(self):
        self.openai.audio.transcriptions.create.return_value = SimpleNamespace(text="  ")
        response = self.http.post("/cafe/voice", files={"file": ("voice.webm", b"silence", "audio/webm")})
        self.assertEqual(response.status_code, 422)
        self.llm.chat.completions.create.assert_not_called()
        self.openai.audio.speech.with_streaming_response.create.assert_not_called()

    def test_blank_text_does_not_call_llm(self):
        response = self.http.post("/cafe/chat", json={"message": "  "})
        self.assertEqual(response.status_code, 400)
        self.llm.chat.completions.create.assert_not_called()

    # ----- 공개 운영 보호 -----
    def test_chat_is_rate_limited_per_client_with_retry_after(self):
        limit = int(__import__("os").getenv("RATE_CHAT_PER_MIN", "20"))
        self.llm.chat.completions.create.side_effect = [route("greeting")] * (limit + 1)
        statuses = [self.http.post("/cafe/chat", json={"message": "안녕"}).status_code for _ in range(limit + 1)]
        self.assertEqual(statuses[:limit], [200] * limit)
        blocked = self.http.post("/cafe/chat", json={"message": "안녕"})
        self.assertEqual(statuses[-1], 429)
        self.assertEqual(blocked.status_code, 429)
        self.assertIn("다시 시도", blocked.json()["detail"])
        self.assertGreaterEqual(int(blocked.headers["retry-after"]), 1)

    def test_order_endpoint_is_rate_limited_to_protect_the_slack_channel(self):
        send = AsyncMock()
        item = [{"name": "아메리카노", "quantity": 1}]
        with patch.object(self.cafe, "send_order_mcp", send):
            statuses = [self.post_order(item).status_code for _ in range(7)]
        self.assertEqual(statuses, [200] * 5 + [429, 429])
        self.assertEqual(send.await_count, 5)   # 막힌 요청은 슬랙까지 가지 않는다

    def test_blocked_requests_never_reach_openai_or_vllm(self):
        allowed = int(__import__("os").getenv("RATE_VOICE_PER_MIN", "8"))
        self.llm.chat.completions.create.side_effect = [route("greeting")] * allowed
        for _ in range(allowed):
            self.http.post("/cafe/voice", files={"file": ("v.webm", b"x", "audio/webm")})
        self.openai.audio.transcriptions.create.reset_mock()
        self.llm.chat.completions.create.reset_mock()
        response = self.http.post("/cafe/voice", files={"file": ("v.webm", b"x", "audio/webm")})
        self.assertEqual(response.status_code, 429)
        self.openai.audio.transcriptions.create.assert_not_called()   # 음성 인식 요금이 나가지 않는다
        self.llm.chat.completions.create.assert_not_called()

    def test_voice_rejects_non_audio_and_oversized_files_before_calling_stt(self):
        wrong_type = self.http.post("/cafe/voice", files={"file": ("a.txt", b"hello", "text/plain")})
        too_big = self.http.post("/cafe/voice", files={
            "file": ("v.webm", b"0" * (self.cafe.MAX_AUDIO_BYTES + 1), "audio/webm")})
        self.assertEqual((wrong_type.status_code, too_big.status_code), (415, 413))
        self.openai.audio.transcriptions.create.assert_not_called()

    def test_voice_uses_the_same_per_visitor_history(self):
        self.openai.audio.transcriptions.create.return_value = SimpleNamespace(text="아메리카노 설명해 줘")
        self.llm.chat.completions.create.side_effect = [route("menu_info"), answer("커피예요")]
        self.parse_events(self.http.post("/cafe/voice", data={"session_id": SESSION},
                                         files={"file": ("v.webm", b"x", "audio/webm")}))
        self.assertEqual(len(self.cafe.sessions.get(SESSION)), 2)

    def test_overlong_messages_are_rejected(self):
        response = self.http.post("/cafe/chat", json={"message": "가" * (self.cafe.MAX_MESSAGE_CHARS + 1)})
        self.assertEqual(response.status_code, 422)
        self.llm.chat.completions.create.assert_not_called()

    def test_sse_response_asks_proxies_not_to_buffer(self):
        response = self.http.post("/cafe/chat", json={"message": "안녕하세요"})
        self.assertEqual(response.headers["x-accel-buffering"], "no")
        self.assertEqual(response.headers["cache-control"], "no-cache")

    # ----- 대화 기록 -----
    def test_history_is_kept_only_after_success_and_sent_to_next_request(self):
        self.llm.chat.completions.create.side_effect = [
            route("menu_info"), answer("부드러운 커피예요"), route("menu_info"), answer("3,500원이에요")]
        self.chat("아메리카노 설명해 줘")
        self.chat("그건 얼마야?")
        expected = [
            {"role": "user", "content": "아메리카노 설명해 줘"},
            {"role": "assistant", "content": "부드러운 커피예요🙏"},
            {"role": "user", "content": "그건 얼마야?"},
        ]
        calls = self.llm_calls()
        self.assertEqual(calls[2]["messages"][1:], expected)
        self.assertEqual(calls[3]["messages"][1:], expected)
        self.assertEqual(self.cafe.sessions.get(SESSION), expected + [{"role": "assistant", "content": "3,500원이에요🙏"}])

    def test_each_visitor_has_a_separate_history(self):
        # 공개하면 여러 손님이 쓰므로, A 손님의 말이 B 손님의 LLM 입력에 들어가면 안 된다.
        self.llm.chat.completions.create.side_effect = [
            route("menu_info"), answer("A에게 하는 답"), route("menu_info"), answer("B에게 하는 답")]
        self.chat("A의 비밀 질문 아메리카노", session="visitor-aaaa")
        self.chat("B의 질문 딸기라떼", session="visitor-bbbb")
        calls = self.llm_calls()
        for call in calls[2:]:
            self.assertNotIn("A의 비밀 질문", json.dumps(call["messages"], ensure_ascii=False))
        self.assertEqual([m["content"] for m in self.cafe.sessions.get("visitor-bbbb")][0], "B의 질문 딸기라떼")
        self.assertEqual(len(self.cafe.sessions.get("visitor-aaaa")), 2)

    def test_requests_without_a_valid_session_id_are_stateless(self):
        self.llm.chat.completions.create.side_effect = [route("menu_info"), answer("답1"), route("menu_info"), answer("답2")]
        self.http.post("/cafe/chat", json={"message": "아메리카노 설명해 줘"})              # 식별자 없음
        self.http.post("/cafe/chat", json={"message": "딸기라떼 설명해 줘", "session_id": "x"})  # 모양이 이상함
        for call in self.llm_calls()[2:]:
            self.assertEqual([m["role"] for m in call["messages"][1:]], ["user"])  # 이전 대화가 따라오지 않는다

    def test_history_sent_to_llm_is_limited_per_stage(self):
        self.cafe.sessions.add(SESSION, [{"role": "user" if i % 2 == 0 else "assistant", "content": str(i)} for i in range(30)])
        self.llm.chat.completions.create.side_effect = [route("menu_info"), answer("안내해요")]
        self.chat("메뉴 알려줘")
        router_call, answer_call = self.llm_calls()
        self.assertEqual(len(router_call["messages"]), 1 + self.cafe.ROUTER_HISTORY)
        self.assertEqual(len(answer_call["messages"]), 1 + self.cafe.ANSWER_HISTORY)


class EmptyEnvTests(unittest.TestCase):
    """.env.example을 그대로 복사해 값을 비워 둬도 기본값으로 시작해야 한다."""

    def test_blank_settings_fall_back_to_defaults(self):
        blanks = {"VLLM_BASE_URL": "", "VLLM_MODEL": "", "VLLM_TIMEOUT": "", "VLLM_API_KEY": "", "APP_ENV": "",
                  "RATE_CHAT_PER_MIN": "", "RATE_VOICE_PER_MIN": "", "RATE_ORDER_PER_MIN": "",
                  "RATE_PAID_PER_HOUR": "", "RATE_SLACK_PER_HOUR": ""}
        client_spec = importlib.util.spec_from_file_location("client_under_test", ROOT / "client.py")
        client_module = importlib.util.module_from_spec(client_spec)
        with patch.dict("os.environ", {**blanks, "OPENAI_API_KEY": "test-key"}), \
                patch("dotenv.load_dotenv", lambda *args, **kwargs: False):   # 실제 .env를 읽지 않는다
            client_spec.loader.exec_module(client_module)
            self.assertEqual(str(client_module.llm.base_url), "http://localhost:8001/v1/")
            self.assertEqual(client_module.LLM_MODEL, "LGAI-EXAONE/EXAONE-4.0-1.2B")
            self.assertEqual(client_module.llm.timeout, 30.0)
            cafe_spec = importlib.util.spec_from_file_location("cafe_blank_env", ROOT / "routers" / "cafe.py")
            cafe = importlib.util.module_from_spec(cafe_spec)
            fake = SimpleNamespace(client=MagicMock(), llm=MagicMock(), LLM_MODEL="x")
            with patch.dict(sys.modules, {"client": fake}), patch.object(sys, "path", [str(ROOT), *sys.path]):
                cafe_spec.loader.exec_module(cafe)   # int("")로 시작이 실패하면 여기서 오류가 난다


class GuardTests(unittest.TestCase):
    def setUp(self):
        with patch.object(sys, "path", [str(ROOT), *sys.path]):
            import guard
        self.guard = guard

    def test_session_store_keeps_visitors_apart_and_ignores_bad_ids(self):
        store = self.guard.SessionStore()
        store.add("visitor-aaaa", [{"role": "user", "content": "a"}])
        store.add("visitor-bbbb", [{"role": "user", "content": "b"}])
        self.assertEqual(store.get("visitor-aaaa"), [{"role": "user", "content": "a"}])
        for bad in [None, "", "short", "has space here", "x" * 65, "한글세션식별자입니다", 123]:
            store.add(bad, [{"role": "user", "content": "hack"}])
            self.assertEqual(store.get(bad), [])

    def test_session_store_returns_copies_trims_and_evicts_oldest(self):
        store = self.guard.SessionStore(max_sessions=2, max_messages=3)
        store.add("visitor-0001", [{"role": "user", "content": str(i)} for i in range(5)])
        history = store.get("visitor-0001")
        self.assertEqual([m["content"] for m in history], ["2", "3", "4"])   # 최근 3개만
        history.clear()                                                        # 복사본이라 원본은 안전
        self.assertEqual(len(store.get("visitor-0001")), 3)
        store.add("visitor-0002", [{"role": "user", "content": "x"}])
        store.add("visitor-0003", [{"role": "user", "content": "y"}])          # 한도 초과: 가장 오래 안 쓴 것부터 삭제
        self.assertEqual((store.get("visitor-0001"), len(store.get("visitor-0003"))), ([], 1))

    def test_session_store_expires_idle_visitors(self):
        store = self.guard.SessionStore(ttl_seconds=10)
        store.add("visitor-0001", [{"role": "user", "content": "a"}])
        real = self.guard.time.monotonic
        with patch.object(self.guard.time, "monotonic", return_value=real() + 11):
            self.assertEqual(store.get("visitor-0001"), [])

    def test_rate_limiter_is_a_sliding_window_per_key(self):
        limiter = self.guard.RateLimiter()
        self.assertEqual([limiter.check("a", 2, 60) for _ in range(2)], [0, 0])
        self.assertGreaterEqual(limiter.check("a", 2, 60), 1)       # 3번째는 막힘 (남은 초를 돌려줌)
        self.assertEqual(limiter.check("b", 2, 60), 0)              # 다른 손님은 영향 없음
        real = self.guard.time.monotonic
        with patch.object(self.guard.time, "monotonic", return_value=real() + 61):
            self.assertEqual(limiter.check("a", 2, 60), 0)          # 시간이 지나면 다시 허용

    def test_global_cap_blocks_everyone_even_from_different_clients(self):
        from fastapi import HTTPException
        from starlette.requests import Request
        limiter = self.guard.RateLimiter()
        check = self.guard.make_limit(limiter, "chat", 100, 60, "paid", 3)

        def request(ip):
            return Request({"type": "http", "headers": [], "client": (ip, 1000)})

        for n in range(3):
            check(request(f"10.0.0.{n}"))
        with self.assertRaises(HTTPException) as caught:
            check(request("10.0.0.99"))
        self.assertEqual(caught.exception.status_code, 429)
        self.assertIn("사용량이 많아", caught.exception.detail)

    def test_client_ip_trusts_the_cloudflare_header_only_from_the_local_tunnel(self):
        from starlette.requests import Request

        def request(host, header=None):
            headers = [(b"cf-connecting-ip", header.encode())] if header else []
            return Request({"type": "http", "headers": headers, "client": (host, 1000)})

        self.assertEqual(self.guard.client_ip(request("127.0.0.1", "203.0.113.7")), "203.0.113.7")   # 터널 뒤: 진짜 손님 IP
        self.assertEqual(self.guard.client_ip(request("8.8.8.8", "203.0.113.7")), "8.8.8.8")        # 바깥에서 직접: 헤더 위조 무시
        self.assertEqual(self.guard.client_ip(request("127.0.0.1")), "127.0.0.1")


class ProductionAppTests(unittest.TestCase):
    """main.py를 운영 모드(APP_ENV=production)로 불러 공개 설정을 확인한다."""

    def load_main(self, env):
        fake_client = SimpleNamespace(client=MagicMock(), llm=MagicMock(), LLM_MODEL="test-model")
        spec = importlib.util.spec_from_file_location("main_under_test", ROOT / "main.py")
        main = importlib.util.module_from_spec(spec)
        modules = {"client": fake_client}
        for name in [n for n in sys.modules if n == "routers" or n.startswith("routers.")]:
            modules[name] = None   # 이전 테스트가 만든 모듈을 가져오지 않고 새로 불러온다
        with patch.dict(sys.modules, modules), patch.dict("os.environ", env), patch.object(sys, "path", [str(ROOT), *sys.path]):
            for name in [n for n in modules if n != "client"]:
                sys.modules.pop(name, None)
            spec.loader.exec_module(main)
        return main

    def test_production_hides_api_docs_but_keeps_health_and_page(self):
        main = self.load_main({"APP_ENV": "production"})
        http = TestClient(main.app)
        self.addCleanup(http.close)
        for path in ["/docs", "/redoc", "/openapi.json"]:
            self.assertEqual(http.get(path).status_code, 404, path)
        self.assertEqual(http.get("/healthz").json(), {"ok": True})
        page = http.get("/")
        self.assertEqual(page.status_code, 200)
        self.assertEqual(page.headers["cache-control"], "no-cache")

    def test_development_keeps_api_docs(self):
        main = self.load_main({"APP_ENV": "development"})
        http = TestClient(main.app)
        self.addCleanup(http.close)
        self.assertEqual(http.get("/docs").status_code, 200)

    def test_oversized_requests_are_rejected_before_reading_the_body(self):
        main = self.load_main({"APP_ENV": "production"})
        http = TestClient(main.app)
        self.addCleanup(http.close)
        response = http.post("/cafe/voice", content=b"0" * (main.MAX_BODY_BYTES + 1),
                             headers={"content-type": "application/octet-stream"})
        self.assertEqual(response.status_code, 413)


if __name__ == "__main__":
    unittest.main()
