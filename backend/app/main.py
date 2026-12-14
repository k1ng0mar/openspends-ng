"""OpenSpends NG — FastAPI Application Entry Point"""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from app.core.config import settings
from app.api.v1.router import api_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown events."""
    # Start the background scheduler
    try:
        from app.services.scheduler import start_scheduler
        start_scheduler()
    except Exception as e:
        # Don't crash the app if scheduler fails to start
        import logging
        logging.getLogger(__name__).warning(f"Scheduler failed to start: {e}")

    yield

    # Shutdown: stop the scheduler
    try:
        from app.services.scheduler import stop_scheduler
        stop_scheduler()
    except Exception:
        pass


app = FastAPI(
    title=settings.APP_NAME,
    version="0.1.0",
    description="Track Nigerian government budget allocation & spending",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS: reads are public, writes are token gated below
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def require_token_for_writes(request: Request, call_next):
    """Public surface is read only. Ingestion and pipeline runs need INGEST_TOKEN."""
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return await call_next(request)
    token = settings.INGEST_TOKEN
    if not token or request.headers.get("x-ingest-token") != token:
        return JSONResponse({"detail": "forbidden"}, status_code=403)
    return await call_next(request)

# Routes
app.include_router(api_router, prefix="/v1")


@app.get("/health")
async def health_check():
    return {"status": "ok", "version": "0.1.0"}
