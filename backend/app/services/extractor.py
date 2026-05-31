"""
OpenSpends NG — Government Data Extraction Agent

Extracts structured procurement and budget data from any input:
PDF, URL, HTML, or raw text.

Uses LLM (via OpenRouter) for intelligent extraction with strict
no-hallucination rules and automatic flagging of suspicious entries.
"""

import json
import logging
import re
import tempfile
from pathlib import Path
from typing import Optional
from urllib.parse import urlparse

import httpx
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)

# ── Constants ──

# Default model — overridable via settings
DEFAULT_MODEL = "openai/gpt-4o-mini"

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

KNOWN_SOURCES = [
    "NOCOPO", "Open Treasury Portal", "NEITI", "BudgIT",
    "BPP", "PPE", "GIFMIS", "SBIR", "IATI",
]

# ── Pydantic Models ──

class ExtractedContract(BaseModel):
    """A single extracted contract record."""
    contract_id: Optional[str] = Field(
        None, description="Unique identifier for the contract, if present"
    )
    mda: Optional[str] = Field(
        None, description="Ministry, Department or Agency name"
    )
    project_title: Optional[str] = Field(
        None, description="Title or description of the project"
    )
    contractor_name: Optional[str] = Field(
        None, description="Name of the awarded contractor or supplier"
    )
    contract_amount: Optional[float] = Field(
        None, description="Contract amount in Naira (raw numeric, full value)"
    )
    contract_date: Optional[str] = Field(
        None, description="Date of contract award or signing (ISO format preferred)"
    )
    project_location: Optional[str] = Field(
        None, description="Project location (state and/or LGA)"
    )
    procurement_method: Optional[str] = Field(
        None, description="Procurement method (e.g. open tender, direct procurement)"
    )
    project_status: Optional[str] = Field(
        None, description="Project status: planned, awarded, ongoing, completed"
    )
    source_url: Optional[str] = Field(
        None, description="Source URL if input was a URL"
    )
    data_source: Optional[str] = Field(
        None, description="Data source identifier (e.g. NOCOPO, Open Treasury Portal)"
    )
    flagged: bool = Field(
        False, description="Whether this entry triggered a flag"
    )
    flag_reason: Optional[str] = Field(
        None, description="Reason for flagging, if flagged is true"
    )


class BudgetReport(BaseModel):
    """Budget performance data (not procurement)."""
    contract_id: None = Field(
        None, description="Always null for budget reports"
    )
    mda: Optional[str] = Field(
        None, description="Ministry, Department or Agency name"
    )
    budget_allocated: Optional[float] = Field(
        None, description="Approved budget amount in Naira"
    )
    actual_expenditure: Optional[float] = Field(
        None, description="Actual expenditure amount in Naira"
    )
    period: Optional[str] = Field(
        None, description="Budget period (e.g. Q1 2025, FY2025)"
    )
    project_title: None = Field(None, description="Always null for budget reports")
    contractor_name: None = Field(None, description="Always null for budget reports")
    project_location: None = Field(None, description="Always null for budget reports")
    procurement_method: None = Field(
        None, description="Always null for budget reports"
    )
    project_status: Optional[str] = Field(
        None, description="Budget status: planned, approved, implemented"
    )
    source_url: Optional[str] = Field(
        None, description="Source URL if input was a URL"
    )
    data_source: Optional[str] = Field(
        None, description="Data source identifier"
    )
    flagged: bool = Field(
        False, description="Whether this entry triggered a flag"
    )
    flag_reason: Optional[str] = Field(
        None, description="Reason for flagging"
    )


class ExtractionResult(BaseModel):
    """Final extraction result."""
    records: list[ExtractedContract | BudgetReport] = Field(
        description="Extracted records (contracts or budget items)"
    )
    document_type: str = Field(
        description="Type: procurement_list, budget_report, or mixed"
    )
    record_count: int = Field(description="Number of records extracted")
    source_url: Optional[str] = Field(None, description="Source URL if provided")
    data_source: Optional[str] = Field(None, description="Identified data source")
    warnings: list[str] = Field(
        default_factory=list, description="Extraction warnings"
    )


