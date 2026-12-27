"""Pydantic v2 request and response schemas for the Acid-Base Titration solver."""

from typing import Self

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.catalog import CompoundType


class CustomAnalyteInput(BaseModel):
    """User-defined analyte parameters when not selecting from the curated dataset."""

    name: str = Field(
        default="Custom Analyte",
        min_length=1,
        max_length=80,
        description="Display name for the custom analyte.",
    )
    type: CompoundType = Field(description="Acid/base strength classification.")
    pka_values: list[float] | None = Field(
        default=None,
        description="Required for weak_acid: 1 to 6 pKa values at 25 °C.",
    )
    pkb_values: list[float] | None = Field(
        default=None,
        description="Required for weak_base: 1 to 6 pKb values at 25 °C.",
    )

    @field_validator("pka_values", "pkb_values")
    @classmethod
    def validate_pk_range(cls, values: list[float] | None) -> list[float] | None:
        if values is None:
            return None
        if len(values) == 0 or len(values) > 6:
            raise ValueError("Provide between 1 and 6 dissociation constants.")
        for val in values:
            if not (-5.0 <= val <= 18.0):
                raise ValueError("Each pKa/pKb value must lie within [-5.0, 18.0].")
        return sorted(values)

    @model_validator(mode="after")
    def validate_type_consistency(self) -> Self:
        if self.type == "weak_acid":
            if not self.pka_values:
                raise ValueError("Custom weak_acid requires at least one pKa value in pka_values.")
            if self.pkb_values:
                raise ValueError("Custom weak_acid must not supply pkb_values.")
        elif self.type == "weak_base":
            if not self.pkb_values:
                raise ValueError("Custom weak_base requires at least one pKb value in pkb_values.")
            if self.pka_values:
                raise ValueError("Custom weak_base must not supply pka_values.")
        else:
            if self.pka_values or self.pkb_values:
                raise ValueError(
                    "Strong acid/base custom analytes must not supply pka_values or pkb_values."
                )
        return self


class TitrationRequest(BaseModel):
    """Input payload for simulating an aqueous acid-base titration at 25 °C."""

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "analyte_id": "acetic_acid",
                    "analyte_concentration_m": 0.1,
                    "analyte_volume_ml": 25.0,
                    "titrant_id": "naoh",
                    "titrant_concentration_m": 0.1,
                },
                {
                    "custom_analyte": {
                        "name": "Custom Diprotic Acid",
                        "type": "weak_acid",
                        "pka_values": [3.1, 7.8],
                    },
                    "analyte_concentration_m": 0.05,
                    "analyte_volume_ml": 20.0,
                    "titrant_id": "naoh",
                    "titrant_concentration_m": 0.1,
                    "max_titrant_volume_ml": 30.0,
                },
            ]
        }
    )

    analyte_id: str | None = Field(
        default=None,
        description=(
            "Compound ID from GET /api/data/compounds. Mutually exclusive with custom_analyte."
        ),
    )
    custom_analyte: CustomAnalyteInput | None = Field(
        default=None,
        description="Custom analyte specification. Mutually exclusive with analyte_id.",
    )
    analyte_concentration_m: float = Field(
        gt=0.0,
        le=20.0,
        description="Initial molar concentration of analyte in mol/L (M). Must be in (0, 20].",
    )
    analyte_volume_ml: float = Field(
        gt=0.0,
        le=10000.0,
        description=(
            "Initial volume of analyte solution in milliliters (mL). Must be in (0, 10000]."
        ),
    )
    titrant_id: str = Field(
        min_length=1,
        description=(
            "Compound ID of a strong titrant (strong_base for acid analyte, "
            "strong_acid for base analyte)."
        ),
    )
    titrant_concentration_m: float = Field(
        gt=0.0,
        le=20.0,
        description="Molar concentration of titrant in mol/L (M). Must be in (0, 20].",
    )
    max_titrant_volume_ml: float | None = Field(
        default=None,
        gt=0.0,
        le=50000.0,
        description=(
            "Optional maximum titrant volume in mL. Defaults automatically to 2 × V_eq,last."
        ),
    )

    @model_validator(mode="after")
    def validate_analyte_source(self) -> Self:
        has_id = self.analyte_id is not None and self.analyte_id.strip() != ""
        has_custom = self.custom_analyte is not None
        if has_id == has_custom:
            raise ValueError(
                "Provide exactly one of 'analyte_id' or 'custom_analyte' "
                "(not both and not neither)."
            )
        return self


class TitrationPoint(BaseModel):
    """A notable coordinate on the titration curve."""

    volume_ml: float = Field(description="Titrant volume added (mL).")
    ph: float = Field(description="Exact aqueous pH at this volume.")
    label: str = Field(description="Descriptive label for this point.")


class BufferRegion(BaseModel):
    """Buffer window around a half-equivalence point (pH = pKa ± 1)."""

    pka: float = Field(description="Effective pKa (for weak bases, conjugate acid pKa = 14 - pKb).")
    ph_min: float = Field(description="Lower bound of the buffer window (pKa - 1).")
    ph_max: float = Field(description="Upper bound of the buffer window (pKa + 1).")
    half_equivalence_volume_ml: float = Field(
        description="Titrant volume at half-equivalence (mL)."
    )
    half_equivalence_ph: float = Field(description="Exact pH computed at half-equivalence.")
    label: str = Field(description="Descriptive label for this buffer region.")


class KeyPoints(BaseModel):
    """Collection of characteristic analytical points for a titration."""

    initial: TitrationPoint = Field(description="Initial analyte state at V_titrant = 0 mL.")
    equivalence_points: list[TitrationPoint] = Field(
        description="Stoichiometric equivalence point(s)."
    )
    half_equivalence_points: list[TitrationPoint] = Field(
        default_factory=list,
        description="Half-equivalence point(s) for weak analytes.",
    )
    buffer_regions: list[BufferRegion] = Field(
        default_factory=list,
        description="Buffer window(s) pH = pKa ± 1 for weak analytes.",
    )


class CompoundSummary(BaseModel):
    """Compact summary of the resolved analyte or titrant used in the simulation."""

    id: str | None = Field(default=None, description="Dataset compound ID, or null if custom.")
    name: str
    formula: str
    type: CompoundType
    pka_values: list[float] | None = None
    pkb_values: list[float] | None = None


class TitrationResponse(BaseModel):
    """Complete exact titration curve simulation output."""

    analyte: CompoundSummary
    titrant: CompoundSummary
    analyte_concentration_m: float
    analyte_volume_ml: float
    titrant_concentration_m: float
    max_titrant_volume_ml: float
    kw: float = Field(description="Water autoionization constant Kw used in the calculation.")
    volumes_ml: list[float] = Field(
        description="Titrant volume grid (mL), refined near equivalence."
    )
    ph_values: list[float] = Field(description="Full-precision exact pH values at each volume.")
    dph_dv: list[float] = Field(description="Numerical first derivative dpH/dV (pH units / mL).")
    species_fractions: dict[str, list[float]] | None = Field(
        default=None,
        description="Fractional composition α_i curves for weak/polyprotic analytes.",
    )
    key_points: KeyPoints
