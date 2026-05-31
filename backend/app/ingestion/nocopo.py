"""
OpenSpends NG — NOCOPO OCDS Ingestion Pipeline

Downloads and ingests the full Nigerian Open Contracting Data Standard
(NOCOPO) dataset from the OCP Data Registry.

Covers:
- Federal level: publication #64 (17,041 contracts from May 2021–May 2026)
- Ebonyi State: publication #86
- Anambra State: publication #127

Data format: OCDS JSONL (jsonl.gz)
License: PDDL (Public Domain — no restrictions)
Update frequency: Monthly
"""

import gzip
import json
import logging
import re
from datetime import datetime
from typing import Optional, Any
from urllib.parse import urlencode

import httpx

from app.ingestion import BaseIngestor, clean_amount, normalize_date

logger = logging.getLogger(__name__)


# ── OCDS Publication URLs ──

OCDS_PUBLICATIONS = {
    "nocopo_federal": {
        "name": "NOCOPO Federal (BPP)",
        "url": "https://data.open-contracting.org/en/publication/64/download",
        "years": [2021, 2022, 2023, 2024, 2025, 2026],
        "date_range": "2021-05 – 2026-05",
        "estimated_contracts": 17041,
    },
    "nocopo_ebonyi": {
        "name": "Ebonyi State e-Procurement",
        "url": "https://data.open-contracting.org/en/publication/86/download",
        "years": [],  # Download full only
        "date_range": "2020-04 – 2025-04",
        "estimated_contracts": 500,
    },
    "nocopo_anambra": {
        "name": "Anambra State e-Procurement",
        "url": "https://data.open-contracting.org/en/publication/127/download",
        "years": [],
        "date_range": "active",
        "estimated_contracts": 500,
    },
}

# Naira-denominated currency codes
NAIRA_CURRENCIES = {"NGN"}


