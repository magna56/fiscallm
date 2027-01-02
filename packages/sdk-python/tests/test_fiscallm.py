import asyncio
import json
import os
import sys
import unittest
from types import SimpleNamespace as NS

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))

from fiscallm import CheckLimit, CheckResult, CreditBuckets, CreditStatus, Meter  # noqa: E402


class Recorder:
    """Stands in for the HTTP POST: records batches, returns queued statuses."""

    def __init__(self, *statuses):
        self.statuses = list(statuses)
        self.calls = []

    def __call__(self, url, headers, body):
        data = json.loads(body)
        self.calls.append((url, headers, data.get("events", data.get("jobs"))))
        status = self.statuses.pop(0) if self.statuses else 202
        if isinstance(status, Exception):
            raise status
        return status

    @property
    def events(self):
        return [e for _, _, batch in self.calls for e in batch]


def meter(rec, **kw):
    return Meter(api_key="k", flush_interval=60, _post=rec, **kw)


class HelpersTest(unittest.TestCase):
    def test_openai_chat_object_takes_cached_out_of_input(self):
        rec = Recorder()
        m = meter(rec)
        res = NS(model="gpt-4o-2024-08-06", usage=NS(prompt_tokens=1000, completion_tokens=200, prompt_tokens_details=NS(cached_tokens=300, cache_write_tokens=100)))
        m.track_openai(res, user_id="u1", feature="chat")
        m.flush()
        e = rec.events[0]
        self.assertEqual((e["provider"], e["model"], e["inputTokens"], e["cachedTokens"], e["cacheWriteTokens"], e["outputTokens"]), ("openai", "gpt-4o-2024-08-06", 600, 300, 100, 200))
        self.assertEqual((e["userId"], e["feature"]), ("u1", "chat"))
        self.assertEqual(len(e["id"]), 36)

    def test_openai_responses_dict(self):
        rec = Recorder()
        m = meter(rec)
        m.track_openai({"model": "gpt-5.4", "usage": {"input_tokens": 500, "input_tokens_details": {"cached_tokens": 100}, "output_tokens": 80}}, user_id="u")
        m.flush()
        self.assertEqual(rec.events[0]["inputTokens"], 400)

    def test_compatible_provider_name(self):
        rec = Recorder()
        m = meter(rec)
        m.track_openai({"model": "llama-4", "usage": {"prompt_tokens": 10, "completion_tokens": 2}}, user_id="u", provider="groq")
        m.flush()
        self.assertEqual(rec.events[0]["provider"], "groq")

    def test_anthropic_cache_fields(self):
        rec = Recorder()
        m = meter(rec)
        m.track_anthropic(NS(model="claude-opus-5-5", usage=NS(input_tokens=50, cache_creation_input_tokens=2000, cache_read_input_tokens=8000, output_tokens=400)), user_id="u")
        m.flush()
        e = rec.events[0]
        self.assertEqual((e["inputTokens"], e["cacheWriteTokens"], e["cachedTokens"], e["outputTokens"]), (50, 2000, 8000, 400))

    def test_gemini_snake_and_camel_case(self):
        rec = Recorder()
        m = meter(rec)
        sdk = NS(model_version="gemini-2.5-flash", usage_metadata=NS(prompt_token_count=1000, cached_content_token_count=600, tool_use_prompt_token_count=50, candidates_token_count=100, thoughts_token_count=300))
        rest = {"modelVersion": "gemini-2.5-flash", "usageMetadata": {"promptTokenCount": 1000, "cachedContentTokenCount": 600, "toolUsePromptTokenCount": 50, "candidatesTokenCount": 100, "thoughtsTokenCount": 300}}
        m.track_gemini(sdk, user_id="u")
        m.track_gemini(rest, user_id="u")
        m.flush()
        for e in rec.events:
            self.assertEqual((e["provider"], e["inputTokens"], e["cachedTokens"], e["outputTokens"]), ("google", 450, 600, 400))

    def test_missing_usage_is_skipped_with_one_warning(self):
        rec = Recorder()
        m = meter(rec)
        with self.assertLogs("fiscallm", "WARNING") as logs:
            m.track_openai({"model": "x"}, user_id="u")
            m.track_openai(None, user_id="u")
        m.flush()
        self.assertEqual(rec.events, [])
        self.assertEqual(len(logs.output), 1)

    def test_track_cost_and_cleanup(self):
        rec = Recorder()
        m = meter(rec)
        m.track(user_id="u", provider="fal", model="flux", cost_usd=0.04, input_tokens=-5, output_tokens=2.6)
        m.track(user_id="", provider="x", model="y")
        m.flush()
        self.assertEqual(len(rec.events), 1)
        e = rec.events[0]
        self.assertEqual((e["costUsd"], e["inputTokens"], e["outputTokens"]), (0.04, 0, 3))
        self.assertTrue(e["ts"].endswith("Z"))


