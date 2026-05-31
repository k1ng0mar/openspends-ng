"""
OpenSpends NG — Data Ingestion Framework

Base classes and utilities for ingesting data from external sources
into the OpenSpends NG database via Supabase REST API.

Each ingestor extends BaseIngestor and implements:
- fetch(): Download/retrieve raw data from source
- transform(): Convert to normalized records
- load(): Upsert into Supabase
"""

import hashlib
import json
import logging
from datetime import datetime, date
from typing import Optional, Any

import httpx

logger = logging.getLogger(__name__)


class PipelineRun:
    """Tracks a pipeline execution. Writes to pipeline_runs table."""

    def __init__(self, source: str, supabase: "SupabaseClient"):
        self.source = source
        self.supabase = supabase
        self.run_id: Optional[int] = None
        self.started_at = datetime.utcnow()
        self.records_found = 0
        self.records_inserted = 0
        self.records_updated = 0
        self.records_skipped = 0

    async def start(self):
        """Create a pipeline run record."""
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                f"{self.supabase.url}/rest/v1/pipeline_runs",
                headers=self.supabase._headers(use_service=True),
                json={
                    "source": self.source,
                    "status": "running",
                    "started_at": self.started_at.isoformat(),
                },
            )
            if response.status_code == 201:
                data = response.json()
                self.run_id = data[0]["id"] if isinstance(data, list) else data.get("id")
            else:
                # Pipeline runs table might not exist or use different schema
                logger.warning(f"Could not create pipeline run: {response.status_code}")
                self.run_id = None

    async def finish(self, status: str = "success", error: Optional[str] = None):
        """Mark pipeline run as finished."""
        if not self.run_id:
            return
        async with httpx.AsyncClient(timeout=30) as client:
            await client.patch(
                f"{self.supabase.url}/rest/v1/pipeline_runs?id=eq.{self.run_id}",
                headers=self.supabase._headers(use_service=True),
                json={
                    "status": status,
                    "finished_at": datetime.utcnow().isoformat(),
                    "records_found": self.records_found,
                    "records_inserted": self.records_inserted,
                    "records_updated": self.records_updated,
                    "records_skipped": self.records_skipped,
                    "error_message": error,
                },
            )


def compute_hash(*parts: str) -> str:
    """Compute a SHA-256 hash from parts for dedup."""
    return hashlib.sha256("|".join(str(p) for p in parts).encode()).hexdigest()


def clean_amount(val: Any) -> Optional[float]:
    """Convert various amount formats to float or None."""
    if val is None:
        return None
    if isinstance(val, (int, float)):
        return float(val)
    if isinstance(val, str):
        cleaned = val.replace(",", "").replace("₦", "").replace("N", "").strip()
        try:
            return float(cleaned)
        except (ValueError, TypeError):
            return None
    return None


def normalize_date(val: Any) -> Optional[str]:
    """Convert various date formats to ISO date string or None."""
    if val is None:
        return None
    if isinstance(val, date):
        return val.isoformat()
    if isinstance(val, datetime):
        return val.date().isoformat()
    if isinstance(val, str):
        from dateutil import parser as dateparser
        try:
            return dateparser.parse(val).date().isoformat()
        except Exception:
            return val[:10] if len(val) >= 10 else None
    return None


