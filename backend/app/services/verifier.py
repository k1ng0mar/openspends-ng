"""
OpenSpends NG — Source Verification Agent

Verifies extracted government data against original sources using
web search and LLM cross-referencing. Designed to run before data
is committed to the database.

Uses OpenRouter model for verification, with web search via DuckDuckGo
when source URLs are available or discoverable.
"""

import json
import logging
import re
from typing import Optional
from urllib.parse import urlparse

import httpx
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)

# ── Constants ──

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
DEFAULT_MODEL = "openai/gpt-4o-mini"
FREE_MODEL = "openrouter/free"
DUCKDUCKGO_SEARCH = "https://lite.duckduckgo.com/lite/"
DDG_HTML_SEARCH = "https://html.duckduckgo.com/html/"

# Models that work without API key on OpenRouter
FREE_TIER_MODELS = {"openrouter/free", "openrouter/auto"}

# ── Models ──


class VerificationCheck(BaseModel):
    """A single verification check on one field."""
    field: str = Field(description="Field name being verified")
    extracted_value: str | None = Field(description="Value present in extracted data")
    source_value: str | None = Field(description="Value found in source / search")
    match: bool = Field(description="Whether values match")
    confidence: float = Field(description="Confidence score 0.0-1.0")
    note: str = Field(default="", description="Explanation of discrepancy or confirmation")


class VerificationResult(BaseModel):
    """Verification result for a single record."""
    record_id: str | int = Field(description="Record identifier")
    title: str = Field(description="Record title or description")
    source: str = Field(description="Data source name (NOCOPO, World Bank, etc.)")
    source_url: str | None = Field(default=None, description="Source URL used for verification")
    checks: list[VerificationCheck] = Field(description="Per-field verification checks")
    passed: int = Field(description="Number of checks passed")
    failed: int = Field(description="Number of checks failed")
    overall: str = Field(description="Overall verdict: pass, warning, fail")
    summary: str = Field(description="Human-readable summary of findings")


class VerificationReport(BaseModel):
    """Complete verification report for a batch of records."""
    total_records: int = Field(description="Number of records verified")
    passed: int = Field(description="Records that passed all checks")
    warnings: int = Field(description="Records with minor discrepancies")
    failed: int = Field(description="Records with significant discrepancies")
    results: list[VerificationResult] = Field(description="Per-record results")
    source_urls_tested: int = Field(description="Number of source URLs that were reachable")
    source_urls_failed: int = Field(description="Number of source URLs that were unreachable")
    summary: str = Field(description="Overall verification summary")


# ── Web Search ──


def _parse_ddg_html(html: str, max_results: int = 3) -> list[dict]:
    """Parse DuckDuckGo HTML search results."""
    results = []

    # Try to find the anomaly/captcha indicator
    if 'anomaly-modal' in html or 'challenge' in html:
        logger.warning("DuckDuckGo returned captcha challenge")
        return []

    # Pattern 1: Results from DDG lite - uses single quotes on class attributes
    # <a rel="nofollow" href="URL" class='result-link'>TITLE</a>
    # <td class='result-snippet'>SNIPPET</td>
    pattern_lite = re.findall(
        r"""<a\s+rel="nofollow"\s+href="(.*?)".*?class=['""]result-link['""].*?>(.*?)</a>""",
        html, re.DOTALL | re.IGNORECASE
    )
    snippets_lite = re.findall(
        r"""<td\s+class=['""]result-snippet['""].*?>(.*?)</td>""",
        html, re.DOTALL | re.IGNORECASE
    )

    # Pattern 2: Results from DDG html version
    # <a class="result__a" href="URL">TITLE</a>
    # <a class="result__snippet" ...>SNIPPET</a>
    pattern_html = re.findall(
        r"""<a\s+class=["']result__a["'][^>]*href=["'](.*?)["'][^>]*>(.*?)</a>""",
        html, re.DOTALL | re.IGNORECASE
    )
    snippets_html = re.findall(
        r"""<a\s+class=["']result__snippet["'][^>]*>(.*?)</a>""",
        html, re.DOTALL | re.IGNORECASE
    )

    # Pattern 3: Generic fallback - any result link with text
    # <a rel="nofollow" href="URL">TEXT</a> in a table row
    pattern_generic = re.findall(
        r"""<a\s+rel="nofollow"\s+href="(https?://[^"]+)"[^>]*>(.*?)</a>""",
        html, re.DOTALL | re.IGNORECASE
    )

    # Use the pattern that matched
    if pattern_lite:
        for i, (url, title) in enumerate(pattern_lite[:max_results]):
            snippet = snippets_lite[i] if i < len(snippets_lite) else ""
            results.append({
                "title": re.sub(r"<[^>]+>", "", title).strip(),
                "snippet": re.sub(r"<[^>]+>", "", snippet).strip(),
                "url": url,
            })
    elif pattern_html:
        for i, (url, title) in enumerate(pattern_html[:max_results]):
            snippet = snippets_html[i] if i < len(snippets_html) else ""
            results.append({
                "title": re.sub(r"<[^>]+>", "", title).strip(),
                "snippet": re.sub(r"<[^>]+>", "", snippet).strip(),
                "url": url,
            })
    elif pattern_generic:
        seen = set()
        for url, title in pattern_generic:
            if len(results) >= max_results:
                break
            if url not in seen:
                seen.add(url)
                results.append({
                    "title": re.sub(r"<[^>]+>", "", title).strip(),
                    "snippet": "",
                    "url": url,
                })

    return results


