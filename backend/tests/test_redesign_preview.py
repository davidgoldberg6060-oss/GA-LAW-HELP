"""Redesign preview (Option B, Dec 16 2026): speed order, check hedge, $0 paid fallback, neutral wording, prompt-leak guard,
Spanish headings, and the /delete-account page."""
import time

import pytest
from fastapi.testclient import TestClient

from app import ai_assistant, ai_models, answer_format, defense_plan as dp, language as L


@pytest.fixture(autouse=True)
def clean_env(monkeypatch):
    for key in ("AI_PROVIDER", "GEMINI_API_KEY", "XAI_API_KEY", "OPENAI_API_KEY", "GROQ_API_KEY", "OPENROUTER_API_KEY",
                "CEREBRAS_API_KEY", "MISTRAL_API_KEY", "GITHUB_MODELS_TOKEN", "OPENAI_COMPAT_PROVIDERS",
                "AI_ALLOW_PAID_FALLBACK", "AI_PRIORITY_PROVIDERS", "AI_CHECK_HEDGE_AFTER_SECONDS"):
        monkeypatch.delenv(key, raising=False)


def _keys(question="What is a bond hearing?", speed=None):
    return [k for k, _ in ai_assistant._candidates(question, speed, ai_assistant._chain_kind(question, speed))]


# ------------------------------------------------------------------ speed
def test_groq_free_models_come_first(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "g-test")
    monkeypatch.setenv("GROQ_API_KEY", "q-test")
    monkeypatch.setenv("OPENROUTER_API_KEY", "r-test")
    keys = _keys()
    assert keys[0].startswith("groq:"), keys
    first_gemini = next(i for i, k in enumerate(keys) if k.startswith("gemini:"))
    last_groq = max(i for i, k in enumerate(keys) if k.startswith("groq:"))
    assert last_groq < first_gemini
    assert any(k.startswith("openrouter:") for k in keys[first_gemini + 1:]), "other free providers stay after Gemini"


def test_paid_fallback_is_off_by_default(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "g-test")
    monkeypatch.setenv("GROQ_API_KEY", "q-test")
    monkeypatch.setenv("OPENAI_API_KEY", "o-test")
    monkeypatch.setenv("XAI_API_KEY", "x-test")
    assert not [k for k in _keys() if k.startswith(("openai:", "xai:"))]
    monkeypatch.setenv("AI_ALLOW_PAID_FALLBACK", "1")
    assert [k for k in _keys() if k.startswith(("openai:", "xai:"))], "explicit opt-in still works"


def test_checks_hedge_after_12_seconds(monkeypatch):
    seen = []

    def fake_run_chain(candidates, deadline, per_call, hedge_after, max_in_flight):
        seen.append((hedge_after, max_in_flight))
        return "groq:test", "Quick answer\nok"

    monkeypatch.setenv("GROQ_API_KEY", "q-test")
    monkeypatch.setattr(ai_assistant, "_run_chain", fake_run_chain)
    ai_assistant.ask_openai("What are the elements of armed robbery under Georgia law?", "quality")
    ai_assistant.ask_openai("What is a bond hearing?", "fast")
    assert ai_assistant.CHECK_HEDGE_AFTER_SECONDS == 12
    assert seen[0][0] == 12 and seen[0][1] == 2
    assert seen[1][0] == ai_assistant.HEDGE_AFTER_SECONDS


def test_slow_check_starts_a_backup_model():
    started = []

    def slow(timeout=None):
        started.append(time.monotonic())
        time.sleep(1.5)
        return "slow"

    def backup(timeout=None):
        started.append(time.monotonic())
        return "backup"

    key, text = ai_assistant._run_chain(iter([("a:slow", slow), ("b:backup", backup)]), time.monotonic() + 10, 5, 0.3, 2)
    assert (key, text) == ("b:backup", "backup")
    assert len(started) == 2 and started[1] - started[0] >= 0.25


def test_default_time_limits():
    assert ai_assistant.QUALITY_BUDGET_SECONDS <= 45
    assert ai_assistant.QUALITY_MODEL_TIMEOUT_SECONDS <= 22
    assert "gemini-2.5-pro" not in ai_models.DEFAULT_CHAT_CHAIN + ai_models.DEFAULT_CHECK_CHAIN


