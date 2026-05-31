"""
OpenSpends NG — Ingestion Pipeline Runner

Orchestrates all data source ingestors. Can run individual sources
or all sources in sequence.

Each ingestor follows the same fetch → transform → load pattern
and reports results back to the pipeline_runs table.
"""

import logging
from typing import Optional

from app.ingestion import BaseIngestor
from app.ingestion.nocopo import NocopoIngestor
from app.ingestion.worldbank import WorldBankIngestor
from app.ingestion.iati import IATIIngestor
# Future: from app.ingestion.openafrica import OpenAfricaIngestor
# Future: from app.ingestion.openstates import OpenStatesIngestor
# Future: from app.ingestion.tracka import TrackaIngestor

logger = logging.getLogger(__name__)

# Registry of available ingestors
INGESTORS = {
    "nocopo": NocopoIngestor,
    "world_bank": WorldBankIngestor,
    "iati": IATIIngestor,
}

INGESTOR_DESCRIPTIONS = {
    "nocopo": "NOCOPO OCDS — 17K+ federal contracts (monthly updates)",
    "world_bank": "World Bank Projects — hundreds of Nigeria projects",
    "iati": "IATI Datastore — $5B+ development data, 158+ publishers",
}


def get_available_sources() -> list[dict]:
    """Return list of available data sources with metadata."""
    return [
        {"id": sid, "name": cls.SOURCE_NAME, "description": INGESTOR_DESCRIPTIONS.get(sid, "")}
        for sid, cls in INGESTORS.items()
    ]


async def run_source(source_id: str, supabase_url: str, service_key: str) -> dict:
    """Run a single ingestor by source ID."""
    if source_id not in INGESTORS:
        raise ValueError(f"Unknown source: {source_id}. Available: {list(INGESTORS.keys())}")

    ingestor_class = INGESTORS[source_id]
    ingestor = ingestor_class(supabase_url, service_key)
    result = await ingestor.run_pipeline()
    logger.info(f"[Runner] {source_id}: {result}")
    return result


async def run_all(supabase_url: str, service_key: str) -> dict:
    """Run all available ingestors in sequence."""
    results = {}
    for source_id in INGESTORS:
        try:
            result = await run_source(source_id, supabase_url, service_key)
            results[source_id] = result
        except Exception as e:
            logger.error(f"[Runner] {source_id} failed: {e}")
            results[source_id] = {"source": source_id, "status": "failed", "error": str(e)}
    return results


async def run_selected(sources: list[str], supabase_url: str, service_key: str) -> dict:
    """Run a list of specific ingestors."""
    results = {}
    for source_id in sources:
        try:
            result = await run_source(source_id, supabase_url, service_key)
            results[source_id] = result
        except Exception as e:
            logger.error(f"[Runner] {source_id} failed: {e}")
            results[source_id] = {"source": source_id, "status": "failed", "error": str(e)}
    return results