async def web_search(query: str, max_results: int = 3) -> list[dict]:
    """Search the web via DuckDuckGo HTML endpoint.

    Tries two endpoints (html and lite) for redundancy.
    Free, no API key required. Returns list of {title, snippet, url}.
    """
    endpoints = [
        (DDG_HTML_SEARCH, "q"),
        (DUCKDUCKGO_SEARCH, "q"),
    ]

    for endpoint_url, param_name in endpoints:
        try:
            async with httpx.AsyncClient(timeout=15, follow_redirects=True) as client:
                resp = await client.post(
                    endpoint_url,
                    data={param_name: query},
                    headers={
                        "User-Agent": (
                            "Mozilla/5.0 (X11; Linux x86_64) "
                            "AppleWebKit/537.36 (KHTML, like Gecko) "
                            "Chrome/125.0.0.0 Safari/537.36"
                        )
                    }
                )
                if resp.status_code != 200:
                    logger.warning(f"DDG search returned {resp.status_code} for {endpoint_url}")
                    continue

                html = resp.text
                results = _parse_ddg_html(html, max_results)
                if results:
                    return results
        except Exception as e:
            logger.warning(f"DDG endpoint {endpoint_url} failed: {e}")
            continue

    return []


async def fetch_page_text(url: str, max_chars: int = 10000) -> str | None:
    """Fetch a URL and extract readable text content."""
    try:
        async with httpx.AsyncClient(timeout=30, follow_redirects=True) as client:
            resp = await client.get(url, headers={
                "User-Agent": (
                    "Mozilla/5.0 (X11; Linux x86_64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/125.0.0.0 Safari/537.36"
                )
            })
            if resp.status_code != 200:
                return None

            content_type = resp.headers.get("content-type", "").lower()
            text = resp.text

            # Strip HTML
            if "html" in content_type:
                text = re.sub(r"<script[^>]*>.*?</script>", "", text, flags=re.DOTALL)
                text = re.sub(r"<style[^>]*>.*?</style>", "", text, flags=re.DOTALL)
                text = re.sub(r"<[^>]+>", " ", text)
                text = re.sub(r"\s+", " ", text)

            return text.strip()[:max_chars]
    except Exception as e:
        logger.warning(f"Failed to fetch {url}: {e}")
        return None


# ── Verification Prompt ──

VERIFICATION_PROMPT = """You are a Nigerian government procurement data verification specialist.
Your job is to verify extracted data against original source material.

## Input
You will receive:
1. EXTRACTED_DATA: A record extracted from a government data source
2. SOURCE_TEXT: Text fetched from the original source URL (or web search results)

## Task
Compare the extracted data against the source text. For each field, determine if:
- MATCH: The extracted value is consistent with the source
- MISMATCH: The extracted value contradicts the source
- UNVERIFIABLE: The source doesn't contain enough information to verify

## Fields to verify (check as many as are present in either data):
- title / project_title
- amount / contract_amount
- supplier / contractor_name
- state / project_location
- status / project_status
- procurement_method
- mda (ministry/department/agency)

## Output Format
Return a JSON object:
{{
  "checks": [
    {{
      "field": "contract_amount",
      "extracted_value": "500000000",
      "source_value": "500,000,000 Naira",
      "match": true,
      "confidence": 0.95,
      "note": "Confirmed in source document"
    }}
  ],
  "overall": "pass" | "warning" | "fail",
  "summary": "Brief human-readable summary of findings"
}}

## Rules
- Be conservative: if you can't verify a field, set match=false and confidence low
- Source text may be truncated — note this in your assessment
- For amounts: minor rounding differences (<1%) are acceptable matches
- For text fields: minor typos or abbreviation differences are acceptable

## INPUT

EXTRACTED_DATA:
{extracted_data}

SOURCE_TEXT:
{source_text}"""