ANTHROPIC_STREAM = [
    {"type": "message_start", "message": {"model": "claude-opus-5-5", "usage": {"input_tokens": 2679, "output_tokens": 3}}},
    {"type": "content_block_delta", "delta": {"text": "hi"}},
    {"type": "message_delta", "usage": {"input_tokens": 10682, "cache_read_input_tokens": 500, "output_tokens": 510}},
    {"type": "message_stop"},
]


class UnitsTest(unittest.TestCase):
    def test_units_unit_and_variant(self):
        rec = Recorder()
        m = meter(rec)
        m.track(user_id="u", provider="google", model="veo-3.1-fast-generate-preview", units=8, unit="second", variant="1080p")
        m.track(user_id="u", provider="openai", model="whisper-1", unit="minute")
        m.flush()
        self.assertEqual((rec.events[0]["units"], rec.events[0]["unit"], rec.events[0]["variant"]), (8.0, "second", "1080p"))
        self.assertNotIn("unit", rec.events[1])


class RevenueTest(unittest.TestCase):
    def test_sends_revenue_to_its_endpoint(self):
        from datetime import datetime, timezone

        rec = Recorder()
        m = meter(rec)
        m.track_revenue(id="inv_1", user_id="u", type="renewal", amount_usd=9.99, fee_pct=0.15, period_end=datetime(2026, 11, 17, tzinfo=timezone.utc))
        m.flush()
        url, _, batch = rec.calls[0]
        self.assertEqual(url, "https://fiscallm.com/api/v1/revenue")
        self.assertEqual(batch[0]["periodEnd"], "2026-11-17T00:00:00Z")
        self.assertEqual((batch[0]["amountUsd"], batch[0]["feePct"]), (9.99, 0.15))
        self.assertNotIn("netUsd", batch[0])


class JobTest(unittest.TestCase):
    def test_tags_events_and_sends_outcomes_to_the_jobs_endpoint(self):
        rec = Recorder()
        m = meter(rec)
        m.track_openai(NS(model="gpt-4o", usage=NS(prompt_tokens=3, completion_tokens=2)), user_id="u", job_id="render-1")
        m.track_job(job_id="render-1", user_id="u", status="refunded")
        m.track_job(job_id="render-2", user_id="u", status="lost")
        m.flush()
        by_url = {url: batch for url, _, batch in rec.calls}
        self.assertEqual(by_url["https://fiscallm.com/api/v1/events"][0]["jobId"], "render-1")
        jobs = by_url["https://fiscallm.com/api/v1/jobs"]
        self.assertEqual(len(jobs), 1)
        self.assertEqual((jobs[0]["jobId"], jobs[0]["status"]), ("render-1", "refunded"))


class StreamTest(unittest.TestCase):
    def test_sync_stream_passes_chunks_and_reads_cumulative_usage(self):
        rec = Recorder()
        m = meter(rec)
        seen = list(m.track_stream(iter(ANTHROPIC_STREAM), user_id="u"))
        m.flush()
        self.assertEqual(seen, ANTHROPIC_STREAM)
        e = rec.events[0]
        self.assertEqual((e["inputTokens"], e["cachedTokens"], e["outputTokens"]), (10682, 500, 510))

    def test_async_stream(self):
        rec = Recorder()
        m = meter(rec)

        async def gen():
            yield NS(object="chat.completion.chunk", model="gpt-4o-mini", choices=[NS()], usage=None)
            yield NS(object="chat.completion.chunk", model="gpt-4o-mini", choices=[], usage=NS(prompt_tokens=12, completion_tokens=3))

        async def run():
            return [c async for c in m.track_stream(gen(), user_id="u")]

        chunks = asyncio.run(run())
        m.flush()
        self.assertEqual(len(chunks), 2)
        self.assertEqual((rec.events[0]["inputTokens"], rec.events[0]["outputTokens"]), (12, 3))

    def test_openai_stream_without_usage_warns(self):
        rec = Recorder()
        m = meter(rec)
        with self.assertLogs("fiscallm", "WARNING") as logs:
            list(m.track_stream(iter([{"object": "chat.completion.chunk", "model": "m", "choices": []}]), user_id="u"))
        m.flush()
        self.assertEqual(rec.events, [])
        self.assertIn("include_usage", logs.output[0])

    def test_responses_and_gemini_streams(self):
        rec = Recorder()
        m = meter(rec)
        list(m.track_stream(iter([{"type": "response.output_text.delta"}, {"type": "response.completed", "response": {"model": "gpt-5.4", "usage": {"input_tokens": 40, "output_tokens": 9}}}]), user_id="u"))
        list(m.track_stream(iter([NS(candidates=[1], model_version="gemini-2.5-pro", usage_metadata=NS(prompt_token_count=30, candidates_token_count=1)), NS(candidates=[1], model_version="gemini-2.5-pro", usage_metadata=NS(prompt_token_count=30, candidates_token_count=90))]), user_id="u"))
        m.flush()
        self.assertEqual([(e["model"], e["outputTokens"]) for e in rec.events], [("gpt-5.4", 9), ("gemini-2.5-pro", 90)])

    def test_early_stop_still_records(self):
        rec = Recorder()
        m = meter(rec)
        for c in m.track_stream(iter(ANTHROPIC_STREAM), user_id="u"):
            if c["type"] == "content_block_delta":
                break
        m.flush()
        self.assertEqual(rec.events[0]["outputTokens"], 3)