# ------------------------------------------------------------------ wording
PLANS = [
    {"status": "build", "case_type": "dui", "label": "DUI", "family": "criminal", "facts": "my brother got a DUI"},
    {"status": "build", "case_type": "eviction", "label": "Eviction", "family": "civil", "facts": "landlord wants the deposit back from tenant"},
    {"status": "build", "case_type": "eviction", "label": "Eviction", "family": "civil", "facts": "my sister got an eviction notice"},
]
BANNED = ("your defense plan", "against you", "how to fight back")


def test_plan_titles_and_headings_are_neutral():
    assert dp.title_line(PLANS[0]) == "Case Plan: DUI"
    assert dp.title_line(PLANS[1]) == "Civil Case Plan: Eviction"
    for plan in PLANS:
        text = " ".join((dp.title_line(plan),) + tuple(dp.headings(plan))).lower()
        for bad in BANNED:
            assert bad not in text, (plan["label"], bad)


def test_plan_prompts_do_not_name_old_titles_or_headings():
    for plan in PLANS:
        for block in (dp.prompt_block(plan, []), dp.claim_prompt_block(plan)):
            low = block.lower()
            for bad in BANNED:
                assert bad not in low, (plan["label"], bad)
            assert "who is asking" in low, "helper-first instruction missing"
    assert "Build a case plan" in dp.document_situation({"readable": True})


def test_new_case_plan_button_text_still_triggers_a_plan():
    assert dp.plan_for("Build a case plan")["status"] == "clarify"
    assert dp.plan_for("Build a case plan for this: my brother was arrested for shoplifting")["case_type"] == "theft"
    assert dp.plan_for("Build my defense plan")["status"] == "clarify"  # older app versions


def test_strip_prompt_echo():
    assert answer_format.strip_prompt_echo("Gather the lease or ledger, ONLY where the user mentioned it.") == "Gather the lease or ledger."
    assert answer_format.strip_prompt_echo("Gather <the lease or ledger> now.") .replace("  ", " ") == "Gather now."
    assert answer_format.strip_prompt_echo("Plain sentence.") == "Plain sentence."


def test_clean_answer_drops_leaked_instructions():
    out = answer_format.clean_answer(
        "Quick answer\nThe deposit is due.\n\nEvidence to gather now\n• Lease or ledger, ONLY where the user mentioned it.\n"
        "• Use these headings exactly as written.\n\nWhere to get help\n• Legal aid")
    low = out.lower()
    for bad in ("only where the user", "the user", "these headings", "exactly as written", "<"):
        assert bad not in low, bad
    assert "Lease or ledger." in out


# ------------------------------------------------------------------ Spanish
def test_spanish_plan_titles_and_headings():
    out = L.localize_headings("Case Plan: DUI\nQuick answer\n• a\nWhat the other side may try to show\n• b\n"
                              "Possible defenses to raise\n• c\nRights that may apply\n• d")
    lines = out.split("\n")
    assert lines[0] == "Plan del caso: DUI"
    assert "Lo que la otra parte podría intentar demostrar" in lines
    assert "Posibles defensas que plantear" in lines
    assert "Derechos que pueden aplicar" in lines
    assert L.localize_headings("Civil Case Plan: Eviction").split("\n")[0] == "Plan del caso civil: Desalojo"
    # older saved answers keep working
    assert L.localize_headings("Your Defense Plan: DUI").split("\n")[0] == "Plan del caso: DUI"


def test_every_new_heading_has_spanish():
    for plan in PLANS:
        for h in dp.headings(plan):
            assert h.lower() in L.HEADINGS_ES, h


# ------------------------------------------------------------------ delete account
def test_delete_account_page_returns_200():
    from app.main import app
    r = TestClient(app).get("/delete-account")
    assert r.status_code == 200
    assert "text/html" in r.headers["content-type"]
    assert "delete" in r.text.lower()
    assert "<script" not in r.text.lower()
