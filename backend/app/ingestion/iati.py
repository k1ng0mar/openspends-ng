"""
OpenSpends NG — IATI Datastore Ingestion Pipeline

Fetches development cooperation data for Nigeria from the IATI Datastore.

Data source: IATI Datastore Classic (Code for IATI)
API: https://datastore.codeforiati.org
License: Open data (varies by publisher, mostly CC-BY)
Scale: 158+ publishers, $5B+ in Nigerian activities
"""

import csv
import io
import logging
from typing import Optional
from urllib.parse import urlencode

import httpx

from app.ingestion import BaseIngestor, clean_amount, normalize_date

logger = logging.getLogger(__name__)

IATI_DATASTORE = "https://datastore.codeforiati.org/api/1/access"


class IATIIngestor(BaseIngestor):
    """Ingests IATI data for Nigeria."""

    SOURCE_NAME = "iati"

    async def fetch(self) -> list[dict]:
        """Fetch all IATI activities and transactions for Nigeria."""
        all_activities = []

        async with httpx.AsyncClient(timeout=120, follow_redirects=True) as client:
            # Fetch activities CSV
            params = {"recipient-country": "NG"}
            url = f"{IATI_DATASTORE}/activity.csv?{urlencode(params)}"

            try:
                response = await client.get(url)
                response.raise_for_status()
                activities = self._parse_csv(response.text)

                # Also fetch transaction data
                tx_url = f"{IATI_DATASTORE}/transaction.csv?{urlencode(params)}"
                tx_response = await client.get(tx_url)
                tx_response.raise_for_status()
                transactions = self._parse_csv(tx_response.text)

                logger.info(f"[IATI] {len(activities)} activities, {len(transactions)} transactions")

                # Merge transaction data into activities
                all_activities = self._merge(activities, transactions)

            except Exception as e:
                logger.warning(f"[IATI] Fetch failed: {e}")
                raise

        return all_activities

    def _parse_csv(self, text: str) -> list[dict]:
        """Parse CSV text into list of dicts."""
        reader = csv.DictReader(io.StringIO(text))
        return list(reader)

    def _merge(self, activities: list[dict], transactions: list[dict]) -> list[dict]:
        """Merge transaction amounts into activities."""
        # Group transactions by activity ID
        tx_by_activity = {}
        for tx in transactions:
            aid = tx.get("activity_id", "")
            if aid:
                if aid not in tx_by_activity:
                    tx_by_activity[aid] = []
                tx_by_activity[aid].append(tx)

        # Merge
        for activity in activities:
            aid = activity.get("activity_id", "")
            if aid in tx_by_activity:
                txs = tx_by_activity[aid]
                total_transaction = sum(
                    clean_amount(t.get("value")) or 0 for t in txs
                )
                activity["_total_transactions"] = total_transaction
                activity["_transaction_count"] = len(txs)

        return activities

    async def transform(self, raw: list[dict]) -> list[dict]:
        """Transform IATI activities into normalized records."""
        records = []
        seen_ids = set()

        for act in raw:
            if not isinstance(act, dict):
                continue

            activity_id = act.get("activity_id", "") or act.get("iati_identifier", "")
            if not activity_id or activity_id in seen_ids:
                continue
            seen_ids.add(activity_id)

            title = (
                act.get("title", "")
                or act.get("activity_name", "")
                or ""
            )

            description = (
                act.get("description", "")
                or act.get("activity_description", "")
                or ""
            )

            # Amount: use budget or transaction value
            budget_value = clean_amount(act.get("budget_value"))
            total_tx = act.get("_total_transactions")
            amount = budget_value or (total_tx if total_tx else None)

            # Dates
            start_date = normalize_date(
                act.get("start_actual") or act.get("start_planned")
            )
            end_date = normalize_date(
                act.get("end_actual") or act.get("end_planned")
            )

            # Status
            status_map = {
                "implementation": "in_progress",
                "completion": "completed",
                "post-completion": "completed",
                "cancelled": "abandoned",
                "suspended": "abandoned",
                "planned": "planned",
            }
            iati_status = (act.get("activity_status") or "").lower()
            status = status_map.get(iati_status, "not_started")

            # Reporting org (could be MDA hint)
            reporting_org = act.get("reporting_org") or act.get("reporting_organisation", "")

            # Sector
            sector = act.get("sector", "") or act.get("sector_name", "")

            # Recipient country/region
            recipient_region = act.get("recipient_region", "") or act.get("recipient_region_code", "")

            record = {
                "title": title[:500] if title else activity_id[:500],
                "state_id": None,
                "contractor": reporting_org[:300] if reporting_org else None,
                "budget_allocated": amount,
                "start_date": start_date,
                "end_date": end_date,
                "status": status,
                "source": "IATI",
            }

            records.append(record)

        logger.info(f"[IATI] Transformed {len(records)} activities")
        return records

    async def load(self, records: list[dict]) -> dict:
        """Upsert IATI records into projects table."""
        result = {"inserted": 0, "updated": 0, "skipped": 0}

        # Only use known columns
        known_cols = {"title", "contractor", "budget_allocated",
                      "start_date", "end_date", "status", "source"}
        cleaned = [{k: v for k, v in rec.items() if k in known_cols} for rec in records]

        chunk_size = 100
        for i in range(0, len(cleaned), chunk_size):
            chunk = cleaned[i : i + chunk_size]
            try:
                count = await self.supabase.upsert("projects", chunk)
                result["inserted"] += count
                result["skipped"] += len(chunk) - count
            except Exception as e:
                logger.error(f"[IATI] Batch upsert failed: {e}")
                result["skipped"] += len(chunk)

        logger.info(f"[IATI] Load complete: {result}")
        return result
