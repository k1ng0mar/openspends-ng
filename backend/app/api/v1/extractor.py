"""
OpenSpends NG — Government Data Extraction API Endpoint

POST /v1/extract — Extract structured procurement/budget data from text, URL, or PDF
POST /v1/extract/text — Extract from raw text
POST /v1/extract/url — Fetch and extract from URL
"""

import logging

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel

from app.services.extractor import (
    extract,
    extract_from_text,
    extract_from_url,
    ExtractionResult,
)
from app.core.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/extract", tags=["Extraction"])


class ExtractRequest(BaseModel):
    """Request body for extraction."""
    input: str
    input_type: str = "text"
    source_url: str | None = None
    data_source: str | None = None


class TextExtractRequest(BaseModel):
    """Request body for text extraction."""
    text: str
    data_source: str | None = None


class URLExtractRequest(BaseModel):
    """Request body for URL extraction."""
    url: str
    data_source: str | None = None


@router.post("", response_model=ExtractionResult)
async def extract_data(body: ExtractRequest):
    """Extract structured procurement/budget data from any input.
    
    Args:
        body.input: Raw text, URL, HTML content, or PDF URL
        body.input_type: "text", "url", "pdf_url", or "html"
        body.source_url: Explicit source URL (overrides auto-detection)
        body.data_source: Explicit data source (overrides auto-detection)
    
    Returns:
        Structured extraction result with records array
    """
    if not settings.effective_extraction_key:
        raise HTTPException(status_code=500, detail="No API key configured for extraction (set EXTRACTION_API_KEY or OPENROUTER_API_KEY)")

    try:
        result = await extract(
            input_text=body.input,
            input_type=body.input_type,
            source_url=body.source_url,
            data_source=body.data_source,
            api_key=settings.effective_extraction_key,
            model=settings.EXTRACTION_MODEL,
        )
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Extraction failed: {e}")
        raise HTTPException(status_code=500, detail=f"Extraction failed: {str(e)}")


@router.post("/text", response_model=ExtractionResult)
async def extract_text(body: TextExtractRequest):
    """Extract structured data from raw text.
    
    Accepts pasted document text, copied table data, or any text content.
    """
    if not settings.effective_extraction_key:
        raise HTTPException(status_code=500, detail="No API key configured for extraction")

    try:
        result = await extract_from_text(
            text=body.text,
            source=body.data_source,
            api_key=settings.effective_extraction_key,
            model=settings.EXTRACTION_MODEL,
        )
        return result
    except Exception as e:
        logger.error(f"Text extraction failed: {e}")
        raise HTTPException(status_code=500, detail=f"Extraction failed: {str(e)}")


@router.post("/url", response_model=ExtractionResult)
async def extract_url(body: URLExtractRequest):
    """Fetch and extract structured data from a URL.
    
    Supports:
    - HTML pages (budget news, procurement portals)
    - PDF documents (budget appropriation bills, audit reports)
    """
    if not settings.effective_extraction_key:
        raise HTTPException(status_code=500, detail="No API key configured for extraction")

    try:
        result = await extract_from_url(
            url=body.url,
            source=body.data_source,
            api_key=settings.effective_extraction_key,
            model=settings.EXTRACTION_MODEL,
        )
        return result
    except Exception as e:
        logger.error(f"URL extraction failed: {e}")
        raise HTTPException(status_code=500, detail=f"Extraction failed: {str(e)}")