# ── Extraction Prompt Template ──

EXTRACTION_PROMPT = """You are a Nigerian government procurement data extraction specialist. Extract structured data from the provided document text following these precise rules.

## Output Format
Return a JSON object with this exact structure:
```json
{{"document_type": "procurement_list | budget_report | mixed", "records": [...], "warnings": []}}
```

## Record Schema (Procurement / Contract)
For each contract found, include:
- **contract_id**: Unique identifier if present (e.g. "NOCOPO/2025/001"). If none, null.
- **mda**: Full ministry/department/agency name. Use standardised names where possible.
- **project_title**: Short descriptive title of the project or procurement.
- **contractor_name**: Name of the awarded company/contractor. If unclear, null.
- **contract_amount**: Raw number in Naira. Remove commas, symbols, decimals. Full value (NOT in millions/billions shorthand — convert "N500m" to 500000000, "N2.5b" to 2500000000). If no amount, null.
- **contract_date**: ISO date (YYYY-MM-DD) if identifiable. If only year, use YYYY-01-01. If unclear, null.
- **project_location**: State and/or LGA. Format: "State" or "LGA, State". If unclear, null.
- **procurement_method**: "open tender", "selective bidding", "direct procurement", "restricted tender", or null if unclear.
- **project_status**: One of: "planned", "awarded", "ongoing", "completed", or null.
- **source_url**: The source URL if this was provided, otherwise null.
- **data_source**: One of: "NOCOPO", "Open Treasury Portal", "NEITI", "BudgIT", "BPP", "PPE", "GIFMIS", "SBIR", "IATI", or "unknown".

## Record Schema (Budget Report)
If the document is a budget performance report (not individual procurement contracts):
- **contract_id**: null (always)
- **mda**: Ministry/Department/Agency name
- **budget_allocated**: Approved budget amount in Naira (full number)
- **actual_expenditure**: Actual expenditure in Naira (full number)
- **period**: Budget period (e.g. "Q1 2025", "FY2025", "Jan-Dec 2025")
- **project_status**: "planned", "approved", "implemented", or null
- **source_url**: Source URL if provided

## Rules (CRITICAL)
1. If a field is missing or unclear, set it to null — NEVER guess or hallucinate values.
2. contract_amount must be the raw number in full Naira (e.g. 500000000 not "500 million").
3. If the input contains MULTIPLE contracts, return an ARRAY of objects.
4. If the input is a budget performance report (not procurement), use the budget report schema.
5. FLAGGING RULES — set "flagged": true and "flag_reason": "<reason>" for:
   - Any contract_amount above 1,000,000,000 (one billion Naira) — reason: "High-value contract (>N1B)"
   - Duplicate contract_ids — reason: "Duplicate contract_id: <id>"
   - Contract amounts that seem unrealistic (negative, zero, or absurdly low like <N1000 for infrastructure) — reason: "Suspicious amount: <amount>"
   - Missing critical fields (contractor AND amount both null for procurement) — reason: "Missing critical fields"
6. IGNORE personal data — do not extract individual employee names, salaries, or personal identifiers.
7. If the text has no extractable government procurement or budget data, return {{"records": [], "document_type": "unknown", "warnings": ["No extractable data found"]}}.

## Document Text
---BEGIN DOCUMENT---
{text}
---END DOCUMENT---
"""


# ── Source Detection Helpers ──

