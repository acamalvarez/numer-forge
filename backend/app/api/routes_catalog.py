"""Catalog, reference dataset, and health endpoints."""

from typing import Annotated

from fastapi import APIRouter, Query

from app.config import get_settings
from app.data.store import get_data_store
from app.schemas.catalog import CompoundRecord, CompoundType, HealthResponse, ProblemMetadata

router = APIRouter(prefix="/api", tags=["Catalog & Reference Data"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Service health check",
    description="Returns API health status and counts of in-memory validated reference datasets.",
)
def health_check() -> HealthResponse:
    settings = get_settings()
    store = get_data_store()
    return HealthResponse(
        status="ok",
        app=settings.app_name,
        version=settings.app_version,
        compounds_loaded=len(store.compounds),
        problems_loaded=len(store.problems),
    )


@router.get(
    "/problems",
    response_model=list[ProblemMetadata],
    summary="List registered engineering problems",
    description="Returns metadata for all available and planned solver modules in NumerForge.",
)
def list_problems() -> list[ProblemMetadata]:
    return get_data_store().list_problems()


@router.get(
    "/data/compounds",
    response_model=list[CompoundRecord],
    summary="List curated acid/base compounds (25 °C)",
    description=(
        "Returns validated aqueous acid and base reference compounds, "
        "optionally filtered by type."
    ),
)
def list_compounds(
    compound_type: Annotated[
        CompoundType | None,
        Query(
            alias="type",
            description="Optional filter: strong_acid, strong_base, weak_acid, or weak_base.",
        ),
    ] = None,
) -> list[CompoundRecord]:
    return get_data_store().list_compounds(compound_type=compound_type)
