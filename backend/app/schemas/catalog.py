"""Pydantic v2 schemas for the problem catalog, reference compounds, and health endpoints."""

from typing import Literal, Self

from pydantic import BaseModel, Field, model_validator

CompoundType = Literal["strong_acid", "strong_base", "weak_acid", "weak_base"]
ProblemStatus = Literal["available", "coming_soon"]


class HealthResponse(BaseModel):
    """Health check response payload."""

    status: Literal["ok"] = "ok"
    app: str = Field(description="Application name.")
    version: str = Field(description="Backend API version.")
    compounds_loaded: int = Field(ge=0, description="Number of validated compounds in memory.")
    problems_loaded: int = Field(ge=0, description="Number of registered problems in memory.")


class ProblemMetadata(BaseModel):
    """Metadata describing a registered NumerForge problem module."""

    slug: str = Field(description="Unique URL-safe problem identifier.")
    title: str = Field(description="Display title of the problem solver.")
    discipline: str = Field(description="Engineering or scientific discipline.")
    tags: list[str] = Field(default_factory=list, description="Topic and numerical method tags.")
    summary: str = Field(description="Concise description of the physical model and solver.")
    status: ProblemStatus = Field(description="Availability status in the workbench.")
    route: str | None = Field(default=None, description="Frontend route when available.")


class CompoundRecord(BaseModel):
    """Validated reference acid/base compound record at 25 °C."""

    id: str = Field(description="Unique compound identifier (e.g., 'acetic_acid').")
    name: str = Field(description="Common chemical name.")
    formula: str = Field(description="Chemical formula with Unicode subscripts.")
    type: CompoundType = Field(description="Acid/base strength classification.")
    valence: int = Field(
        default=1,
        ge=1,
        le=4,
        description="Strong equivalents per mole for strong acids/bases (e.g., 2 for H₂SO₄).",
    )
    pka_values: list[float] | None = Field(
        default=None,
        description="Acid dissociation pKa values at 25 °C (monoprotic or polyprotic).",
    )
    pkb_values: list[float] | None = Field(
        default=None,
        description="Base dissociation pKb values at 25 °C.",
    )
    species_labels: list[str] | None = Field(
        default=None,
        description="Ordered species labels from most protonated to least protonated.",
    )
    notes: str | None = Field(default=None, description="Reference notes for 25 °C aqueous data.")

    @model_validator(mode="after")
    def validate_dissociation_constants(self) -> Self:
        if self.type == "weak_acid":
            if not self.pka_values:
                raise ValueError(f"Weak acid '{self.id}' must define non-empty pka_values.")
            if self.pkb_values is not None:
                raise ValueError(f"Weak acid '{self.id}' must not define pkb_values.")
            if (
                self.species_labels is not None
                and len(self.species_labels) != len(self.pka_values) + 1
            ):
                raise ValueError(
                    f"Weak acid '{self.id}' species_labels length must equal len(pka_values) + 1."
                )
        elif self.type == "weak_base":
            if not self.pkb_values:
                raise ValueError(f"Weak base '{self.id}' must define non-empty pkb_values.")
            if self.pka_values is not None:
                raise ValueError(f"Weak base '{self.id}' must not define pka_values.")
            if (
                self.species_labels is not None
                and len(self.species_labels) != len(self.pkb_values) + 1
            ):
                raise ValueError(
                    f"Weak base '{self.id}' species_labels length must equal len(pkb_values) + 1."
                )
        else:
            if self.pka_values is not None or self.pkb_values is not None:
                raise ValueError(
                    f"Strong species '{self.id}' must not specify pka_values or pkb_values."
                )
        return self