def detect_data_source(text: str, url: Optional[str] = None) -> str:
    """Heuristically detect the data source from text or URL."""
    if url:
        url_lower = url.lower()
        if "nocopo" in url_lower:
            return "NOCOPO"
        if "opentreasury" in url_lower or "treasury" in url_lower:
            return "Open Treasury Portal"
        if "neiti" in url_lower:
            return "NEITI"
        if "budgit" in url_lower:
            return "BudgIT"
        if "bpp" in url_lower or "bureau" in url_lower:
            return "BPP"
        if "gifmis" in url_lower:
            return "GIFMIS"
        if "sbir" in url_lower:
            return "SBIR"

    text_lower = text.lower()
    source_scores = {
        "NOCOPO": ["nocopo", "national database of public projects"],
        "Open Treasury Portal": ["open treasury portal", "treasury payment"],
        "NEITI": ["neiti", "extractive industries transparency"],
        "BudgIT": ["budgit", "tracka"],
        "BPP": ["bureau of public procurement", "bpp"],
        "GIFMIS": ["gifmis", "government integrated financial management"],
        "SBIR": ["sbir", "state budget implementation report"],
        "IATI": ["iati", "international aid transparency"],
    }

    best_source = "unknown"
    best_score = 0
    for source, keywords in source_scores.items():
        score = sum(1 for kw in keywords if kw in text_lower)
        if score > best_score:
            best_score = score
            best_source = source

    return best_source


def is_pdf_url(url: str) -> bool:
    """Check if a URL points to a PDF."""
    path = urlparse(url).path.lower()
    return path.endswith(".pdf") or "pdf" in url.lower()


# ── Content Fetching ──

async def fetch_url_content(url: str) -> tuple[str, Optional[str]]:
    """Fetch and extract text content from a URL.
    
    Returns (text_content, content_type).
    For PDFs, extracts text via pymupdf.
    For HTML, strips tags and returns readable text.
    """
    async with httpx.AsyncClient(timeout=60, follow_redirects=True) as client:
        response = await client.get(url)
        response.raise_for_status()

        content_type = response.headers.get("content-type", "").lower()

        if "pdf" in content_type or is_pdf_url(url):
            # PDF — extract text with pymupdf
            import fitz
            with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp:
                tmp.write(response.content)
                tmp_path = tmp.name
            try:
                doc = fitz.open(tmp_path)
                text = "\n".join(page.get_text() for page in doc)
                doc.close()
                # Clean up excessive whitespace
                text = re.sub(r"\n{3,}", "\n\n", text)
                text = text.strip()
                if not text:
                    raise ValueError("No text extracted from PDF")
                logger.info(
                    f"Extracted {len(text)} chars from PDF ({len(doc)} pages)"
                )
                return text, "pdf"
            finally:
                Path(tmp_path).unlink(missing_ok=True)

        # HTML — strip tags for readable text
        text = response.text
        if "html" in content_type:
            # Simple HTML-to-text conversion
            text = re.sub(r"<script[^>]*>.*?</script>", "", text, flags=re.DOTALL)
            text = re.sub(r"<style[^>]*>.*?</style>", "", text, flags=re.DOTALL)
            text = re.sub(r"<[^>]+>", " ", text)
            text = re.sub(r"\s+", " ", text)
            text = re.sub(r"\n\s*\n", "\n\n", text)
            text = text.strip()
            return text, "html"

        # Plain text / other
        return response.text[:50000], "text"


# ── LLM Extraction ──

def _build_extraction_prompt(text: str, source_url: Optional[str] = None) -> str:
    """Build the prompt with the document text."""
    # Truncate very long texts
    max_chars = 80000
    if len(text) > max_chars:
        text = text[:max_chars] + "\n\n[... document truncated ...]"

    return EXTRACTION_PROMPT.format(text=text)