# ── Source-Specific Verification Logic ──


def get_verification_url(source: str, record_id: str | int | None = None) -> str | None:
    """Get the appropriate verification URL for a source/record.

    For NOCOPO, there's no per-record page, so we verify at the source level.
    For World Bank, we can link to the project page.
    """
    if not record_id:
        return None

    match source:
        case "NOCOPO":
            return None  # No per-record URL for NOCOPO
        case "World Bank":
            return f"https://www.worldbank.org/en/projects-operations/project-detail/{record_id}"
        case "tracka":
            return f"https://tracka.ng/project/{record_id}"
        case _:
            return None


# ── Verification Logic ──


async def verify_record(
    record: dict,
    source: str,
    source_url: str | None = None,
    api_key: str | None = None,
    model: str = DEFAULT_MODEL,
) -> VerificationResult:
    """Verify a single extracted record against its source."""
    record_id = (
        record.get("id")
        or record.get("contract_id")
        or record.get("ocid", "")[-16:]
        or "unknown"
    )
    title = record.get("title") or record.get("project_title") or "Untitled"

    # Step 1: Find source URL to verify against
    url = source_url or get_verification_url(source, record_id)
    page_text = None
    source_urls_tested = 0
    source_urls_failed = 0

    if url:
        page_text = await fetch_page_text(url)
        if page_text:
            source_urls_tested = 1
        else:
            source_urls_failed = 1

    # Step 2: If no source URL or couldn't fetch, try web search
    if not page_text:
        search_queries = []
        if title and title != "Untitled":
            search_queries.append(f'"{title}" {source} Nigeria')
        if record.get("supplier") or record.get("contractor_name"):
            supplier = record.get("supplier") or record.get("contractor_name")
            search_queries.append(f'"{supplier}" contract Nigeria')

        for query in search_queries[:2]:  # Max 2 searches
            results = await web_search(query)
            if results:
                snippet_combined = "\n".join(
                    f"[{r['title']}]({r['url']}): {r['snippet']}"
                    for r in results[:2]
                )
                page_text = snippet_combined
                url = results[0].get("url")
                break

    # Step 3: If no source text available, mark as unverifiable
    if not page_text:
        checks = []
        for field in ["title", "amount", "supplier", "state"]:
            val = record.get(field)
            if val:
                checks.append(VerificationCheck(
                    field=field,
                    extracted_value=str(val),
                    source_value=None,
                    match=False,
                    confidence=0.0,
                    note="Source URL not accessible or discoverable",
                ))

        return VerificationResult(
            record_id=record_id,
            title=title,
            source=source,
            source_url=url,
            checks=checks,
            passed=0,
            failed=len(checks),
            overall="fail",
            summary=f"Source URL not accessible — no verification possible for {len(checks)} fields",
        )

    # Step 4: LLM-based verification (or basic string matching if no key)
    is_free_model = model in FREE_TIER_MODELS
    use_llm = bool(api_key) or is_free_model

    if not use_llm:
        # Without API key and not a free model, do basic string matching
        checks = []
        for field, key in [
            ("title", "title"),
            ("amount", "contract_amount"),
            ("supplier", "supplier"),
            ("state", "state"),
        ]:
            val = record.get(field) or record.get(key)
            if val:
                val_str = str(val)
                found = val_str.lower() in page_text.lower()
                checks.append(VerificationCheck(
                    field=field,
                    extracted_value=val_str,
                    source_value="Found in source" if found else "Not found in source",
                    match=found,
                    confidence=0.7 if found else 0.3,
                    note="Basic string match (no LLM)" if found else "Value not found in source text",
                ))

        passed = sum(1 for c in checks if c.match)
        failed = sum(1 for c in checks if not c.match)
        overall = "pass" if passed > failed else ("warning" if passed > 0 else "fail")

        return VerificationResult(
            record_id=record_id,
            title=title,
            source=source,
            source_url=url,
            checks=checks,
            passed=passed,
            failed=failed,
            overall=overall,
            summary=f"{passed}/{len(checks)} fields verified via string matching (no LLM key)",
        )

    # Step 5: LLM verification via OpenRouter
    try:
        llm_result = await _call_llm_async(
            api_key=api_key or "",
            prompt=VERIFICATION_PROMPT.format(
                extracted_data=json.dumps(record, indent=2, default=str),
                source_text=page_text[:15000],
            ),
            model=model,
            is_free=is_free_model,
        )

        checks_data = llm_result.get("checks", [])
        checks = [VerificationCheck(**c) for c in checks_data]
        overall = llm_result.get("overall", "fail")
        summary = llm_result.get("summary", "Verification complete")

        passed = sum(1 for c in checks if c.match)
        failed = sum(1 for c in checks if not c.match)

        return VerificationResult(
            record_id=record_id,
            title=title,
            source=source,
            source_url=url,
            checks=checks,
            passed=passed,
            failed=failed,
            overall=overall,
            summary=summary,
        )
    except Exception as e:
        logger.error(f"LLM verification failed: {e}")
        return VerificationResult(
            record_id=record_id,
            title=title,
            source=source,
            source_url=url,
            checks=[],
            passed=0,
            failed=0,
            overall="fail",
            summary=f"LLM verification error: {str(e)[:200]}",
        )


