"""
OpenSpends NG — World Bank Projects Ingestion Pipeline

Fetches all World Bank-funded projects in Nigeria via the World Bank
Projects & Operations API.

API: https://search.worldbank.org/api/v2/projects
License: CC-BY-4.0
Scale: Hundreds of projects (1947–present)
"""

import json
import logging
from typing import Optional
from urllib.parse import urlencode

import httpx

from app.ingestion import BaseIngestor, clean_amount, normalize_date

logger = logging.getLogger(__name__)

WORLD_BANK_API = "https://search.worldbank.org/api/v2/projects"
# Fields to fetch
PROJECT_FIELDS = [
    "id", "project_name", "project_abstract", "country_name", "countrycode",
    "sector_name", "sector_code", "theme_name", "theme_code",
    "totalcommamt", "lendprojectcost", "borrower",
    "boardapprovaldate", "closingdate", "status",
    "regionname", "prodline", "prodline_sub",
    "majorsector_percent", "impagency",
    "projectdocs", "url", "projectfinancialtype",
    "grantamt", "commitmentamt",
]


class WorldBankIngestor(BaseIngestor):
    """Ingests World Bank projects for Nigeria."""

    SOURCE_NAME = "world_bank"

    async def fetch(self) -> list[dict]:
        """Fetch all Nigeria projects from the World Bank API."""
        all_projects = []
        page = 1
        total_pages = 1

        async with httpx.AsyncClient(timeout=60, follow_redirects=True) as client:
            while page <= total_pages:
                params = {
                    "countrycode_exact": "NG",
                    "format": "json",
                    "rows": 1000,
                    "page": page,
                    "fl": ",".join(PROJECT_FIELDS),
                }
                url = f"{WORLD_BANK_API}?{urlencode(params)}"

                try:
                    response = await client.get(url)
                    response.raise_for_status()
                    data = response.json()
                except Exception as e:
                    logger.warning(f"[WorldBank] Page {page} failed: {e}")
                    break

                # World Bank API returns dict with nested "projects" key
                if isinstance(data, dict):
                    results = data.get("projects", {})
                    meta_total = int(data.get("total", 0))
                    total_pages = (meta_total // 1000) + 1

                    if isinstance(results, dict):
                        all_projects.extend(results.values())
                        logger.info(f"[WorldBank] Page {page}: {len(results)} projects")

                page += 1

        logger.info(f"[WorldBank] Total projects fetched: {len(all_projects)}")
        return all_projects

    async def transform(self, raw: list[dict]) -> list[dict]:
        """Transform World Bank projects into normalized records."""
        records = []
        seen_ids = set()

        for proj in raw:
            if not isinstance(proj, dict):
                continue

            project_id = proj.get("id", "")
            if not project_id or project_id in seen_ids:
                continue
            seen_ids.add(project_id)

            project_name = proj.get("project_name", "") or ""
            abstract = proj.get("project_abstract", "") or ""

            # Extract state from project abstract (best-effort)
            state_id = self._extract_state(project_name + " " + abstract)

            # Build description combining relevant fields
            sectors = proj.get("sector_name", [])
            if isinstance(sectors, list):
                sector_str = ", ".join(s for s in sectors if s)
            else:
                sector_str = str(sectors) if sectors else ""

            themes = proj.get("theme_name", [])
            if isinstance(themes, list):
                theme_str = ", ".join(t for t in themes if t)
            else:
                theme_str = str(themes) if themes else ""

            description_parts = [abstract, f"Sector: {sector_str}", f"Theme: {theme_str}"]
            description = " | ".join(p for p in description_parts if p)

            # Amounts
            total_commitment = clean_amount(proj.get("totalcommamt"))
            lend_project_cost = clean_amount(proj.get("lendprojectcost"))
            amount = total_commitment or lend_project_cost

            # Dates
            approval_date = normalize_date(proj.get("boardapprovaldate"))
            closing_date = normalize_date(proj.get("closingdate"))

            # Status mapping
            wb_status = (proj.get("status") or "").lower()
            status_map = {
                "active": "in_progress",
                "closed": "completed",
                "dropped": "abandoned",
                "pending": "planned",
                "approved": "awarded",
            }
            status = status_map.get(wb_status, "not_started")

            # Implementation agency (MDA hint)
            impagency = proj.get("impagency", "") or ""

            record = {
                "title": project_name[:500],
                "state_id": state_id,
                "contractor": impagency[:300] if impagency else None,
                "budget_allocated": amount,
                "start_date": approval_date,
                "end_date": closing_date,
                "status": status,
                "source": "World Bank",
            }

            # Only include if we have at least a title
            if record["title"]:
                records.append(record)

        logger.info(f"[WorldBank] Transformed {len(records)} projects")
        return records

    def _extract_state(self, text: str) -> Optional[int]:
        """Try to extract a Nigerian state from project text."""
        text_lower = text.lower()
        # Check for FCT/Abuja first (most common in World Bank projects)
        if "fct" in text_lower or "abuja" in text_lower:
            if any(s in text_lower for s in ["fct", "abuja", "federal capital territory"]):
                return 36

        # Check each state
        states = [
            ("abia", 1), ("adamawa", 2), ("akwa ibom", 3), ("anambra", 4),
            ("bauchi", 5), ("bayelsa", 6), ("benue", 7), ("borno", 8),
            ("cross river", 9), ("delta", 10), ("ebonyi", 11), ("edo", 12),
            ("ekiti", 13), ("enugu", 14), ("gombe", 15), ("imo", 16),
            ("jigawa", 17), ("kaduna", 18), ("kano", 19), ("katsina", 20),
            ("kebbi", 21), ("kogi", 22), ("kwara", 23), ("lagos", 24),
            ("nasarawa", 25), ("niger", 26), ("ogun", 27), ("ondo", 28),
            ("osun", 29), ("oyo", 30), ("plateau", 31), ("rivers", 32),
            ("sokoto", 33), ("taraba", 34), ("yobe", 35), ("zamfara", 37),
        ]
        matches = []
        for name, sid in states:
            if name in text_lower:
                matches.append((sid, name))

        # Return the state that appears first in the text (most likely the project location)
        if matches:
            # Prefer exact word boundary match
            for sid, name in matches:
                import re
                if re.search(rf"\b{name}\b", text_lower):
                    return sid
            return matches[0][0]

        return None

    async def load(self, records: list[dict]) -> dict:
        """Upsert projects into Supabase."""
        result = {"inserted": 0, "updated": 0, "skipped": 0}

        # Only use known columns
        known_cols = {"title", "state_id", "contractor", "budget_allocated",
                      "start_date", "end_date", "status", "source",
                      "description"}
        cleaned = [{k: v for k, v in rec.items() if k in known_cols} for rec in records]

        chunk_size = 100
        for i in range(0, len(cleaned), chunk_size):
            chunk = cleaned[i : i + chunk_size]
            try:
                count = await self.supabase.upsert("projects", chunk)
                result["inserted"] += count
                result["skipped"] += len(chunk) - count
            except Exception as e:
                logger.error(f"[WorldBank] Batch upsert failed: {e}")
                result["skipped"] += len(chunk)

        logger.info(f"[WorldBank] Load complete: {result}")
        return result
