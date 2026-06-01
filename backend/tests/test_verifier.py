"""Tests for the OpenSpends NG verification system.

TDD approach: write failing test first, then implement.
"""

import json
import pytest
from unittest.mock import patch, MagicMock

from app.services.verifier import (
    _parse_ddg_html,
    web_search,
    fetch_page_text,
    verify_record,
    verify_batch,
    get_verification_url,
    _call_llm_async,
    VerificationReport,
    VerificationResult,
    VerificationCheck,
)


# ============================================================
# DDG HTML Parsing Tests (RED - write failing tests first)
# ============================================================

def test_parse_lite_pattern():
    """_parse_ddg_html should parse DDG lite HTML with class='result-link'."""
    html = """
    <table border="0">
      <tr>
        <td valign="top">1.</td>
        <td>
          <a rel="nofollow" href="https://example.com/project1" class='result-link'>Second Niger Bridge Completion</a>
        </td>
      </tr>
      <tr>
        <td>&nbsp;&nbsp;&nbsp;</td>
        <td class='result-snippet'>The Second Niger Bridge project is 95% complete as of 2025.</td>
      </tr>
    </table>
    """
    results = _parse_ddg_html(html)
    assert len(results) == 1
    assert results[0]["title"] == "Second Niger Bridge Completion"
    assert results[0]["url"] == "https://example.com/project1"
    assert "95% complete" in results[0]["snippet"]


def test_parse_html_pattern():
    """_parse_ddg_html should parse DDG html endpoint with class='result__a'."""
    html = """
    <div class="results">
      <article>
        <a class="result__a" href="https://example.org/budget">2025 Budget Report Nigeria</a>
        <a class="result__snippet">The 2025 federal budget allocates N49.7 trillion</a>
      </article>
    </div>
    """
    results = _parse_ddg_html(html)
    assert len(results) == 1
    assert results[0]["title"] == "2025 Budget Report Nigeria"
    assert "N49.7 trillion" in results[0]["snippet"]


def test_parse_generic_fallback():
    """_parse_ddg_html should fall back to generic <a rel='nofollow'> pattern."""
    html = """
    <table>
      <tr>
        <td><a rel="nofollow" href="https://example.net/contract">Lagos Road Contract</a></td>
      </tr>
    </table>
    """
    results = _parse_ddg_html(html)
    assert len(results) >= 1
    assert results[0]["title"] == "Lagos Road Contract"


def test_parse_captcha_returns_empty():
    """_parse_ddg_html should return empty list when captcha is detected."""
    html = """
    <div class="anomaly-modal__puzzle">
      <div class="anomaly-modal__box">Select all squares containing a duck</div>
    </div>
    """
    results = _parse_ddg_html(html)
    assert results == []


def test_parse_empty_html():
    """_parse_ddg_html should return empty list for no results."""
    results = _parse_ddg_html("<html><body>No results found</body></html>")
    assert results == []


# ============================================================
# Web Search Tests
# ============================================================

@pytest.mark.asyncio
async def test_web_search_success():
    """web_search should return parsed results on successful response."""
    mock_html = """
    <table>
      <tr>
        <td><a rel="nofollow" href="https://example.com/p" class='result-link'>Test Project</a></td>
      </tr>
      <tr>
        <td class='result-snippet'>A test project description</td>
      </tr>
    </table>
    """

    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.text = mock_html

    with patch("httpx.AsyncClient") as mock_client:
        mock_client.return_value.__aenter__.return_value.post.return_value = mock_response
        results = await web_search("test query", max_results=3)

    assert len(results) == 1
    assert results[0]["title"] == "Test Project"


@pytest.mark.asyncio
async def test_web_search_fallback_endpoint():
    """web_search should try second endpoint if first fails."""
    mock_response_1 = MagicMock()
    mock_response_1.status_code = 500

    mock_response_2 = MagicMock()
    mock_response_2.status_code = 200
    mock_response_2.text = """
    <a rel="nofollow" href="https://example.com/p" class='result-link'>Fallback Result</a>
    """

    call_count = [0]

    async def mock_post(url, **kwargs):
        call_count[0] += 1
        if call_count[0] == 1:
            return mock_response_1
        return mock_response_2

    with patch("httpx.AsyncClient") as mock_client:
        instance = mock_client.return_value.__aenter__.return_value
        instance.post = mock_post
        results = await web_search("test", max_results=3)

    assert len(results) == 1
    assert call_count[0] >= 2  # Tried at least 2 endpoints


@pytest.mark.asyncio
async def test_web_search_all_endpoints_fail():
    """web_search should return empty list when all endpoints fail."""
    mock_response = MagicMock()
    mock_response.status_code = 429  # Too Many Requests

    with patch("httpx.AsyncClient") as mock_client:
        mock_client.return_value.__aenter__.return_value.post.return_value = mock_response
        results = await web_search("test query")
    assert results == []


