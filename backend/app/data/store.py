"""In-memory validated reference data store loaded from version-controlled JSON files."""

import json
from dataclasses import dataclass
from pathlib import Path

from pydantic import TypeAdapter

from app.schemas.catalog import CompoundRecord, CompoundType, ProblemMetadata

DATA_DIR = Path(__file__).resolve().parent


@dataclass(frozen=True)
class ReferenceDataStore:
    """Immutable in-memory repository of validated compounds and problem metadata."""

    compounds: tuple[CompoundRecord, ...]
    compounds_by_id: dict[str, CompoundRecord]
    problems: tuple[ProblemMetadata, ...]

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


_store: ReferenceDataStore | None = None


def load_reference_data(data_dir: Path = DATA_DIR) -> ReferenceDataStore:
    """Read and validate JSON reference datasets with Pydantic v2."""
    compounds_raw = json.loads((data_dir / "compounds.json").read_text(encoding="utf-8"))
    problems_raw = json.loads((data_dir / "problems.json").read_text(encoding="utf-8"))

    compounds = tuple(TypeAdapter(list[CompoundRecord]).validate_python(compounds_raw))
    problems = tuple(TypeAdapter(list[ProblemMetadata]).validate_python(problems_raw))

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

    return ReferenceDataStore(
        compounds=compounds,
        compounds_by_id=compounds_by_id,
        problems=problems,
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