class SendingTest(unittest.TestCase):
    def test_batches_of_100(self):
        rec = Recorder()
        m = meter(rec)
        for _ in range(250):
            m.track(user_id="u", provider="openai", model="gpt-4o", input_tokens=1)
        m.flush()
        # The thread may start sending at 100 while more are queued, so only
        # the limits are fixed: no batch over 100, every event sent once.
        sizes = [len(b) for _, _, b in rec.calls]
        self.assertLessEqual(max(sizes), 100)
        self.assertEqual(sum(sizes), 250)
        self.assertEqual(len({e["id"] for e in rec.events}), 250)
        url, headers, _ = rec.calls[0]
        self.assertEqual(url, "https://fiscallm.com/api/v1/events")
        self.assertEqual(headers["authorization"], "Bearer k")

    def test_retries_once_with_the_same_ids(self):
        rec = Recorder(OSError("down"), 202)
        m = meter(rec)
        m.track(user_id="u", provider="openai", model="gpt-4o")
        m.flush()
        self.assertEqual(len(rec.calls), 2)
        self.assertEqual(rec.calls[0][2][0]["id"], rec.calls[1][2][0]["id"])

    def test_gives_up_after_retry_and_does_not_retry_4xx(self):
        rec = Recorder(500, 503, 401)
        m = meter(rec)
        with self.assertLogs("fiscallm", "WARNING"):
            m.track(user_id="u", provider="openai", model="gpt-4o")
            m.flush()
            m.track(user_id="u", provider="openai", model="gpt-4o")
            m.flush()
        self.assertEqual(len(rec.calls), 3)

    def test_never_raises_even_if_post_raises(self):
        def boom(*_):
            raise RuntimeError("boom")

        m = Meter(api_key="k", flush_interval=60, _post=boom)
        m.track(user_id="u", provider="openai", model="gpt-4o")
        m.flush()

    def test_background_thread_sends_on_interval(self):
        rec = Recorder()
        m = Meter(api_key="k", flush_interval=0.05, _post=rec)
        m.track(user_id="u", provider="openai", model="gpt-4o")
        import time

        for _ in range(40):
            if rec.calls:
                break
            time.sleep(0.05)
        self.assertEqual(len(rec.events), 1)

    def test_no_key_is_a_no_op(self):
        rec = Recorder()
        with self.assertLogs("fiscallm", "WARNING"):
            m = Meter(api_key=None, _post=rec)
        m.track(user_id="u", provider="openai", model="gpt-4o")
        m.flush()
        self.assertEqual(rec.calls, [])


class KillSwitchTest(unittest.TestCase):
    def test_disabled_meter_sends_nothing_and_passes_streams_through(self):
        rec = Recorder()
        m = meter(rec, disabled=True)
        m.track(user_id="u1", provider="openai", model="gpt-4o", input_tokens=10, output_tokens=5)
        m.track_openai(NS(model="gpt-4o", usage=NS(prompt_tokens=5, completion_tokens=2)), user_id="u1")
        m.track_revenue(id="p1", user_id="u1", type="purchase", amount_usd=5)
        source = iter([1, 2, 3])
        self.assertIs(m.track_stream(source, user_id="u1"), source)
        m.flush()
        self.assertEqual(rec.calls, [])

    def test_environment_variable_switches_it_off_and_the_argument_wins(self):
        os.environ["FISCALLM_DISABLED"] = "1"
        try:
            rec = Recorder()
            m = meter(rec)
            m.track(user_id="u1", provider="openai", model="gpt-4o", input_tokens=1)
            m.flush()
            self.assertEqual(rec.calls, [])

            rec2 = Recorder()
            m2 = meter(rec2, disabled=False)
            m2.track(user_id="u1", provider="openai", model="gpt-4o", input_tokens=1)
            m2.flush()
            self.assertEqual(len(rec2.events), 1)
        finally:
            del os.environ["FISCALLM_DISABLED"]