async def verify_batch(
    records: list[dict],
    source: str,
    api_key: str | None = None,
    model: str = DEFAULT_MODEL,
    max_records: int = 20,
) -> VerificationReport:
    """Verify a batch of records from a single data source.

    Args:
        records: List of extracted record dicts
        source: Data source name (NOCOPO, World Bank, etc.)
        api_key: OpenRouter API key for LLM verification
        model: Model to use for LLM verification
        max_records: Maximum number of records to verify (to limit API costs)

    Returns:
        VerificationReport with per-record results
    """
    if len(records) > max_records:
        logger.info(f"Limiting verification to {max_records}/{len(records)} records")
        records = records[:max_records]

    results = []
    source_urls_ok = 0
    source_urls_bad = 0

    for i, record in enumerate(records):
        logger.info(
            f"Verifying record {i+1}/{len(records)}: "
            f"{record.get('title', record.get('id', '?'))}"
        )
        result = await verify_record(record, source, api_key=api_key, model=model)
        results.append(result)

        if result.source_url and result.overall != "fail":
            source_urls_ok += 1
        else:
            source_urls_bad += 1

    passed = sum(1 for r in results if r.overall == "pass")
    warnings = sum(1 for r in results if r.overall == "warning")
    failed = sum(1 for r in results if r.overall == "fail")

    summary = (
        f"Verified {len(results)} records from {source}: "
        f"{passed} passed, {warnings} warnings, {failed} failed. "
        f"Source URLs: {source_urls_ok} reachable, {source_urls_bad} unreachable."
    )

    return VerificationReport(
        total_records=len(results),
        passed=passed,
        warnings=warnings,
        failed=failed,
        results=results,
        source_urls_tested=source_urls_ok,
        source_urls_failed=source_urls_bad,
        summary=summary,
    )


# ── LLM Call ──


async def _call_llm_async(
    api_key: str,
    prompt: str,
    model: str = DEFAULT_MODEL,
    is_free: bool = False,
) -> dict:
    """Call OpenRouter API for verification.

    Supports free-tier models (openrouter/free) which don't require
    an API key.
    """
    headers = {
        "Content-Type": "application/json",
        "HTTP-Referer": "https://openspends-ng.vercel.app",
        "X-Title": "OpenSpends NG Verifier",
    }

    # Free-tier models don't need auth; paid models need API key
    if not is_free:
        if not api_key:
            raise ValueError(
                "API key required for model {model}. "
                "Use 'openrouter/free' for no-key verification."
            )
        headers["Authorization"] = f"Bearer {api_key}"

    payload = {
        "model": model,
        "messages": [
            {
                "role": "system",
                "content": (
                    "You are a Nigerian government procurement data verification specialist. "
                    "Compare extracted data against source material and return ONLY valid JSON."
                ),
            },
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.1,
        "max_tokens": 4096,
    }

    async with httpx.AsyncClient(timeout=120) as client:
        response = await client.post(OPENROUTER_URL, headers=headers, json=payload)
        if response.status_code != 200:
            logger.error(f"OpenRouter error {response.status_code}: {response.text[:500]}")
            raise ValueError(f"OpenRouter API error ({response.status_code}): {response.text[:200]}")

        result = response.json()

    content = result["choices"][0]["message"]["content"]

    # Parse JSON from response
    try:
        parsed = json.loads(content)
    except json.JSONDecodeError:
        # Try to extract JSON from code blocks
        json_match = re.search(
            r"```(?:json)?\s*(\{.*?\})\s*```", content, re.DOTALL
        )
        if json_match:
            parsed = json.loads(json_match.group(1))
        else:
            raise ValueError(f"LLM returned non-JSON: {content[:200]}")

    return parsed
