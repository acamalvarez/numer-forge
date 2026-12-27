"""FastAPI application factory for NumerForge."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes_calorimetry import router as calorimetry_router
from app.api.routes_catalog import router as catalog_router
from app.api.routes_pfr import router as pfr_router
from app.api.routes_titration import router as titration_router
from app.config import get_settings
from app.data.store import init_data_store


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Validate and load reference JSON datasets into memory at startup."""
    init_data_store()
    yield


def create_app() -> FastAPI:
    """Create and configure the NumerForge FastAPI application."""
    settings = get_settings()

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Interactive engineering and chemistry numerical workbench API. "
            "All reference data is stored as version-controlled JSON validated at startup; "
            "solvers are decoupled pure numerical modules."
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "Accept"],
    )

    app.include_router(catalog_router)
    app.include_router(titration_router)
    app.include_router(calorimetry_router)
    app.include_router(pfr_router)

    return app


app = create_app()