class CheckTest(unittest.TestCase):
    @staticmethod
    def server(*answers):
        calls = []
        queue = list(answers)

        def post_json(url, headers, body):
            calls.append((url, headers, json.loads(body)))
            answer = queue.pop(0) if queue else (200, b'{"allow": true}')
            if isinstance(answer, Exception):
                raise answer
            return answer

        return post_json, calls

    def test_returns_the_servers_answer(self):
        post_json, calls = self.server((200, json.dumps({"allow": False, "reason": "daily AI budget reached ($6.00 of $5.00)", "spentToday": 6, "spent30d": 26}).encode()))
        m = Meter(api_key="k", flush_interval=60, _post=Recorder(), _post_json=post_json)
        r = m.check("heavy")
        self.assertEqual(r, CheckResult(allow=False, reason="daily AI budget reached ($6.00 of $5.00)", spent_today=6, spent_30d=26, source="server"))
        url, headers, body = calls[0]
        self.assertEqual(url, "https://fiscallm.com/api/v1/check")
        self.assertEqual((headers["authorization"], body), ("Bearer k", {"userId": "heavy"}))

    def test_returns_the_plan_and_what_is_left(self):
        limits = [{"period": "day", "unit": "requests", "limit": 20, "used": 18, "remaining": 2, "resetsAt": "2026-11-12T00:00:00.000Z"}, {"bad": 1}]
        post_json, calls = self.server((200, json.dumps({"allow": True, "plan": "paid", "productId": "pro_yearly", "limits": limits}).encode()))
        m = Meter(api_key="k", flush_interval=60, _post=Recorder(), _post_json=post_json)
        r = m.check("u")
        self.assertEqual((r.allow, r.plan, r.product_id), (True, "paid", "pro_yearly"))
        self.assertEqual(r.limits, (CheckLimit(period="day", unit="requests", limit=20, used=18, remaining=2, resets_at="2026-11-12T00:00:00.000Z"),))

    def test_sends_the_plan_you_pass(self):
        post_json, calls = self.server()
        m = Meter(api_key="k", flush_interval=60, _post=Recorder(), _post_json=post_json)
        m.check("u", plan="team")
        m.check("u", plan="team")
        m.check("u")
        self.assertEqual([c[2] for c in calls], [{"userId": "u", "plan": "team"}, {"userId": "u"}])

    def test_counts_a_tracked_call_against_the_remembered_answer(self):
        limits = [{"period": "day", "unit": "requests", "limit": 20, "used": 18, "remaining": 2, "resetsAt": None}, {"period": "month", "unit": "usd", "limit": 5, "used": 1, "remaining": 4}]
        post_json, calls = self.server((200, json.dumps({"allow": True, "plan": "free", "limits": limits}).encode()))
        m = Meter(api_key="k", flush_interval=60, _post=Recorder(), _post_json=post_json)
        m.check("u")
        m.track(user_id="u", provider="openai", model="gpt-4o-mini", input_tokens=1, output_tokens=1)
        r = m.check("u")
        self.assertEqual((r.allow, r.limits[0].remaining, r.limits[1].remaining), (True, 1, 4))
        m.track(user_id="u", provider="openai", model="gpt-4o-mini", input_tokens=1, output_tokens=1)
        r = m.check("u")
        self.assertEqual((r.allow, r.reason, r.limits[0].remaining), (False, "free plan limit reached (20 of 20 AI calls)", 0))
        self.assertEqual(len(calls), 1)

    def test_remembers_an_answer_for_a_few_seconds(self):
        post_json, calls = self.server()
        m = Meter(api_key="k", flush_interval=60, _post=Recorder(), _post_json=post_json)
        m.check("u")
        m.check("u")
        m.check("other")
        self.assertEqual(len(calls), 2)

    def test_fails_open(self):
        post_json, _ = self.server((500, b""), OSError("network"), (200, b"not json"), (403, b""))
        m = Meter(api_key="k", flush_interval=60, _post=Recorder(), _post_json=post_json)
        for uid in ("a", "b", "c", "d"):
            self.assertTrue(m.check(uid).allow)

    def test_allows_without_key_user_or_when_disabled_and_makes_no_call(self):
        post_json, calls = self.server()
        self.assertTrue(Meter(api_key=None, _post=Recorder(), _post_json=post_json).check("u").allow)
        self.assertTrue(Meter(api_key="k", flush_interval=60, _post=Recorder(), _post_json=post_json).check("").allow)
        self.assertTrue(Meter(api_key="k", disabled=True, _post=Recorder(), _post_json=post_json).check("u").allow)
        self.assertEqual(calls, [])

    def test_keeps_refusing_a_refused_user_while_unreachable(self):
        post_json, _ = self.server((200, b'{"allow": false, "reason": "daily AI budget reached"}'), OSError("timeout"), OSError("timeout"), (200, b'{"allow": true}'), OSError("timeout"))
        m = Meter(api_key="k", flush_interval=60, _post=Recorder(), _post_json=post_json)
        self.assertFalse(m.check("heavy").allow)
        m._check_cache.clear()  # as if the 5-second cache ran out
        r = m.check("heavy")
        self.assertEqual((r.allow, r.reason, r.source), (False, "daily AI budget reached", "last-known"))
        self.assertEqual(m.check("someone-else"), CheckResult(allow=True, source="unreachable"))
        m._check_cache.clear()
        self.assertTrue(m.check("heavy").allow)  # FiscaLLM allows them again
        m._check_cache.clear()
        self.assertTrue(m.check("heavy").allow)  # so an outage no longer refuses them

    def test_fails_closed_when_check_on_error_is_deny(self):
        post_json, _ = self.server((503, b""))
        m = Meter(api_key="k", flush_interval=60, _post=Recorder(), _post_json=post_json, check_on_error="deny")
        r = m.check("a")
        self.assertEqual((r.allow, r.source), (False, "unreachable"))

    def test_local_limit_refuses_with_no_network_call(self):
        from fiscallm import LocalLimit

        post_json, calls = self.server()
        m = Meter(api_key=None, _post=Recorder(), _post_json=post_json, local_limit=LocalLimit(requests=3, window_seconds=60))
        for _ in range(3):
            self.assertTrue(m.check("loop").allow)
            m.track(user_id="loop", provider="openai", model="gpt-4o", input_tokens=10)
        r = m.check("loop")
        self.assertEqual((r.allow, r.reason, r.source), (False, "local limit: 3 AI calls in 1 minute", "local"))
        self.assertTrue(m.check("other").allow)
        m._recent["loop"] = [(t - 61, n, c) for t, n, c in m._recent["loop"]]  # the window passes
        self.assertTrue(m.check("loop").allow)
        self.assertEqual(calls, [])

    def test_local_limit_counts_tokens_and_exact_cost(self):
        from fiscallm import LocalLimit

        m = Meter(api_key=None, _post=Recorder(), local_limit=LocalLimit(tokens=1000, cost_usd=1))
        m.track(user_id="t", provider="openai", model="m", input_tokens=600, output_tokens=400)
        self.assertEqual(m.check("t").reason, "local limit: 1000 tokens in 5 minutes")
        m.track(user_id="c", provider="fal", model="veo", cost_usd=1.2)
        self.assertEqual(m.check("c").reason, "local limit: $1.20 in 5 minutes")

    def test_async_version(self):
        post_json, _ = self.server((200, b'{"allow": false, "reason": "x"}'))
        m = Meter(api_key="k", flush_interval=60, _post=Recorder(), _post_json=post_json)
        self.assertFalse(asyncio.run(m.acheck("u")).allow)


