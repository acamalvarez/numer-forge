"""In-memory validated reference data store loaded from version-controlled JSON files."""

import json
from dataclasses import dataclass
from pathlib import Path

from pydantic import TypeAdapter

from app.schemas.calorimetry import (
    CalorimetryDataset,
    CalorimetryMaterialRecord,
    CalorimetryReactionRecord,
    CombustionFuelRecord,
    ShomateSpeciesRecord,
)
from app.schemas.catalog import CompoundRecord, CompoundType, ProblemMetadata
from app.schemas.pfr import PfrReactionRecord

DATA_DIR = Path(__file__).resolve().parent


@dataclass(frozen=True)
class ReferenceDataStore:
    """Immutable in-memory repository of validated datasets and problem metadata."""

    compounds: tuple[CompoundRecord, ...]
    compounds_by_id: dict[str, CompoundRecord]
    problems: tuple[ProblemMetadata, ...]
    calorimetry_materials: tuple[CalorimetryMaterialRecord, ...]
    calorimetry_materials_by_id: dict[str, CalorimetryMaterialRecord]
    calorimetry_reactions: tuple[CalorimetryReactionRecord, ...]
    calorimetry_reactions_by_id: dict[str, CalorimetryReactionRecord]
    shomate_species_by_id: dict[str, ShomateSpeciesRecord]
    combustion_fuels: tuple[CombustionFuelRecord, ...]
    combustion_fuels_by_id: dict[str, CombustionFuelRecord]
    pfr_reactions: tuple[PfrReactionRecord, ...]
    pfr_reactions_by_id: dict[str, PfrReactionRecord]

    def list_compounds(self, compound_type: CompoundType | None = None) -> list[CompoundRecord]:
        """Return all compounds, optionally filtered by acid/base type."""
        if compound_type is None:
            return list(self.compounds)
        return [c for c in self.compounds if c.type == compound_type]

    def get_compound(self, compound_id: str) -> CompoundRecord | None:
        """Look up a single compound by ID."""
        return self.compounds_by_id.get(compound_id)

    def list_problems(self) -> list[ProblemMetadata]:
        """Return all registered problem catalog entries."""
        return list(self.problems)

    def get_material(self, material_id: str) -> CalorimetryMaterialRecord | None:
        """Look up a calorimetry material by ID."""
        return self.calorimetry_materials_by_id.get(material_id)

    def get_reaction(self, reaction_id: str) -> CalorimetryReactionRecord | None:
        """Look up a calorimetry aqueous reaction by ID."""
        return self.calorimetry_reactions_by_id.get(reaction_id)

    def get_fuel(self, fuel_id: str) -> CombustionFuelRecord | None:
        """Look up a combustion fuel by ID."""
        return self.combustion_fuels_by_id.get(fuel_id)

    def get_shomate_species(self, species_id: str) -> ShomateSpeciesRecord | None:
        """Look up a NIST Shomate gas species by ID."""
        return self.shomate_species_by_id.get(species_id)

    def get_pfr_reaction(self, reaction_id: str) -> PfrReactionRecord | None:
        """Look up a curated PFR reaction preset by ID."""
        return self.pfr_reactions_by_id.get(reaction_id)


_store: ReferenceDataStore | None = None


def load_reference_data(data_dir: Path = DATA_DIR) -> ReferenceDataStore:
    """Read and validate JSON reference datasets with Pydantic v2."""
    compounds_raw = json.loads((data_dir / "compounds.json").read_text(encoding="utf-8"))
    problems_raw = json.loads((data_dir / "problems.json").read_text(encoding="utf-8"))
    calorimetry_raw = json.loads((data_dir / "calorimetry_data.json").read_text(encoding="utf-8"))
    pfr_raw = json.loads((data_dir / "pfr_reactions.json").read_text(encoding="utf-8"))

    compounds = tuple(TypeAdapter(list[CompoundRecord]).validate_python(compounds_raw))
    problems = tuple(TypeAdapter(list[ProblemMetadata]).validate_python(problems_raw))
    cal_data = CalorimetryDataset.model_validate(calorimetry_raw)
    pfr_reactions = tuple(TypeAdapter(list[PfrReactionRecord]).validate_python(pfr_raw))

    compounds_by_id: dict[str, CompoundRecord] = {}
    for compound in compounds:
        if compound.id in compounds_by_id:
            raise ValueError(f"Duplicate compound id '{compound.id}' in compounds.json.")
        compounds_by_id[compound.id] = compound

    seen_slugs: set[str] = set()
    for problem in problems:
        if problem.slug in seen_slugs:
            raise ValueError(f"Duplicate problem slug '{problem.slug}' in problems.json.")
        seen_slugs.add(problem.slug)

    materials_by_id = {m.id: m for m in cal_data.materials}
    reactions_by_id = {r.id: r for r in cal_data.reactions}
    shomate_by_id = {s.id: s for s in cal_data.shomate_species}
    fuels_by_id = {f.id: f for f in cal_data.fuels}
    pfr_by_id = {r.id: r for r in pfr_reactions}

    for fuel in cal_data.fuels:
        if fuel.species_id not in shomate_by_id:
            raise ValueError(
                f"Fuel '{fuel.id}' references unknown shomate species '{fuel.species_id}'."
            )

    return ReferenceDataStore(
        compounds=compounds,
        compounds_by_id=compounds_by_id,
        problems=problems,
        calorimetry_materials=tuple(cal_data.materials),
        calorimetry_materials_by_id=materials_by_id,
        calorimetry_reactions=tuple(cal_data.reactions),
        calorimetry_reactions_by_id=reactions_by_id,
        shomate_species_by_id=shomate_by_id,
        combustion_fuels=tuple(cal_data.fuels),
        combustion_fuels_by_id=fuels_by_id,
        pfr_reactions=pfr_reactions,
        pfr_reactions_by_id=pfr_by_id,
    )


def get_data_store() -> ReferenceDataStore:
    """Return the singleton in-memory data store, loading it on first access."""
    global _store
    if _store is None:
        _store = load_reference_data()
    return _store


def init_data_store() -> ReferenceDataStore:
    """Explicitly initialize (or reload) the validated data store at application startup."""
    global _store
    _store = load_reference_data()
    return _store
