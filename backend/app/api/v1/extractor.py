"""
OpenSpends NG — Government Data Extraction API Endpoint

POST /v1/extract — Extract structured procurement/budget data from text, URL, or PDF
POST /v1/extract/text — Extract from raw text
POST /v1/extract/url — Fetch and extract from URL
"""

import logging

from fastapi import APIRouter, HTTPException, Depends

from app.services.extractor import (
    extract,
    extract_from_text,
    extract_from_url,
    ExtractionResult,
)
from app.core.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/extract", tags=["Extraction"])


@router.post("", response_model=ExtractionResult)
async def extract_data(
    input: str,
    input_type: str = "text",
    source_url: str | None = None,
    data_source: str | None = None,
):
    """Extract structured procurement/budget data from any input.
    
    Args:
        input: Raw text, URL, HTML content, or PDF URL
        input_type: "text", "url", "pdf_url", or "html"
        source_url: Explicit source URL (overrides auto-detection)
        data_source: Explicit data source (overrides auto-detection)
    
    Returns:
        Structured extraction result with records array
    """
    if not settings.OPENROUTER_API_KEY:
        raise HTTPException(status_code=500, detail="OPENROUTER_API_KEY not configured")

    try:
        result = await extract(
            input_text=input,
            input_type=input_type,
            source_url=source_url,
            data_source=data_source,
            api_key=settings.OPENROUTER_API_KEY,
        )
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Extraction failed: {e}")
        raise HTTPException(status_code=500, detail=f"Extraction failed: {str(e)}")


@router.post("/text", response_model=ExtractionResult)
async def extract_text(
    text: str,
    data_source: str | None = None,
):
    """Extract structured data from raw text.
    
    Accepts pasted document text, copied table data, or any text content.
    """
    if not settings.OPENROUTER_API_KEY:
        raise HTTPException(status_code=500, detail="OPENROUTER_API_KEY not configured")

    try:
        result = await extract_from_text(
            text=text,
            source=data_source,
            api_key=settings.OPENROUTER_API_KEY,
        )
        return result
    except Exception as e:
        logger.error(f"Text extraction failed: {e}")
        raise HTTPException(status_code=500, detail=f"Extraction failed: {str(e)}")


@router.post("/url", response_model=ExtractionResult)
async def extract_url(
    url: str,
    data_source: str | None = None,
):
    """Fetch and extract structured data from a URL.
    
    Supports:
    - HTML pages (budget news, procurement portals)
    - PDF documents (budget appropriation bills, audit reports)
    """
    if not settings.OPENROUTER_API_KEY:
        raise HTTPException(status_code=500, detail="OPENROUTER_API_KEY not configured")

    try:
        result = await extract_from_url(
            url=url,
            source=data_source,
            api_key=settings.OPENROUTER_API_KEY,
        )
        return result
    except Exception as e:
        logger.error(f"URL extraction failed: {e}")
        raise HTTPException(status_code=500, detail=f"Extraction failed: {str(e)}")