STATUS = {"enabled": True, "balance": 120, "tokensPerCredit": 1000, "coveringOverflow": False, "buckets": {"promo": 20, "purchased": 100}}
STATUS_OBJ = CreditStatus(enabled=True, balance=120, tokens_per_credit=1000, covering_overflow=False, buckets=CreditBuckets(promo=20, purchased=100))


class CreditsTest(unittest.TestCase):
    @staticmethod
    def server(*answers):
        """A fake _post_json/_get_json pair sharing one answer queue."""
        calls = []
        queue = list(answers)

        def answer():
            a = queue.pop(0) if queue else (200, json.dumps(STATUS).encode())
            if isinstance(a, Exception):
                raise a
            return a

        def post_json(url, headers, body):
            calls.append((url, headers, json.loads(body)))
            return answer()

        def get_json(url, headers):
            calls.append((url, headers, None))
            return answer()

        return post_json, get_json, calls

    def make(self, *answers, **kw):
        post_json, get_json, calls = self.server(*answers)
        m = Meter(api_key="k", flush_interval=60, _post=Recorder(), _post_json=post_json, _get_json=get_json, **kw)
        return m, calls

    def test_balance_returns_the_servers_answer(self):
        m, calls = self.make()
        self.assertEqual(m.balance("user 1"), STATUS_OBJ)
        url, headers, body = calls[0]
        self.assertEqual(url, "https://fiscallm.com/api/v1/credits/balance?userId=user%201")
        self.assertEqual((headers["authorization"], body), ("Bearer k", None))

    def test_balance_returns_enabled_false_as_an_answer(self):
        off = {"enabled": False, "balance": 0, "tokensPerCredit": 1000, "coveringOverflow": False, "buckets": {"promo": 0, "purchased": 0}}
        m, _ = self.make((200, json.dumps(off).encode()))
        self.assertEqual(m.balance("u"), CreditStatus(enabled=False, balance=0, tokens_per_credit=1000, covering_overflow=False, buckets=CreditBuckets(promo=0, purchased=0)))

    def test_grant_posts_and_returns_the_new_balance(self):
        granted = {**STATUS, "balance": 170, "buckets": {"promo": 70, "purchased": 100}}
        m, calls = self.make((200, json.dumps(granted).encode()))
        r = m.grant_credits("u", credits=50, bucket="promo", idempotency_key="promo-1")
        self.assertEqual((r.balance, r.buckets.promo), (170, 70))
        url, headers, body = calls[0]
        self.assertEqual(url, "https://fiscallm.com/api/v1/credits/grant")
        self.assertEqual(headers["authorization"], "Bearer k")
        self.assertEqual(body, {"userId": "u", "credits": 50, "bucket": "promo", "idempotencyKey": "promo-1"})

    def test_grant_omits_the_bucket_when_none_is_given(self):
        m, calls = self.make()
        m.grant_credits("u", credits=10, idempotency_key="inv_1")
        self.assertEqual(calls[0][2], {"userId": "u", "credits": 10, "idempotencyKey": "inv_1"})

    def test_failures_return_none(self):
        m, _ = self.make((500, b""), OSError("network"), (200, b"not json"), (200, b'{"enabled": true, "balance": 5}'), (403, b""))
        for uid in ("a", "b", "c", "d", "e"):
            self.assertIsNone(m.balance(uid))
        m, _ = self.make((500, b""), OSError("network"), (200, b"not json"), (200, b'{"enabled": true}'))
        for _ in range(4):
            self.assertIsNone(m.grant_credits("u", credits=50, bucket="purchased", idempotency_key="inv_2"))

    def test_invalid_grants_make_no_call(self):
        m, calls = self.make()
        with self.assertLogs("fiscallm", "WARNING"):
            self.assertIsNone(m.grant_credits("u", credits=0, idempotency_key="x"))
            self.assertIsNone(m.grant_credits("u", credits=-5, idempotency_key="x"))
            self.assertIsNone(m.grant_credits("u", credits=float("nan"), idempotency_key="x"))
            self.assertIsNone(m.grant_credits("u", credits=5, idempotency_key=""))
            self.assertIsNone(m.grant_credits("u", credits=5, bucket="free", idempotency_key="x"))
        self.assertIsNone(m.grant_credits("", credits=5, idempotency_key="x"))
        self.assertEqual(calls, [])

    def test_no_key_no_user_or_disabled_makes_no_call(self):
        post_json, get_json, calls = self.server()
        self.assertIsNone(Meter(api_key=None, _post=Recorder(), _post_json=post_json, _get_json=get_json).balance("u"))
        self.assertIsNone(Meter(api_key=None, _post=Recorder(), _post_json=post_json, _get_json=get_json).grant_credits("u", credits=5, idempotency_key="x"))
        m, calls2 = self.make(disabled=True)
        self.assertIsNone(m.balance("u"))
        self.assertIsNone(m.balance(""))
        self.assertIsNone(m.grant_credits("u", credits=5, idempotency_key="x"))
        self.assertEqual((calls, calls2), ([], []))

    def test_check_returns_credits_and_a_tokens_limit(self):
        limits = [{"period": "day", "unit": "tokens", "limit": 1_000_000, "used": 1_000_000, "remaining": 0, "resetsAt": "2026-11-12T00:00:00.000Z"}]
        answer = {"allow": True, "plan": "pro_monthly", "limits": limits, "credits": {**STATUS, "coveringOverflow": True}}
        m, _ = self.make((200, json.dumps(answer).encode()))
        r = m.check("u")
        self.assertEqual(r.limits, (CheckLimit(period="day", unit="tokens", limit=1_000_000, used=1_000_000, remaining=0, resets_at="2026-11-12T00:00:00.000Z"),))
        self.assertEqual(r.credits, CreditStatus(enabled=True, balance=120, tokens_per_credit=1000, covering_overflow=True, buckets=CreditBuckets(promo=20, purchased=100)))

    def test_check_credits_none_when_not_enabled(self):
        m, _ = self.make((200, b'{"allow": true, "limits": [], "credits": null}'))
        self.assertIsNone(m.check("u").credits)

    def test_tracked_tokens_count_against_the_remembered_answer_without_refusing(self):
        limits = [{"period": "day", "unit": "tokens", "limit": 1_000_000, "used": 999_000, "remaining": 1000, "resetsAt": None}]
        answer = {"allow": True, "plan": "pro_monthly", "limits": limits, "credits": {**STATUS, "coveringOverflow": True}}
        m, calls = self.make((200, json.dumps(answer).encode()))
        m.check("u")
        m.track(user_id="u", provider="openai", model="gpt-4o-mini", input_tokens=1500, output_tokens=500)
        r = m.check("u")
        # Past the token limit, but credits may be covering it: the server decides.
        self.assertTrue(r.allow)
        self.assertEqual((r.limits[0].used, r.limits[0].remaining), (1_001_000, 0))
        self.assertTrue(r.credits.covering_overflow)
        self.assertEqual(len(calls), 1)

    def test_async_versions(self):
        m, _ = self.make()
        self.assertEqual(asyncio.run(m.abalance("u")), STATUS_OBJ)
        m, _ = self.make()
        self.assertEqual(asyncio.run(m.agrant_credits("u", credits=5, idempotency_key="x")), STATUS_OBJ)


