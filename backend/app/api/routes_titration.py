"""REST endpoint for the Acid-Base Titration & pH Equilibrium solver."""

from fastapi import APIRouter, HTTPException, status

from app.data.store import get_data_store
from app.schemas.catalog import CompoundRecord, CompoundType
from app.schemas.titration import (
    BufferRegion,
    CompoundSummary,
    KeyPoints,
    TitrationPoint,
    TitrationRequest,
    TitrationResponse,
)
from app.solvers.acid_base import (
    AqueousSpecies,
    StrongAcid,
    StrongBase,
    WeakAcid,
    WeakBase,
    simulate_titration,
)

router = APIRouter(prefix="/api/solvers", tags=["Solvers"])


def _is_acid(compound_type: CompoundType) -> bool:
    return compound_type in ("strong_acid", "weak_acid")


def _species_from_record(record: CompoundRecord, concentration_m: float) -> AqueousSpecies:
    if record.type == "strong_acid":
        return StrongAcid(
            concentration=concentration_m, valence=record.valence, formula=record.formula
        )
    if record.type == "strong_base":
        return StrongBase(
            concentration=concentration_m, valence=record.valence, formula=record.formula
        )
    if record.type == "weak_acid":
        assert record.pka_values is not None
        return WeakAcid(
            concentration=concentration_m,
            pka_values=tuple(record.pka_values),
            formula=record.formula,
            species_labels=tuple(record.species_labels) if record.species_labels else None,
        )
    assert record.pkb_values is not None
    return WeakBase(
        concentration=concentration_m,
        pkb_values=tuple(record.pkb_values),
        formula=record.formula,
        species_labels=tuple(record.species_labels) if record.species_labels else None,
    )


def _titrant_from_record(record: CompoundRecord, concentration_m: float) -> StrongAcid | StrongBase:
    if record.type == "strong_acid":
        return StrongAcid(
            concentration=concentration_m, valence=record.valence, formula=record.formula
        )
    if record.type == "strong_base":
        return StrongBase(
            concentration=concentration_m, valence=record.valence, formula=record.formula
        )
    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        detail=(
            f"Titrant '{record.id}' ({record.name}) has type '{record.type}'. "
            "Only strong acids or strong bases are supported as titrants."
        ),
    )