# ============================================================
# fetch_page_text Tests
# ============================================================

@pytest.mark.asyncio
async def test_fetch_page_text_success():
    """fetch_page_text should extract text content from HTML pages."""
    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.headers = {"content-type": "text/html"}
    mock_response.text = """
    <html><body>
    <h1>Project Detail</h1>
    <p>The Lagos-Ibadan Expressway project received N500 billion in funding.</p>
    <script>var x = 1;</script>
    </body></html>
    """

    with patch("httpx.AsyncClient") as mock_client:
        mock_client.return_value.__aenter__.return_value.get.return_value = mock_response
        text = await fetch_page_text("https://example.com/project")

    assert text is not None
    assert "Lagos-Ibadan Expressway" in text
    assert "N500 billion" in text
    assert "var x = 1" not in text  # Script should be stripped


@pytest.mark.asyncio
async def test_fetch_page_text_non_html():
    """fetch_page_text should return raw text for non-HTML responses."""
    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.headers = {"content-type": "application/json"}
    mock_response.text = '{"title": "Test", "amount": 500000000}'

    with patch("httpx.AsyncClient") as mock_client:
        mock_client.return_value.__aenter__.return_value.get.return_value = mock_response
        text = await fetch_page_text("https://example.com/data.json")

    assert text is not None
    assert '"title": "Test"' in text


@pytest.mark.asyncio
async def test_fetch_page_text_404():
    """fetch_page_text should return None for non-200 responses."""
    mock_response = MagicMock()
    mock_response.status_code = 404

    with patch("httpx.AsyncClient") as mock_client:
        mock_client.return_value.__aenter__.return_value.get.return_value = mock_response
        text = await fetch_page_text("https://example.com/missing")
    assert text is None


# ============================================================
# get_verification_url Tests
# ============================================================

def test_get_url_nocopo():
    """NOCOPO source should return None (no per-record URLs)."""
    assert get_verification_url("NOCOPO", "123") is None


def test_get_url_world_bank():
    """World Bank source should return project detail URL."""
    url = get_verification_url("World Bank", "P157815")
    assert url == "https://www.worldbank.org/en/projects-operations/project-detail/P157815"


def test_get_url_tracka():
    """Tracka source should return project URL."""
    url = get_verification_url("tracka", "42")
    assert url == "https://tracka.ng/project/42"


def test_get_url_unknown_source():
    """Unknown source should return None."""
    assert get_verification_url("Unknown Source", "1") is None


def test_get_url_no_id():
    """No record ID should return None."""
    assert get_verification_url("World Bank", None) is None


# ============================================================
# verify_record Tests
# ============================================================

@pytest.mark.asyncio
async def test_verify_record_no_api_key():
    """verify_record should do basic string matching when no API key."""
    record = {
        "id": 1,
        "title": "Test Project",
        "amount": 500000,
        "supplier": "Test Corp",
    }

    with patch("app.services.verifier.fetch_page_text", return_value="Test Project is a project by Test Corp worth 500000"):
        result = await verify_record(record, "TestSource")

    assert isinstance(result, VerificationResult)
    assert result.record_id == 1
    assert result.overall in ("pass", "warning", "fail")
    assert len(result.checks) > 0


@pytest.mark.asyncio
async def test_verify_record_source_unreachable():
    """verify_record should handle unreachable source gracefully."""
    record = {
        "id": 99,
        "title": "Unknown Project",
        "amount": 100000,
    }

    with patch("app.services.verifier.fetch_page_text", return_value=None), \
         patch("app.services.verifier.web_search", return_value=[]):
        result = await verify_record(record, "TestSource")

    assert result.overall == "fail"
    assert result.passed == 0


@pytest.mark.asyncio
async def test_verify_record_with_api_key():
    """verify_record should use LLM when API key is provided."""
    record = {
        "id": 42,
        "title": "Lagos Road Project",
        "amount": 50000000000,
    }

    llm_response = {
        "checks": [
            {
                "field": "title",
                "extracted_value": "Lagos Road Project",
                "source_value": "Lagos Road Construction Project",
                "match": True,
                "confidence": 0.92,
                "note": "Title confirmed with minor variation",
            },
            {
                "field": "amount",
                "extracted_value": "50000000000",
                "source_value": "N50 billion",
                "match": True,
                "confidence": 0.95,
                "note": "Amount confirmed (50 billion = N50,000,000,000)",
            },
        ],
        "overall": "pass",
        "summary": "Both fields verified successfully",
    }

    with patch("app.services.verifier.fetch_page_text", return_value="Source text about Lagos Road Project N50 billion"), \
         patch("app.services.verifier._call_llm_async", return_value=llm_response):
        result = await verify_record(record, "World Bank", api_key="test-key", model="openai/gpt-4o-mini")

    assert isinstance(result, VerificationResult)
    assert result.overall == "pass"
    assert result.passed >= 2