class TrackTokensTest(unittest.TestCase):
    def test_sends_a_normal_event_for_an_unpriced_self_hosted_model(self):
        rec = Recorder()
        m = meter(rec)
        m.track_tokens(user_id="u1", model="qwen3-32b", input_tokens=1200, output_tokens=300, cached_tokens=200, feature="chat")
        m.flush()
        e = rec.events[0]
        self.assertEqual(rec.calls[0][0], "https://fiscallm.com/api/v1/events")
        self.assertEqual(
            (e["userId"], e["provider"], e["model"], e["inputTokens"], e["outputTokens"], e["cachedTokens"], e["cacheWriteTokens"], e["feature"]),
            ("u1", "self-hosted", "qwen3-32b", 1200, 300, 200, 0, "chat"),
        )
        self.assertNotIn("costUsd", e)

    def test_keeps_an_explicit_provider_cost_and_job_id(self):
        rec = Recorder()
        m = meter(rec)
        m.track_tokens(user_id="u", model="llama-3.3-70b", input_tokens=10, output_tokens=5, cache_write_tokens=2, provider="ollama", cost_usd=0.001, job_id="job-1")
        m.flush()
        e = rec.events[0]
        self.assertEqual((e["provider"], e["costUsd"], e["cacheWriteTokens"], e["jobId"]), ("ollama", 0.001, 2, "job-1"))

    def test_never_raises_and_disabled_sends_nothing(self):
        rec = Recorder()
        m = meter(rec)
        m.track_tokens(user_id="u", model="m", input_tokens=None, output_tokens=-1)
        off = Meter(api_key="k", flush_interval=60, _post=rec, disabled=True)
        off.track_tokens(user_id="u", model="qwen3-32b", input_tokens=1, output_tokens=1)
        off.track_openai_compatible({"model": "qwen3-32b", "usage": {"prompt_tokens": 1, "completion_tokens": 1}}, user_id="u")
        m.flush()
        self.assertEqual(len(rec.events), 1)
        self.assertEqual((rec.events[0]["inputTokens"], rec.events[0]["outputTokens"]), (0, 0))


