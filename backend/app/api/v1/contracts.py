"""Contract endpoints for NOCOPO procurement data."""

from fastapi import APIRouter, Depends, Query, HTTPException
from typing import Optional, List

from app.core.config import settings
from app.core.supabase_client import SupabaseClient
from pydantic import BaseModel

router = APIRouter()


class ContractOut(BaseModel):
    id: int
    ocid: str | None = None
    title: str | None = None
    mda_id: int | None = None
    amount: float | None = None
    status: str | None = None
    award_date: str | None = None
    supplier: str | None = None
    procurement_method: str | None = None
    location: str | None = None
    state_id: int | None = None
    data_source: str | None = None
    source_hash: str | None = None


class ContractStats(BaseModel):
    total_contracts: int
    total_amount: float | None = None
    avg_amount: float | None = None
    max_amount: float | None = None
    source_breakdown: list[dict] = []
    status_breakdown: list[dict] = []


def get_supabase() -> SupabaseClient:
    return SupabaseClient(
        url=settings.SUPABASE_URL,
        anon_key=settings.SUPABASE_KEY,
        service_key=settings.SUPABASE_SERVICE_KEY
    )


@router.get("/", response_model=List[ContractOut])
async def list_contracts(
    state_id: Optional[int] = None,
    mda_id: Optional[int] = None,
    status: Optional[str] = None,
    data_source: Optional[str] = None,
    amount_min: Optional[float] = None,
    amount_max: Optional[float] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    sort_by: str = Query("amount", pattern="^(amount|award_date|title)$"),
    sort_order: str = Query("desc", pattern="^(asc|desc)$"),
    supabase: SupabaseClient = Depends(get_supabase),
):
    """List procurement contracts with filters and pagination."""
    offset = (page - 1) * page_size

    contracts_data = await supabase.get_contracts(
        state_id=state_id,
        mda_id=mda_id,
        status=status,
        data_source=data_source,
        amount_min=amount_min,
        amount_max=amount_max,
        search=search,
        limit=page_size,
        offset=offset,
        sort_by=sort_by,
        sort_order=sort_order,
    )

    contracts = []
    for c in contracts_data:
        contracts.append(ContractOut(
            id=c["id"],
            ocid=c.get("ocid"),
            title=c.get("title"),
            mda_id=c.get("mda_id"),
            amount=float(c["amount"]) if c.get("amount") else None,
            status=c.get("status"),
            award_date=c.get("award_date"),
            supplier=c.get("supplier"),
            procurement_method=c.get("procurement_method"),
            location=c.get("location"),
            state_id=c.get("state_id"),
            data_source=c.get("data_source"),
            source_hash=c.get("source_hash"),
        ))

    return contracts


@router.get("/{contract_id}", response_model=ContractOut)
async def get_contract(
    contract_id: int,
    supabase: SupabaseClient = Depends(get_supabase),
):
    """Get full contract detail by ID."""
    c = await supabase.get_contract(contract_id)

    if not c:
        raise HTTPException(status_code=404, detail="Contract not found")

    return ContractOut(
        id=c["id"],
        ocid=c.get("ocid"),
        title=c.get("title"),
        mda_id=c.get("mda_id"),
        amount=float(c["amount"]) if c.get("amount") else None,
        status=c.get("status"),
        award_date=c.get("award_date"),
        supplier=c.get("supplier"),
        procurement_method=c.get("procurement_method"),
        location=c.get("location"),
        state_id=c.get("state_id"),
        data_source=c.get("data_source"),
        source_hash=c.get("source_hash"),
    )


@router.get("/stats", response_model=ContractStats)
async def get_contract_stats(
    supabase: SupabaseClient = Depends(get_supabase),
):
    """Get aggregate statistics for contracts."""
    stats = await supabase.get_contract_stats()

    return ContractStats(
        total_contracts=stats.get("total", 0),
        total_amount=stats.get("total_amount"),
        avg_amount=stats.get("avg_amount"),
        max_amount=stats.get("max_amount"),
        source_breakdown=stats.get("source_breakdown", []),
        status_breakdown=stats.get("status_breakdown", []),
    )