def _call_llm(
    api_key: str,
    prompt: str,
    model: str = DEFAULT_MODEL,
) -> dict:
    """Call OpenRouter API for structured extraction."""
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "HTTP-Referer": "https://openspends-ng.vercel.app",
        "X-Title": "OpenSpends NG Extractor",
    }

    payload = {
        "model": model,
        "messages": [
            {
                "role": "system",
                "content": "You are a Nigerian government procurement data extraction specialist. "
                           "Extract structured data from documents. Return ONLY valid JSON.",
            },
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.05,  # Low temperature for deterministic extraction
        "max_tokens": 8192,
    }

    with httpx.Client(timeout=120) as client:
        response = client.post(OPENROUTER_URL, headers=headers, json=payload)
        if response.status_code != 200:
            logger.error(f"OpenRouter error {response.status_code}: {response.text[:1000]}")
            raise ValueError(f"OpenRouter API error ({response.status_code}): {response.text[:300]}")
        response.raise_for_status()
        result = response.json()

    content = result["choices"][0]["message"]["content"]

    # Parse JSON from response
    try:
        parsed = json.loads(content)
    except json.JSONDecodeError:
        # Try to find JSON block in the response
        json_match = re.search(
            r"```(?:json)?\s*(\{.*?\})\s*```", content, re.DOTALL
        )
        if json_match:
            parsed = json.loads(json_match.group(1))
        else:
            raise ValueError(f"LLM returned non-JSON response: {content[:200]}")

    return parsed


def _clean_amount(value) -> Optional[float]:
    """Convert various amount formats to a clean float."""
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        # Remove common symbols and whitespace
        cleaned = re.sub(r"[₦Nn$,€\s]", "", value)
        # Handle shorthand: 500m -> 500000000, 2.5b -> 2500000000
        if re.match(r"^[\d.]+[mbMB]$", cleaned):
            if cleaned[-1].lower() == "m":
                return float(cleaned[:-1]) * 1_000_000
            if cleaned[-1].lower() == "b":
                return float(cleaned[:-1]) * 1_000_000_000
        try:
            return float(cleaned.replace(",", ""))
        except (ValueError, TypeError):
            return None
    return None


def _apply_flags(record: dict) -> dict:
    """Apply flagging rules to a record."""
    flags = []

    # Check amount
    amount = record.get("contract_amount") or record.get("budget_allocated")
    if amount is not None:
        try:
            amt = float(amount)
            if amt > 1_000_000_000:
                flags.append("High-value contract (>N1B)")
            elif amt <= 0:
                flags.append(f"Suspicious amount: {amt}")
            elif amt < 1000 and record.get("project_title"):
                flags.append(f"Suspicious amount: {amt}")
        except (TypeError, ValueError):
            pass

    # Check for missing critical fields in procurement records
    if record.get("contractor_name") is None and record.get("contract_amount") is None:
        if record.get("project_title") or record.get("contract_id"):
            flags.append("Missing critical fields")

    if flags:
        record["flagged"] = True
        record["flag_reason"] = "; ".join(flags)
    else:
        record["flagged"] = False
        record["flag_reason"] = None

    return record


def _normalize_record(
    record: dict,
    source_url: Optional[str] = None,
    data_source: Optional[str] = None,
) -> dict:
    """Normalize a single extracted record."""
    # Clean amount fields
    for amount_field in ["contract_amount", "budget_allocated", "actual_expenditure"]:
        if amount_field in record and record[amount_field] is not None:
            record[amount_field] = _clean_amount(record[amount_field])

    # Ensure source fields
    if source_url and not record.get("source_url"):
        record["source_url"] = source_url
    if data_source and not record.get("data_source"):
        record["data_source"] = data_source

    # Apply flags
    record = _apply_flags(record)

    return record


# ── Main Extraction Function ──

async def extract(
    input_text: str,
    input_type: str = "text",
    source_url: Optional[str] = None,
    data_source: Optional[str] = None,
    api_key: Optional[str] = None,
    model: str = DEFAULT_MODEL,
) -> ExtractionResult:
    """Main extraction pipeline.
    
    Args:
        input_text: The input (raw text, URL, or HTML)
        input_type: "text", "url", "pdf_url", or "html"
        source_url: Explicit source URL override
        data_source: Explicit data source override
        api_key: OpenRouter API key
    
    Returns:
        ExtractionResult with structured records
    """
    if not api_key:
        raise ValueError("OpenRouter API key is required")

    # Step 1: Fetch content if needed
    content = input_text
    actual_type = input_type

    if input_type in ("url", "pdf_url"):
        content, actual_type = await fetch_url_content(input_text)
        if not source_url:
            source_url = input_text
        logger.info(f"Fetched URL: {input_text} ({actual_type}, {len(content)} chars)")

    # Step 2: Detect data source
    if not data_source:
        data_source = detect_data_source(content, source_url)

    # Step 3: Call LLM for extraction
    prompt = _build_extraction_prompt(content, source_url)

    try:
        raw_result = _call_llm(api_key, prompt, model=model)
    except ValueError as e:
        logger.error(f"LLM extraction failed: {e}")
        return ExtractionResult(
            records=[],
            document_type="unknown",
            record_count=0,
            source_url=source_url,
            data_source=data_source,
            warnings=[f"Extraction service unavailable: {str(e)}"],
        )
    except Exception as e:
        logger.error(f"LLM extraction failed: {e}")
        return ExtractionResult(
            records=[],
            document_type="unknown",
            record_count=0,
            source_url=source_url,
            data_source=data_source,
            warnings=[f"Extraction failed: {str(e)}"],
        )

    # Step 4: Parse and normalize records
    document_type = raw_result.get("document_type", "unknown")
    raw_records = raw_result.get("records", [])
    warnings = raw_result.get("warnings", [])

    normalized_records = []
    for raw_record in raw_records:
        try:
            normalized = _normalize_record(raw_record, source_url, data_source)
            if normalized.get("project_title") or normalized.get("contract_id") or \
               normalized.get("mda"):
                normalized_records.append(normalized)
        except Exception as e:
            logger.warning(f"Failed to normalize record: {e}")
            warnings.append(f"Record normalization error: {str(e)}")

    # Step 5: Check for duplicate contract_ids
    seen_ids = {}
    for rec in normalized_records:
        cid = rec.get("contract_id")
        if cid and cid in seen_ids:
            rec["flagged"] = True
            reason = rec.get("flag_reason") or ""
            if reason:
                reason += "; "
            reason += f"Duplicate contract_id: {cid}"
            rec["flag_reason"] = reason
        elif cid:
            seen_ids[cid] = True

    # Step 6: Build result
    pydantic_records = []
    for rec in normalized_records:
        if rec.get("budget_allocated") is not None or rec.get("period"):
            pydantic_records.append(BudgetReport(**rec))
        else:
            pydantic_records.append(ExtractedContract(**rec))

    return ExtractionResult(
        records=pydantic_records,
        document_type=document_type,
        record_count=len(pydantic_records),
        source_url=source_url,
        data_source=data_source,
        warnings=warnings,
    )


# ── Convenience ──

async def extract_from_text(
    text: str,
    source: Optional[str] = None,
    api_key: Optional[str] = None,
    model: str = DEFAULT_MODEL,
) -> ExtractionResult:
    """Extract from raw text."""
    return await extract(text, "text", data_source=source, api_key=api_key, model=model)


async def extract_from_url(
    url: str,
    source: Optional[str] = None,
    api_key: Optional[str] = None,
    model: str = DEFAULT_MODEL,
) -> ExtractionResult:
    """Fetch and extract from a URL (HTML or PDF)."""
    return await extract(url, "url", source_url=url, data_source=source, api_key=api_key, model=model)


async def extract_from_html(
    html: str,
    source_url: Optional[str] = None,
    source: Optional[str] = None,
    api_key: Optional[str] = None,
) -> ExtractionResult:
    """Extract from raw HTML content."""
    return await extract(html, "html", source_url=source_url, data_source=source, api_key=api_key)
