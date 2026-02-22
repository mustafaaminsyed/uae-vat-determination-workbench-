import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.routes import router
from app.core.config import settings
from app.core.logging import configure_logging
from app.db.base import Base
from app.db.session import engine

configure_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("TCTIP starting up")
    Base.metadata.create_all(bind=engine)
    logger.info("Database schema ensured")
    yield
    logger.info("TCTIP shutting down")


app = FastAPI(
    title="UAE Core Tax Intelligence Platform: AI-Driven Embedded Compliance (TCTIP)",
    description=(
        "AI-driven embedded compliance platform for UAE eInvoicing settlement "
        "intelligence. Matches invoices to bank transactions and publishes "
        "settlement status via REST API."
    ),
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)

WEB_DIR = Path(__file__).resolve().parent / "web"
WEB_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory=WEB_DIR), name="static")


@app.get("/", include_in_schema=False)
def index() -> FileResponse:
    return FileResponse(WEB_DIR / "index.html")


@app.get("/privacy", include_in_schema=False)
def privacy_page() -> FileResponse:
    return FileResponse(WEB_DIR / "index.html")


@app.get("/terms", include_in_schema=False)
def terms_page() -> FileResponse:
    return FileResponse(WEB_DIR / "index.html")


@app.get("/app", include_in_schema=False)
def app_home() -> FileResponse:
    return FileResponse(WEB_DIR / "index.html")


@app.get("/app/{path:path}", include_in_schema=False)
def app_routes(path: str) -> FileResponse:
    return FileResponse(WEB_DIR / "index.html")