class TrackOpenAICompatibleTest(unittest.TestCase):
    VLLM = {
        "object": "chat.completion",
        "model": "Qwen/Qwen3-32B",
        "usage": {"prompt_tokens": 1000, "completion_tokens": 200, "total_tokens": 1200, "prompt_tokens_details": {"cached_tokens": 300}},
    }

    def test_dict_extraction_defaults_provider_to_self_hosted(self):
        rec = Recorder()
        m = meter(rec)
        m.track_openai_compatible(self.VLLM, user_id="u1", feature="chat")
        m.flush()
        e = rec.events[0]
        self.assertEqual(
            (e["userId"], e["feature"], e["provider"], e["model"], e["inputTokens"], e["cachedTokens"], e["outputTokens"]),
            ("u1", "chat", "self-hosted", "Qwen/Qwen3-32B", 700, 300, 200),
        )

    def test_object_extraction_and_named_provider(self):
        rec = Recorder()
        m = meter(rec)
        res = NS(model="llama3.1:8b", usage=NS(prompt_tokens=100, completion_tokens=20, prompt_tokens_details=NS(cached_tokens=40)))
        m.track_openai_compatible(res, user_id="u", provider="ollama")
        # Responses API shape, e.g. a Codex/OpenAI wrapper.
        m.track_openai_compatible(
            {"model": "gpt-5-codex", "usage": {"input_tokens": 500, "input_tokens_details": {"cached_tokens": 100}, "output_tokens": 80}},
            user_id="u",
            provider="openai",
        )
        m.flush()
        self.assertEqual((rec.events[0]["provider"], rec.events[0]["inputTokens"], rec.events[0]["cachedTokens"]), ("ollama", 60, 40))
        self.assertEqual((rec.events[1]["provider"], rec.events[1]["inputTokens"], rec.events[1]["outputTokens"]), ("openai", 400, 80))

    def test_missing_usage_is_skipped_with_one_warning(self):
        rec = Recorder()
        m = meter(rec)
        with self.assertLogs("fiscallm", "WARNING") as logs:
            m.track_openai_compatible({"model": "qwen3-32b"}, user_id="u")
            m.track_openai_compatible(None, user_id="u")
        m.flush()
        self.assertEqual(rec.events, [])
        self.assertEqual(len(logs.output), 1)

    def test_from_openai_compatible_is_exported(self):
        from fiscallm import from_openai_compatible

        u = from_openai_compatible(self.VLLM)
        self.assertEqual((u.provider, u.model, u.input_tokens, u.output_tokens, u.cached_tokens), ("self-hosted", "Qwen/Qwen3-32B", 700, 200, 300))
        self.assertEqual(from_openai_compatible(self.VLLM, "vllm").provider, "vllm")
        self.assertIsNone(from_openai_compatible({"model": "x"}))