@router.post(
    "/titration",
    response_model=TitrationResponse,
    summary="Simulate an exact aqueous acid-base titration curve",
    description=(
        "Computes exact pH vs. titrant volume via unified charge-balance root finding "
        "(scipy.optimize.brentq) including water autoionization (Kw = 1e-14 at 25 °C), "
        "numerical first derivative dpH/dV, key equivalence and half-equivalence points, "
        "buffer windows, and fractional species compositions (alpha_i) for weak analytes."
    ),
)
def run_titration_simulation(payload: TitrationRequest) -> TitrationResponse:
    store = get_data_store()

    # 1. Resolve titrant
    titrant_record = store.get_compound(payload.titrant_id)
    if titrant_record is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                f"Unknown titrant_id '{payload.titrant_id}'. "
                "Query GET /api/data/compounds for valid IDs."
            ),
        )

    titrant_species = _titrant_from_record(titrant_record, payload.titrant_concentration_m)
    titrant_summary = CompoundSummary(
        id=titrant_record.id,
        name=titrant_record.name,
        formula=titrant_record.formula,
        type=titrant_record.type,
        pka_values=titrant_record.pka_values,
        pkb_values=titrant_record.pkb_values,
    )

    # 2. Resolve analyte (dataset compound or custom definition)
    if payload.analyte_id is not None:
        analyte_record = store.get_compound(payload.analyte_id)
        if analyte_record is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=(
                    f"Unknown analyte_id '{payload.analyte_id}'. "
                    "Query GET /api/data/compounds for valid IDs."
                ),
            )
        analyte_species = _species_from_record(analyte_record, payload.analyte_concentration_m)
        analyte_type = analyte_record.type
        analyte_summary = CompoundSummary(
            id=analyte_record.id,
            name=analyte_record.name,
            formula=analyte_record.formula,
            type=analyte_record.type,
            pka_values=analyte_record.pka_values,
            pkb_values=analyte_record.pkb_values,
        )
    else:
        assert payload.custom_analyte is not None
        custom = payload.custom_analyte
        analyte_type = custom.type
        if custom.type == "strong_acid":
            analyte_species = StrongAcid(
                concentration=payload.analyte_concentration_m, formula="HA"
            )
            formula = "HA"
        elif custom.type == "strong_base":
            analyte_species = StrongBase(
                concentration=payload.analyte_concentration_m, formula="BOH"
            )
            formula = "BOH"
        elif custom.type == "weak_acid":
            assert custom.pka_values is not None
            n = len(custom.pka_values)
            formula = "HA" if n == 1 else f"H{n}A"
            analyte_species = WeakAcid(
                concentration=payload.analyte_concentration_m,
                pka_values=tuple(custom.pka_values),
                formula=formula,
            )
        else:
            assert custom.pkb_values is not None
            formula = "B"
            analyte_species = WeakBase(
                concentration=payload.analyte_concentration_m,
                pkb_values=tuple(custom.pkb_values),
                formula=formula,
            )

        analyte_summary = CompoundSummary(
            id=None,
            name=custom.name,
            formula=formula,
            type=custom.type,
            pka_values=custom.pka_values,
            pkb_values=custom.pkb_values,
        )

    # 3. Validate opposite acid/base pairing
    if _is_acid(analyte_type) and titrant_record.type != "strong_base":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                f"Invalid acid-acid pairing: analyte '{analyte_summary.name}' ({analyte_type}) "
                f"must be titrated with a strong_base, not '{titrant_record.id}' "
                f"({titrant_record.type})."
            ),
        )
    if not _is_acid(analyte_type) and titrant_record.type != "strong_acid":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                f"Invalid base-base pairing: analyte '{analyte_summary.name}' ({analyte_type}) "
                f"must be titrated with a strong_acid, not '{titrant_record.id}' "
                f"({titrant_record.type})."
            ),
        )

    # 4. Run pure numerical solver
    result = simulate_titration(
        analyte=analyte_species,
        analyte_volume_ml=payload.analyte_volume_ml,
        titrant=titrant_species,
        max_titrant_volume_ml=payload.max_titrant_volume_ml,
    )

    # 5. Map domain result to typed response schema (full-precision floats)
    return TitrationResponse(
        analyte=analyte_summary,
        titrant=titrant_summary,
        analyte_concentration_m=payload.analyte_concentration_m,
        analyte_volume_ml=payload.analyte_volume_ml,
        titrant_concentration_m=payload.titrant_concentration_m,
        max_titrant_volume_ml=result.max_titrant_volume_ml,
        kw=result.kw,
        volumes_ml=list(result.volumes_ml),
        ph_values=list(result.ph_values),
        dph_dv=list(result.dph_dv),
        species_fractions=(
            {label: list(vals) for label, vals in result.species_fractions.items()}
            if result.species_fractions is not None
            else None
        ),
        key_points=KeyPoints(
            initial=TitrationPoint(
                volume_ml=result.initial_point.volume_ml,
                ph=result.initial_point.ph,
                label=result.initial_point.label,
            ),
            equivalence_points=[
                TitrationPoint(volume_ml=pt.volume_ml, ph=pt.ph, label=pt.label)
                for pt in result.equivalence_points
            ],
            half_equivalence_points=[
                TitrationPoint(volume_ml=pt.volume_ml, ph=pt.ph, label=pt.label)
                for pt in result.half_equivalence_points
            ],
            buffer_regions=[
                BufferRegion(
                    pka=reg.pka,
                    ph_min=reg.ph_min,
                    ph_max=reg.ph_max,
                    half_equivalence_volume_ml=reg.half_equivalence_volume_ml,
                    half_equivalence_ph=reg.half_equivalence_ph,
                    label=reg.label,
                )
                for reg in result.buffer_regions
            ],
        ),
    )