@pytest.mark.asyncio
async def test_verify_record_free_model():
    """verify_record should work with openrouter/free model (no API key needed)."""
    record = {
        "id": 7,
        "title": "Free Model Test",
        "amount": 1000000,
    }

    llm_response = {
        "checks": [],
        "overall": "pass",
        "summary": "Free model verification",
    }

    with patch("app.services.verifier.fetch_page_text", return_value="Some source text"), \
         patch("app.services.verifier._call_llm_async", return_value=llm_response):
        result = await verify_record(
            record, "Test", api_key="", model="openrouter/free"
        )

    assert result.overall == "pass"


@pytest.mark.asyncio
async def test_verify_record_no_fields_to_check():
    """verify_record should handle records with no extractable fields."""
    record = {"id": 1}

    with patch("app.services.verifier.fetch_page_text", return_value="Source text"):
        result = await verify_record(record, "TestSource")

    assert isinstance(result, VerificationResult)
    assert result.passed == 0


# ============================================================
# verify_batch Tests
# ============================================================

@pytest.mark.asyncio
async def test_verify_batch_limits_records():
    """verify_batch should respect max_records limit."""
    records = [{"id": i, "title": f"Project {i}"} for i in range(50)]

    with patch("app.services.verifier.verify_record", return_value=VerificationResult(
        record_id=0, title="x", source="x", checks=[], passed=0, failed=0,
        overall="fail", summary="x"
    )):
        report = await verify_batch(records, "Test", max_records=5)

    assert report.total_records == 5


@pytest.mark.asyncio
async def test_verify_batch_empty_input():
    """verify_batch should handle empty records list."""
    report = await verify_batch([], "Test")
    assert isinstance(report, VerificationReport)
    assert report.total_records == 0


@pytest.mark.asyncio
async def test_verify_batch_counts_correctly():
    """verify_batch should correctly count pass/warning/fail."""
    records = [
        {"id": 1, "title": "A"},
        {"id": 2, "title": "B"},
        {"id": 3, "title": "C"},
    ]
    results = [
        VerificationResult(record_id=1, title="A", source="Test", checks=[], passed=2, failed=0, overall="pass", summary="ok"),
        VerificationResult(record_id=2, title="B", source="Test", checks=[], passed=1, failed=1, overall="warning", summary="partial"),
        VerificationResult(record_id=3, title="C", source="Test", checks=[], passed=0, failed=2, overall="fail", summary="bad"),
    ]

    with patch("app.services.verifier.verify_record", side_effect=results):
        report = await verify_batch(records, "Test")

    assert report.passed == 1
    assert report.warnings == 1
    assert report.failed == 1
    assert report.total_records == 3


# ============================================================
# _call_llm_async Tests
# ============================================================

@pytest.mark.asyncio
async def test_call_llm_parses_json():
    """_call_llm_async should parse JSON from LLM response."""
    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = {
        "choices": [
            {
                "message": {
                    "content": '{"checks": [], "overall": "pass", "summary": "test"}'
                }
            }
        ]
    }

    with patch("httpx.AsyncClient") as mock_client:
        mock_client.return_value.__aenter__.return_value.post.return_value = mock_response
        result = await _call_llm_async("test-key", "test prompt", is_free=False)

    assert result["overall"] == "pass"
    assert result["summary"] == "test"


@pytest.mark.asyncio
async def test_call_llm_free_no_key():
    """_call_llm_async should work with free model and no API key."""
    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = {
        "choices": [{"message": {"content": '{"overall": "pass", "checks": []}'}}]
    }

    with patch("httpx.AsyncClient") as mock_client:
        mock_client.return_value.__aenter__.return_value.post.return_value = mock_response
        result = await _call_llm_async("", "test", model="openrouter/free", is_free=True)

    assert result["overall"] == "pass"


@pytest.mark.asyncio
async def test_call_llm_error_no_key_paid_model():
    """_call_llm_async should raise error when calling paid model without key."""
    with pytest.raises(ValueError, match="API key required"):
        await _call_llm_async("", "test", model="openai/gpt-4o-mini", is_free=False)


@pytest.mark.asyncio
async def test_call_llm_extracts_json_from_code_block():
    """_call_llm_async should extract JSON from markdown code blocks."""
    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = {
        "choices": [
            {
                "message": {
                    "content": "Here's the result:\n```json\n{\"checks\": [], \"overall\": \"pass\", \"summary\": \"from code block\"}\n```"
                }
            }
        ]
    }

    with patch("httpx.AsyncClient") as mock_client:
        mock_client.return_value.__aenter__.return_value.post.return_value = mock_response
        result = await _call_llm_async("test-key", "test", is_free=False)

    assert result["overall"] == "pass"
    assert result["summary"] == "from code block"
