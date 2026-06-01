"""
OpenSpends NG — Source Verification API Endpoint

POST /v1/verify       — Verify a batch of extracted records against their source
POST /v1/verify/source — Verify records from a named data source (fetched from DB)
"""

import logging

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel

from app.services.verifier import (
    verify_record,
    verify_batch,
    VerificationResult,
    VerificationReport,
)
from app.core.config import settings
from app.core.supabase_client import SupabaseClient

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/verify", tags=["Verification"])


def get_supabase() -> SupabaseClient:
    return SupabaseClient(
        url=settings.SUPABASE_URL,
        anon_key=settings.SUPABASE_KEY,
        service_key=settings.SUPABASE_SERVICE_KEY,
    )


class VerifyRequest(BaseModel):
    """Request to verify a batch of extracted records."""
    records: list[dict]
    source: str
    source_url: str | None = None
    model: str = "openai/gpt-4o-mini"


class VerifySourceRequest(BaseModel):
    """Request to verify records from a named data source."""
    source: str
    limit: int = 20
    model: str = "openai/gpt-4o-mini"


@router.post("", response_model=VerificationReport)
async def verify_data(body: VerifyRequest):
    """Verify a batch of extracted records against their source.
    
    For each record, the verifier:
    1. Fetches the source URL (or discovers it via web search)
    2. Uses LLM to compare extracted data with source content
    3. Returns per-field verification checks and an overall verdict
    
    If no API key is configured, falls back to basic string matching.
    """
    api_key = settings.effective_extraction_key
    
    if len(body.records) > 100:
        raise HTTPException(status_code=400, detail="Maximum 100 records per verification request")
    
    try:
        report = await verify_batch(
            records=body.records,
            source=body.source,
            api_key=api_key,
            model=body.model,
        )
        return report
    except Exception as e:
        logger.error(f"Verification failed: {e}")
        raise HTTPException(status_code=500, detail=f"Verification failed: {str(e)}")


@router.post("/source", response_model=VerificationReport)
async def verify_source(body: VerifySourceRequest, supabase: SupabaseClient = Depends(get_supabase)):
    """Verify records from a named data source by fetching them from the database.
    
    Fetches up to `limit` records from the database for the given source
    and runs verification on each.
    
    Supported sources: NOCOPO, World Bank, budget_office, tracka
    """
    api_key = settings.effective_extraction_key
    
    # Fetch records from the appropriate table
    records = []
    
    if body.source == "NOCOPO":
        # Fetch from contracts table
        import json
        from app.api.v1.contracts import get_supabase as get_contract_supabase
        
        # Reuse the contract stats logic to fetch sample records
        data = await supabase.get_contracts(
            data_source="NOCOPO",
            limit=body.limit,
            offset=0,
            sort_by="amount",
            sort_order="desc",
        )
        records = [
            {
                "id": c["id"],
                "title": c.get("title"),
                "amount": c.get("amount"),
                "supplier": c.get("supplier"),
                "state_id": c.get("state_id"),
                "status": c.get("status"),
                "procurement_method": c.get("procurement_method"),
                "data_source": "NOCOPO",
            }
            for c in data
        ]
    else:
        # Fetch from projects table
        data = await supabase.get_projects(
            source=body.source,
            limit=body.limit,
            offset=0,
        )
        records = [
            {
                "id": p["id"],
                "title": p.get("title"),
                "amount": p.get("budget_allocated"),
                "supplier": p.get("contractor"),
                "state_id": p.get("state_id"),
                "status": p.get("status"),
                "source": p.get("source"),
            }
            for p in data
        ]
    
    if not records:
        raise HTTPException(status_code=404, detail=f"No records found for source: {body.source}")
    
    try:
        report = await verify_batch(
            records=records,
            source=body.source,
            api_key=api_key,
            model=body.model,
        )
        return report
    except Exception as e:
        logger.error(f"Source verification failed: {e}")
        raise HTTPException(status_code=500, detail=f"Verification failed: {str(e)}")


@router.post("/record", response_model=VerificationResult)
async def verify_single_record(body: VerifyRequest):
    """Verify a single record against source.
    
    More detailed than batch verification — runs full LLM-based
    cross-referencing on one record.
    """
    api_key = settings.effective_extraction_key
    
    if not body.records:
        raise HTTPException(status_code=400, detail="At least one record required")
    
    try:
        result = await verify_record(
            record=body.records[0],
            source=body.source,
            source_url=body.source_url,
            api_key=api_key,
            model=body.model,
        )
        return result
    except Exception as e:
        logger.error(f"Record verification failed: {e}")
        raise HTTPException(status_code=500, detail=f"Verification failed: {str(e)}")
