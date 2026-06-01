"""API v1 route aggregator."""

from fastapi import APIRouter

from app.api.v1 import mdas, budgets, spending, projects, analytics, geocode, pipeline, search, states, extractor, ingestion, contracts, verify

api_router = APIRouter()

api_router.include_router(mdas.router, prefix="/mdas", tags=["MDAs"])
api_router.include_router(budgets.router, prefix="/budgets", tags=["Budgets"])
api_router.include_router(spending.router, prefix="/spending", tags=["Spending"])
api_router.include_router(projects.router, prefix="/projects", tags=["Projects"])
api_router.include_router(analytics.router, prefix="/analytics", tags=["Analytics"])
api_router.include_router(geocode.router, prefix="/geocode", tags=["Geocoding"])
api_router.include_router(pipeline.router, prefix="/pipeline", tags=["Pipeline"])
api_router.include_router(search.router, prefix="/search", tags=["Search"])
api_router.include_router(states.router, prefix="/states", tags=["States"])
api_router.include_router(extractor.router, prefix="", tags=["Extraction"])
api_router.include_router(ingestion.router, prefix="", tags=["Ingestion"])
api_router.include_router(contracts.router, prefix="/contracts", tags=["Contracts"])
api_router.include_router(verify.router, prefix="", tags=["Verification"])
