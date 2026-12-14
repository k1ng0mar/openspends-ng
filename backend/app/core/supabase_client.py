"""Supabase REST API client for database operations."""

import httpx
from typing import Optional, List, Dict, Any


class SupabaseClient:
    """Client for Supabase REST API operations."""
    
    def __init__(self, url: str, anon_key: str, service_key: str):
        self.url = url.rstrip("/")
        self.anon_key = anon_key
        self.service_key = service_key
        
    def _headers(self, use_service: bool = False) -> dict:
        key = self.service_key if use_service else self.anon_key
        return {
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json"
        }

    def _count_headers(self, use_service: bool = False) -> dict:
        # PostgREST needs Prefer: count=exact for select=count queries
        headers = self._headers(use_service)
        headers["Prefer"] = "count=exact"
        return headers
    
    async def get_projects(
        self,
        state_id: Optional[int] = None,
        status: Optional[str] = None,
        mda_id: Optional[int] = None,
        source: Optional[str] = None,
        has_location: Optional[bool] = None,
        limit: int = 20,
        offset: int = 0
    ) -> List[Dict[str, Any]]:
        """Fetch projects from Supabase REST API."""
        params = {
            "select": "id,title,mda_id,state_id,lga_id,contractor,start_date,end_date,status,budget_allocated,spent,latitude,longitude,source,embedding",
            "limit": limit,
            "offset": offset
        }
        
        if state_id:
            params["state_id"] = f"eq.{state_id}"
        if status:
            params["status"] = f"eq.{status}"
        if mda_id:
            params["mda_id"] = f"eq.{mda_id}"
        if source:
            params["source"] = f"eq.{source}"
        if has_location:
            params["latitude"] = "not.is.null"
        
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.url}/rest/v1/projects",
                headers=self._headers(),
                params=params
            )
            response.raise_for_status()
            return response.json()
    
    async def get_project(self, project_id: int) -> Optional[Dict[str, Any]]:
        """Fetch a single project by ID."""
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.url}/rest/v1/projects",
                headers=self._headers(),
                params={"id": f"eq.{project_id}", "select": "*"}
            )
            response.raise_for_status()
            data = response.json()
            return data[0] if data else None
    
    async def get_mdas(self) -> List[Dict[str, Any]]:
        """Fetch all MDAs."""
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.url}/rest/v1/mdas",
                headers=self._headers(),
                params={"select": "id,name,code,level"}
            )
            response.raise_for_status()
            return response.json()

    async def get_mda(self, mda_id: int) -> Optional[Dict[str, Any]]:
        """Fetch a single MDA by ID."""
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.url}/rest/v1/mdas",
                headers=self._headers(),
                params={"id": f"eq.{mda_id}", "select": "id,name,code,level"}
            )
            response.raise_for_status()
            data = response.json()
            return data[0] if data else None

    async def get_states(self) -> List[Dict[str, Any]]:
        """Fetch all states."""
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.url}/rest/v1/states",
                headers=self._headers(),
                params={"select": "id,name,region"}
            )
            response.raise_for_status()
            return response.json()
    
    async def count_projects(self) -> int:
        """Get total project count."""
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.url}/rest/v1/projects",
                headers=self._count_headers(),
                params={"select": "count"}
            )
            response.raise_for_status()
            data = response.json()
            return data[0]["count"] if data else 0

    async def get_contracts(
        self,
        state_id: Optional[int] = None,
        mda_id: Optional[int] = None,
        status: Optional[str] = None,
        data_source: Optional[str] = None,
        amount_min: Optional[float] = None,
        amount_max: Optional[float] = None,
        search: Optional[str] = None,
        limit: int = 20,
        offset: int = 0,
        sort_by: str = "amount",
        sort_order: str = "desc",
    ) -> List[Dict[str, Any]]:
        """Fetch contracts from Supabase REST API with filters."""
        params = {
            "select": "id,ocid,title,mda_id,amount,status,award_date,supplier,"
                      "procurement_method,location,state_id,data_source,source_hash",
            "limit": limit,
            "offset": offset,
            "order": f"{sort_by}.{sort_order}",
        }

        if state_id:
            params["state_id"] = f"eq.{state_id}"
        if mda_id:
            params["mda_id"] = f"eq.{mda_id}"
        if status:
            params["status"] = f"eq.{status}"
        if data_source:
            params["data_source"] = f"eq.{data_source}"
        if amount_min is not None:
            params["amount"] = f"gte.{amount_min}"
        if amount_max is not None:
            params["amount"] = f"lte.{amount_max}"

        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.url}/rest/v1/contracts",
                headers=self._headers(),
                params=params,
            )
            response.raise_for_status()
            return response.json()

    async def get_contract(self, contract_id: int) -> Optional[Dict[str, Any]]:
        """Fetch a single contract by ID."""
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.url}/rest/v1/contracts",
                headers=self._headers(),
                params={"id": f"eq.{contract_id}", "select": "*"}
            )
            response.raise_for_status()
            data = response.json()
            return data[0] if data else None

    async def get_contract_stats(self) -> Dict[str, Any]:
        """Get aggregate statistics for contracts."""
        stats = {"total": 0, "total_amount": None, "avg_amount": None,
                 "max_amount": None, "source_breakdown": [], "status_breakdown": []}

        async with httpx.AsyncClient() as client:
            # Total count
            resp = await client.get(
                f"{self.url}/rest/v1/contracts",
                headers=self._count_headers(),
                params={"select": "count"}
            )
            if resp.status_code == 200:
                data = resp.json()
                stats["total"] = data[0]["count"] if data else 0

            # Total amount
            resp = await client.get(
                f"{self.url}/rest/v1/contracts",
                headers=self._headers(),
                params={"select": "amount", "amount": "gt.0", "limit": 10000}
            )
            if resp.status_code == 200:
                amounts = [float(r["amount"]) for r in resp.json() if r.get("amount")]
                if amounts:
                    stats["total_amount"] = sum(amounts)
                    stats["max_amount"] = max(amounts)
                    stats["avg_amount"] = sum(amounts) / len(amounts)

            # Source breakdown (query each data_source value)
            for source_val in ["NOCOPO", "World Bank", "IATI"]:
                resp = await client.get(
                    f"{self.url}/rest/v1/contracts",
                    headers=self._count_headers(),
                    params={"data_source": f"eq.{source_val}", "select": "count"}
                )
                if resp.status_code == 200:
                    data = resp.json()
                    count = data[0]["count"] if data else 0
                    if count > 0:
                        stats["source_breakdown"].append({"source": source_val, "count": count})

        return stats