class NocopoIngestor(BaseIngestor):
    """Ingests NOCOPO OCDS contract data."""

    SOURCE_NAME = "nocopo"

    def __init__(self, supabase_url: str, service_key: str):
        super().__init__(supabase_url, service_key)
        self._mda_cache: dict[str, Optional[int]] = {}
        self._state_cache: dict[str, Optional[int]] = {}

    # ── Fetch ──

    async def fetch(self) -> list[dict]:
        """Download all OCDS releases from available publications."""
        all_releases = []

        for pub_key, pub in OCDS_PUBLICATIONS.items():
            logger.info(f"[NOCOPO] Fetching {pub['name']}...")
            releases = await self._fetch_publication(pub)
            logger.info(f"[NOCOPO] Got {len(releases)} releases from {pub['name']}")
            all_releases.extend(releases)

        logger.info(f"[NOCOPO] Total releases fetched: {len(all_releases)}")
        return all_releases

    async def _fetch_publication(self, pub: dict) -> list[dict]:
        """Download all JSONL files for a publication (yearly files + full)."""
        releases = []

        async with httpx.AsyncClient(timeout=300, follow_redirects=True) as client:
            # Try yearly files first
            for year in pub.get("years", []):
                url = f"{pub['url']}/download?name={year}.jsonl.gz"
                try:
                    data = await self._download_jsonl(client, url)
                    if data:
                        logger.info(f"  {year}: {len(data)} releases")
                        releases.extend(data)
                except Exception as e:
                    logger.warning(f"  {year}: failed ({e})")

            # If no yearly files worked or none configured, try full dump
            if not releases:
                url = f"{pub['url']}/download?name=full.jsonl.gz"
                try:
                    data = await self._download_jsonl(client, url)
                    if data:
                        logger.info(f"  full: {len(data)} releases")
                        releases.extend(data)
                except Exception as e:
                    logger.warning(f"  full: failed ({e})")

        return releases

    async def _download_jsonl(self, client: httpx.AsyncClient, url: str) -> list[dict]:
        """Download and decompress a JSONL.GZ file, returning parsed releases."""
        response = await client.get(url)
        response.raise_for_status()

        # Decompress gzip
        try:
            raw = gzip.decompress(response.content)
        except Exception:
            # Maybe not gzipped
            raw = response.content

        # Parse JSONL (one JSON object per line)
        releases = []
        for line in raw.decode("utf-8").splitlines():
            line = line.strip()
            if line:
                try:
                    releases.append(json.loads(line))
                except json.JSONDecodeError:
                    continue

        return releases

    # ── Transform ──

    async def transform(self, raw_releases: list[dict]) -> list[dict]:
        """Convert OCDS releases into normalized contract records."""
        records = []
        seen_ocids = set()

        for release in raw_releases:
            try:
                record = self._transform_release(release)
                if record and record.get("ocid") not in seen_ocids:
                    seen_ocids.add(record["ocid"])
                    records.append(record)
            except Exception as e:
                logger.debug(f"Failed to transform release: {e}")
                continue

        logger.info(f"[NOCOPO] Transformed {len(records)} unique contracts from {len(raw_releases)} releases")
        return records

    def _transform_release(self, release: dict) -> Optional[dict]:
        """Transform a single OCDS release into a normalized contract record."""
        ocid = release.get("ocid", "")
        if not ocid:
            return None

        # Extract buyer (MDA)
        buyer = release.get("buyer", {})
        buyer_name = None
        if isinstance(buyer, dict):
            buyer_name = buyer.get("name") or buyer.get("identifier", {}).get("legalName")
        elif isinstance(buyer, list) and buyer:
            buyer_name = buyer[0].get("name")

        # Extract awards / contracts
        awards = release.get("awards", [])
        contracts = release.get("contracts", [])
        planning = release.get("planning", {})
        tender = release.get("tender", {})

        # Use awards if available, fall back to contracts, then tender
        source_items = awards or contracts or ([tender] if tender.get("id") else [])

        if not source_items:
            # Just use the release-level info
            source_items = [release]

        records = []
        for item in source_items:
            if isinstance(item, str):
                continue

            # Supplier / contractor
            suppliers = item.get("suppliers", []) or item.get("tenderers", [])
            supplier_name = None
            if suppliers and isinstance(suppliers, list):
                supplier = suppliers[0]
                if isinstance(supplier, dict):
                    supplier_name = supplier.get("name") or supplier.get("identifier", {}).get("legalName")

            # Amount
            value = item.get("value", {}) or release.get("value", {})
            amount = None
            currency = None
            if isinstance(value, dict):
                currency = value.get("currency")
                amount = clean_amount(value.get("amount"))

            # Only include NGN amounts
            if amount is not None and currency and currency not in NAIRA_CURRENCIES:
                continue

            # Title
            title = (
                item.get("title")
                or item.get("description")
                or release.get("title")
                or release.get("description", "")
            )

            # Status
            status = item.get("status") or release.get("status", "")

            # Date
            award_date = item.get("date") or item.get("awardDate") or release.get("date")

            # Procurement method
            proc_method = tender.get("procurementMethod") or release.get("procurementMethod")

            # Location / delivery address
            delivery_addresses = item.get("deliveryAddresses", [])
            location = None
            state_id = None
            if delivery_addresses:
                addr = delivery_addresses[0] if isinstance(delivery_addresses, list) else delivery_addresses
                if isinstance(addr, dict):
                    location = (
                        addr.get("locality") or
                        addr.get("region") or
                        addr.get("countryName")
                    )
                    # Try to resolve state from locality/region
                    state_id = self.resolve_state_id(location)

            # If no location from delivery address, try from item/contract description
            if not state_id and title:
                for state_name in [
                    "abia", "adamawa", "akwa ibom", "anambra", "bauchi", "bayelsa",
                    "benue", "borno", "cross river", "delta", "ebonyi", "edo",
                    "ekiti", "enugu", "gombe", "imo", "jigawa", "kaduna", "kano",
                    "katsina", "kebbi", "kogi", "kwara", "lagos", "nasarawa",
                    "niger", "ogun", "ondo", "osun", "oyo", "plateau", "rivers",
                    "sokoto", "taraba", "yobe", "zamfara", "fct",
                ]:
                    if state_name in title.lower():
                        state_id = self.resolve_state_id(state_name)
                        break

            # Resolve MDA
            mda_id = self.resolve_mda_id(buyer_name or "")

            # Build record for `contracts` table
            record = {
                "ocid": ocid,
                "title": (title or "")[:500] if title else "",
                "mda_id": mda_id,
                "amount": amount,
                "status": (status or "")[:50] if status else None,
                "award_date": normalize_date(award_date),
                "supplier": (supplier_name or "")[:300] if supplier_name else None,
                "procurement_method": (proc_method or "")[:50] if proc_method else None,
                "location": (location or "")[:200] if location else None,
                "state_id": state_id,
                "source_data": json.dumps(release, ensure_ascii=False)[:5000],
                "source_hash": compute_hash(ocid),
                "data_source": "NOCOPO",
            }

            records.append(record)

        return records[0] if records else None

    # ── MDA / State Resolution ──

    def resolve_mda_id(self, mda_name: str) -> Optional[int]:
        """Resolve MDA name to ID with caching."""
        if not mda_name:
            return None

        key = mda_name.strip().lower()
        if key in self._mda_cache:
            return self._mda_cache[key]

        # Common Nigerian MDA name mappings (federal)
        MDA_MAP = {
            "federal ministry of works": 5,
            "federal ministry of works & housing": 5,
            "ministry of works": 5,
            "federal ministry of health": 2,
            "ministry of health": 2,
            "federal ministry of education": 3,
            "ministry of education": 3,
            "federal ministry of defence": 4,
            "ministry of defence": 4,
            "federal ministry of finance": 1,
            "ministry of finance": 1,
            "federal ministry of agriculture": 6,
            "ministry of agriculture": 6,
            "federal ministry of transportation": 7,
            "ministry of transportation": 7,
            "federal ministry of power": 8,
            "ministry of power": 8,
            "federal ministry of water resources": 9,
            "ministry of water resources": 9,
            "federal ministry of aviation": 10,
            "ministry of aviation": 10,
        }

        # Try exact match first
        for name, mda_id in MDA_MAP.items():
            if name in key or key in name:
                self._mda_cache[key] = mda_id
                return mda_id

        self._mda_cache[key] = None
        return None

    # ── Load ──

    async def load(self, records: list[dict]) -> dict:
        """Upsert contracts into Supabase."""
        result = {"inserted": 0, "updated": 0, "skipped": 0}

        # Strip unknown columns to match Supabase schema
        known_cols = {"ocid", "title", "mda_id", "amount", "status",
                      "award_date", "supplier", "source_data",
                      "procurement_method", "location", "state_id",
                      "source_hash", "data_source"}
        cleaned = []
        for rec in records:
            cleaned.append({k: v for k, v in rec.items() if k in known_cols})

        # Split into chunks of 100 for Supabase batch upsert
        chunk_size = 100
        for i in range(0, len(cleaned), chunk_size):
            chunk = cleaned[i : i + chunk_size]
            try:
                count = await self.supabase.upsert("contracts", chunk)
                result["inserted"] += count
                result["skipped"] += len(chunk) - count
            except Exception as e:
                logger.error(f"[NOCOPO] Batch upsert failed: {e}")
                result["skipped"] += len(chunk)

        # Also create project records for map visualization
        project_known_cols = {"title", "state_id", "contractor",
                              "budget_allocated", "status", "source"}
        project_records = []
        for rec in records:
            if rec.get("title") and rec.get("state_id"):
                proj = {k: v for k, v in {
                    "title": rec["title"][:500],
                    "state_id": rec["state_id"],
                    "contractor": rec.get("supplier"),
                    "budget_allocated": rec.get("amount"),
                    "status": self._map_status(rec.get("status", "")),
                    "source": "NOCOPO",
                }.items() if k in project_known_cols}
                project_records.append(proj)

        if project_records:
            try:
                pcount = await self.supabase.upsert("projects", project_records)
                result["project_records_created"] = pcount
            except Exception as e:
                logger.warning(f"[NOCOPO] Project upsert failed: {e}")

        logger.info(f"[NOCOPO] Load complete: {result}")
        return result

    def _map_status(self, ocds_status: str) -> str:
        """Map OCDS status to OpenSpends project status."""
        mapping = {
            "active": "in_progress",
            "awarded": "awarded",
            "complete": "completed",
            "completed": "completed",
            "cancelled": "abandoned",
            "terminated": "abandoned",
            "planned": "planned",
            "pending": "planned",
        }
        return mapping.get(ocds_status.lower().strip(), "not_started")
