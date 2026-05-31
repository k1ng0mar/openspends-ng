"""
OpenSpends NG — Ingestion Pipeline API Endpoint

Triggers data ingestion from external sources.

GET  /v1/ingestion/sources — List available sources
POST /v1/ingestion/run — Run one or more sources
POST /v1/ingestion/run/all — Run all sources
"""

import logging

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.core.config import settings
from app.ingestion.runner import (
    run_source,
    run_all,
    run_selected,
    get_available_sources,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/ingestion", tags=["Ingestion"])


class RunRequest(BaseModel):
    """Request to run a specific source."""
    source: str


class RunMultipleRequest(BaseModel):
    """Request to run multiple sources."""
    sources: list[str]


@router.get("/sources")
async def list_sources():
    """List available data sources that can be ingested."""
    return {
        "sources": get_available_sources(),
        "supabase_url": settings.SUPABASE_URL,
    }


@router.post("/run")
async def run_single_source(body: RunRequest):
    """Run a single data source ingestion pipeline."""
    if not settings.SUPABASE_SERVICE_KEY:
        raise HTTPException(status_code=500, detail="SUPABASE_SERVICE_KEY not configured")

    try:
        result = await run_source(
            body.source,
            settings.SUPABASE_URL,
            settings.SUPABASE_SERVICE_KEY,
        )
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Ingestion failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/run/all")
async def run_all_sources():
    """Run all available data source ingestion pipelines."""
    if not settings.SUPABASE_SERVICE_KEY:
        raise HTTPException(status_code=500, detail="SUPABASE_SERVICE_KEY not configured")

    try:
        results = await run_all(
            settings.SUPABASE_URL,
            settings.SUPABASE_SERVICE_KEY,
        )
        return {"results": results}
    except Exception as e:
        logger.error(f"Full ingestion failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/run/selected")
async def run_selected_sources(body: RunMultipleRequest):
    """Run multiple selected data source ingestion pipelines."""
    if not settings.SUPABASE_SERVICE_KEY:
        raise HTTPException(status_code=500, detail="SUPABASE_SERVICE_KEY not configured")

    try:
        results = await run_selected(
            body.sources,
            settings.SUPABASE_URL,
            settings.SUPABASE_SERVICE_KEY,
        )
        return {"results": results}
    except Exception as e:
        logger.error(f"Selected ingestion failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))