class SetPlanTest(unittest.TestCase):
    def make(self, *answers, **kw):
        post_json, get_json, calls = CreditsTest.server(*answers)
        m = Meter(api_key="k", flush_interval=60, _post=Recorder(), _post_json=post_json, _get_json=get_json, **kw)
        return m, calls

    def test_posts_the_plan_and_returns_true(self):
        m, calls = self.make((200, b'{"ok": true}'))
        self.assertTrue(m.set_plan("u1", "pro"))
        url, headers, body = calls[0]
        self.assertEqual(url, "https://fiscallm.com/api/v1/users/plan")
        self.assertEqual(headers["authorization"], "Bearer k")
        self.assertEqual(body, {"userId": "u1", "plan": "pro"})

    def test_expires_at_from_datetime_or_string_and_plan_is_trimmed(self):
        from datetime import datetime, timezone

        m, calls = self.make((200, b"{}"), (201, b"{}"))
        self.assertTrue(m.set_plan("u", " pro ", expires_at=datetime(2027, 2, 1, tzinfo=timezone.utc)))
        self.assertTrue(m.set_plan("u", "pro", expires_at="2027-03-01T00:00:00.000Z"))
        self.assertEqual(calls[0][2], {"userId": "u", "plan": "pro", "expiresAt": "2027-02-01T00:00:00Z"})
        self.assertEqual(calls[1][2], {"userId": "u", "plan": "pro", "expiresAt": "2027-03-01T00:00:00.000Z"})

    def test_returns_false_on_failure_so_the_caller_can_retry(self):
        m, _ = self.make((500, b""), OSError("network"), (401, b""))
        with self.assertLogs("fiscallm", "WARNING") as logs:
            self.assertFalse(m.set_plan("u", "pro"))
            self.assertFalse(m.set_plan("u", "pro"))
            self.assertFalse(m.set_plan("u", "pro"))
        self.assertEqual(len(logs.output), 1)

    def test_invalid_plans_make_no_call(self):
        m, calls = self.make()
        with self.assertLogs("fiscallm", "WARNING"):
            self.assertFalse(m.set_plan("u", ""))
            self.assertFalse(m.set_plan("u", "  "))
            self.assertFalse(m.set_plan("u", "pro", expires_at=12345))
        self.assertFalse(m.set_plan("", "pro"))
        self.assertEqual(calls, [])

    def test_no_key_or_disabled_makes_no_call(self):
        post_json, get_json, calls = CreditsTest.server()
        self.assertFalse(Meter(api_key=None, _post=Recorder(), _post_json=post_json, _get_json=get_json).set_plan("u", "pro"))
        m, calls2 = self.make(disabled=True)
        self.assertFalse(m.set_plan("u", "pro"))
        self.assertEqual((calls, calls2), ([], []))

    def test_drops_the_remembered_check_answer(self):
        denied = {"allow": False, "plan": "free", "reason": "free plan limit reached", "limits": []}
        allowed = {"allow": True, "plan": "pro", "limits": [{"period": "day", "unit": "tokens", "limit": 1_000_000, "used": 0, "remaining": 1_000_000, "resetsAt": None}]}
        m, calls = self.make(
            (200, json.dumps(denied).encode()),
            (200, b'{"ok": true}'),
            (200, json.dumps(allowed).encode()),
        )
        self.assertFalse(m.check("u").allow)
        self.assertTrue(m.set_plan("u", "pro"))
        after = m.check("u")
        self.assertTrue(after.allow)
        self.assertEqual(after.plan, "pro")
        self.assertEqual(len(calls), 3)

    def test_async_version(self):
        m, calls = self.make((200, b'{"ok": true}'))
        self.assertTrue(asyncio.run(m.aset_plan("u", "pro")))
        self.assertEqual(calls[0][2], {"userId": "u", "plan": "pro"})


if __name__ == "__main__":
    unittest.main()