class BaseIngestor:
    """Base class for all data source ingestors."""

    SOURCE_NAME = "base"

    def __init__(self, supabase_url: str, service_key: str):
        self.supabase = SupabaseClient(supabase_url, "", service_key)
        self.run: Optional[PipelineRun] = None
        self.http = httpx.Client(timeout=120, follow_redirects=True)

    async def fetch(self) -> Any:
        """Download raw data from the source. Override per ingestor."""
        raise NotImplementedError

    async def transform(self, raw: Any) -> list[dict]:
        """Convert raw data into normalized records. Override per ingestor."""
        raise NotImplementedError

    async def load(self, records: list[dict]) -> dict:
        """Upsert records into Supabase. Override per ingestor."""
        raise NotImplementedError

    async def run_pipeline(self) -> dict:
        """Execute the full fetch → transform → load pipeline."""
        self.run = PipelineRun(self.SOURCE_NAME, self.supabase)
        await self.run.start()

        try:
            logger.info(f"[{self.SOURCE_NAME}] Fetching data...")
            raw = await self.fetch()
            self.run.records_found = len(raw) if isinstance(raw, list) else 1

            logger.info(f"[{self.SOURCE_NAME}] Transforming {self.run.records_found} records...")
            records = await self.transform(raw)

            logger.info(f"[{self.SOURCE_NAME}] Loading {len(records)} records...")
            result = await self.load(records)

            self.run.records_inserted = result.get("inserted", 0)
            self.run.records_updated = result.get("updated", 0)
            self.run.records_skipped = result.get("skipped", 0)

            await self.run.finish("success")
            return {
                "source": self.SOURCE_NAME,
                "found": self.run.records_found,
                "inserted": self.run.records_inserted,
                "updated": self.run.records_updated,
                "skipped": self.run.records_skipped,
            }

        except Exception as e:
            logger.error(f"[{self.SOURCE_NAME}] Pipeline failed: {e}")
            await self.run.finish("failed", str(e))
            return {
                "source": self.SOURCE_NAME,
                "status": "failed",
                "error": str(e),
            }
        finally:
            self.http.close()

    def resolve_mda_id(self, mda_name: str, state_id: Optional[int] = None) -> Optional[int]:
        """Resolve or create an MDA by name. Caches lookups."""
        # Simplified — actual implementation queries Supabase
        # This is a placeholder; subclasses can override
        return None

    def resolve_state_id(self, state_name: str) -> Optional[int]:
        """Resolve a state name to its ID. Caches lookups."""
        # Simplified — actual implementation should query Supabase states
        STATE_MAP = {
            "abia": 1, "adamawa": 2, "akwa ibom": 3, "anambra": 4,
            "bauchi": 5, "bayelsa": 6, "benue": 7, "borno": 8,
            "cross river": 9, "delta": 10, "ebonyi": 11, "edo": 12,
            "ekiti": 13, "enugu": 14, "gombe": 15, "imo": 16,
            "jigawa": 17, "kaduna": 18, "kano": 19, "katsina": 20,
            "kebbi": 21, "kogi": 22, "kwara": 23, "lagos": 24,
            "nasarawa": 25, "niger": 26, "ogun": 27, "ondo": 28,
            "osun": 29, "oyo": 30, "plateau": 31, "rivers": 32,
            "sokoto": 33, "taraba": 34, "yobe": 35, "zamfara": 35,
            "fct": 36, "fct abuja": 36, "abuja": 36,
            "federal capital territory": 36,
        }
        if not state_name:
            return None
        key = state_name.strip().lower()
        # Try direct match
        if key in STATE_MAP:
            return STATE_MAP[key]
        # Try partial match
        for name, sid in STATE_MAP.items():
            if name in key or key in name:
                return sid
        return None


class SupabaseClient:
    """Minimal Supabase REST client for ingestion writes."""

    def __init__(self, url: str, anon_key: str, service_key: str):
        self.url = url.rstrip("/")
        self.anon_key = anon_key
        self.service_key = service_key

    def _headers(self, use_service: bool = False) -> dict:
        key = self.service_key if use_service else self.anon_key
        return {
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "Prefer": "return=minimal",
        }

    async def upsert(self, table: str, records: list[dict], conflict_col: str = "id") -> int:
        """Insert records into Supabase. Returns count inserted."""
        if not records:
            return 0

        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(
                f"{self.url}/rest/v1/{table}",
                headers={
                    **self._headers(use_service=True),
                    "Prefer": "return=minimal",
                },
                json=records,
            )
            if response.status_code in (200, 201, 204):
                return len(records)

            # Fallback: try one at a time
            logger.warning(f"Batch insert failed ({response.status_code}), trying one-by-one...")
            return await self._upsert_one_by_one(table, records, conflict_col)

    async def _upsert_one_by_one(self, table: str, records: list[dict], conflict_col: str) -> int:
        """Fallback: upsert one record at a time."""
        count = 0
        async with httpx.AsyncClient(timeout=30) as client:
            for rec in records:
                try:
                    resp = await client.post(
                        f"{self.url}/rest/v1/{table}",
                        headers={
                            **self._headers(use_service=True),
                            "Prefer": "resolution=merge-duplicates,return=minimal",
                        },
                        params={"on_conflict": conflict_col},
                        json=rec,
                    )
                    if resp.status_code in (200, 201, 204):
                        count += 1
                    else:
                        logger.warning(f"Upsert failed for {table}: {resp.status_code} - {resp.text[:100]}")
                except Exception as e:
                    logger.warning(f"Upsert error for {table}: {e}")
        return count

    async def select(self, table: str, column: str, value: Any) -> list[dict]:
        """Simple select query."""
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.get(
                f"{self.url}/rest/v1/{table}",
                headers=self._headers(use_service=True),
                params={column: f"eq.{value}", "select": "*"},
            )
            if response.status_code == 200:
                return response.json()
            return []

    async def select_all(self, table: str, select: str = "*") -> list[dict]:
        """Fetch all rows from a table."""
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.get(
                f"{self.url}/rest/v1/{table}",
                headers=self._headers(use_service=True),
                params={"select": select},
            )
            if response.status_code == 200:
                return response.json()
            return []

    async def count(self, table: str) -> int:
        """Count rows in a table."""
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.get(
                f"{self.url}/rest/v1/{table}",
                headers=self._headers(use_service=True),
                params={"select": "count"},
            )
            if response.status_code == 200:
                data = response.json()
                return data[0]["count"] if data else 0
            return 0
