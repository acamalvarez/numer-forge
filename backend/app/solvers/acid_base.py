"""Exact aqueous acid-base equilibrium and titration simulator.

Pure numerical physics module completely decoupled from FastAPI and HTTP schemas.
All equilibrium states are solved via a single unified charge-balance equation
using Brent's root-finding method (scipy.optimize.brentq) with water
autoionization (Kw = 1.0e-14 at 25 °C) and overflow-safe log-space fractional
composition (alpha_i) calculations for monoprotic and polyprotic weak species.
"""

import math
from collections.abc import Sequence
from dataclasses import dataclass, replace
from typing import Self

import numpy as np
from scipy.optimize import brentq

KW_25C: float = 1.0e-14
DEFAULT_PH_MIN: float = -2.0
DEFAULT_PH_MAX: float = 16.0

_SUBSCRIPT_MAP = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")
_SUPERSCRIPT_MAP = str.maketrans("0123456789+-", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻")


def _sub(n: int) -> str:
    return str(n).translate(_SUBSCRIPT_MAP)


def _sup(text: str) -> str:
    return text.translate(_SUPERSCRIPT_MAP)


def default_weak_acid_species_labels(n_protons: int) -> tuple[str, ...]:
    """Generate readable default species labels (H_nA ... A^n-) for an n-protic weak acid."""
    labels: list[str] = []
    for k in range(n_protons + 1):
        h_count = n_protons - k
        if h_count == 0:
            h_part = ""
        elif h_count == 1:
            h_part = "H"
        else:
            h_part = f"H{_sub(h_count)}"

        if k == 0:
            charge_part = ""
        elif k == 1:
            charge_part = _sup("-")
        else:
            charge_part = _sup(f"{k}-")

        labels.append(f"{h_part}A{charge_part}")
    return tuple(labels)


def default_weak_base_species_labels(n_steps: int) -> tuple[str, ...]:
    """Generate readable default species labels (BH_m^m+ ... B) for an m-step weak base."""
    labels: list[str] = []
    for k in range(n_steps + 1):
        h_count = n_steps - k
        if h_count == 0:
            labels.append("B")
        elif h_count == 1:
            labels.append(f"BH{_sup('+')}")
        else:
            labels.append(f"BH{_sub(h_count)}{_sup(f'{h_count}+')}")
    return tuple(labels)


def _polyprotic_alphas(ph: float, pka_values: tuple[float, ...]) -> tuple[float, ...]:
    """Compute fractional compositions alpha_0 ... alpha_n in log10 space.

    Uses the log-sum-exp shift so calculations remain numerically exact across
    pH in [-2, 16] for arbitrary polyprotic acids without overflow or underflow.
    Index k corresponds to the species that has lost k protons from the fully
    protonated form (k = 0 is fully protonated, k = n is fully deprotonated).
    """
    n = len(pka_values)
    log10_terms: list[float] = []
    cumulative_pka = 0.0
    for k in range(n + 1):
        if k > 0:
            cumulative_pka += pka_values[k - 1]
        log10_terms.append((n - k) * (-ph) - cumulative_pka)

    max_term = max(log10_terms)
    weights = [10.0 ** (term - max_term) for term in log10_terms]
    total = sum(weights)
    return tuple(w / total for w in weights)


@dataclass(frozen=True)
class StrongAcid:
    """Immutable strong acid species (completely dissociated in water)."""

    concentration: float
    valence: int = 1
    formula: str = "HA"

    def __post_init__(self) -> None:
        if self.concentration < 0.0:
            raise ValueError("StrongAcid concentration must be non-negative.")
        if self.valence < 1:
            raise ValueError("StrongAcid valence must be at least 1.")

    def charge_contribution(self, ph: float, kw: float = KW_25C) -> float:
        """Net spectator anion charge contribution to charge balance."""
        del ph, kw
        return -self.valence * self.concentration

    def with_concentration(self, concentration: float) -> Self:
        return replace(self, concentration=concentration)

    @property
    def equivalence_steps(self) -> int:
        return self.valence


@dataclass(frozen=True)
class StrongBase:
    """Immutable strong base species (completely dissociated in water)."""

    concentration: float
    valence: int = 1
    formula: str = "BOH"

    def __post_init__(self) -> None:
        if self.concentration < 0.0:
            raise ValueError("StrongBase concentration must be non-negative.")
        if self.valence < 1:
            raise ValueError("StrongBase valence must be at least 1.")

    def charge_contribution(self, ph: float, kw: float = KW_25C) -> float:
        """Net spectator cation charge contribution to charge balance."""
        del ph, kw
        return self.valence * self.concentration

    def with_concentration(self, concentration: float) -> Self:
        return replace(self, concentration=concentration)

    @property
    def equivalence_steps(self) -> int:
        return self.valence


@dataclass(frozen=True)
class WeakAcid:
    """Immutable monoprotic or polyprotic weak acid species."""

    concentration: float
    pka_values: tuple[float, ...]
    formula: str = "HA"
    species_labels: tuple[str, ...] | None = None

    def __post_init__(self) -> None:
        if self.concentration < 0.0:
            raise ValueError("WeakAcid concentration must be non-negative.")
        if len(self.pka_values) == 0:
            raise ValueError("WeakAcid must specify at least one pKa value.")
        sorted_pkas = tuple(sorted(float(v) for v in self.pka_values))
        object.__setattr__(self, "pka_values", sorted_pkas)
        if self.species_labels is not None and len(self.species_labels) != len(sorted_pkas) + 1:
            raise ValueError("WeakAcid species_labels length must equal len(pka_values) + 1.")

    def alpha_fractions(self, ph: float) -> tuple[float, ...]:
        """Return fractional compositions (alpha_0, ..., alpha_n) at the given pH."""
        return _polyprotic_alphas(ph, self.pka_values)

    def charge_contribution(self, ph: float, kw: float = KW_25C) -> float:
        """Net negative charge contribution -C * sum_{k=1..n}(k * alpha_k)."""
        del kw
        if self.concentration == 0.0:
            return 0.0
        alphas = self.alpha_fractions(ph)
        avg_neg_charge = sum(k * alpha for k, alpha in enumerate(alphas) if k > 0)
        return -self.concentration * avg_neg_charge

    def with_concentration(self, concentration: float) -> Self:
        return replace(self, concentration=concentration)

    @property
    def resolved_species_labels(self) -> tuple[str, ...]:
        if self.species_labels is not None:
            return self.species_labels
        return default_weak_acid_species_labels(len(self.pka_values))

    @property
    def equivalence_steps(self) -> int:
        return len(self.pka_values)


@dataclass(frozen=True)
class WeakBase:
    """Immutable monoprotic or polybasic weak base species."""

    concentration: float
    pkb_values: tuple[float, ...]
    formula: str = "B"
    species_labels: tuple[str, ...] | None = None

    def __post_init__(self) -> None:
        if self.concentration < 0.0:
            raise ValueError("WeakBase concentration must be non-negative.")
        if len(self.pkb_values) == 0:
            raise ValueError("WeakBase must specify at least one pKb value.")
        sorted_pkbs = tuple(sorted(float(v) for v in self.pkb_values))
        object.__setattr__(self, "pkb_values", sorted_pkbs)
        if self.species_labels is not None and len(self.species_labels) != len(sorted_pkbs) + 1:
            raise ValueError("WeakBase species_labels length must equal len(pkb_values) + 1.")

    def conjugate_pka_values(self, kw: float = KW_25C) -> tuple[float, ...]:
        """Return ascending conjugate acid pKa values (pKw - pKb_m, ..., pKw - pKb_1)."""
        pkw = -math.log10(kw)
        return tuple(pkw - pkb for pkb in reversed(self.pkb_values))

    def alpha_fractions(self, ph: float, kw: float = KW_25C) -> tuple[float, ...]:
        """Return fractional compositions from most protonated (BH_m^m+) to neutral (B)."""
        return _polyprotic_alphas(ph, self.conjugate_pka_values(kw=kw))

    def charge_contribution(self, ph: float, kw: float = KW_25C) -> float:
        """Net positive charge contribution +C * sum_{k=0..m-1}((m - k) * alpha_k)."""
        if self.concentration == 0.0:
            return 0.0
        m = len(self.pkb_values)
        alphas = self.alpha_fractions(ph, kw=kw)
        avg_pos_charge = sum((m - k) * alpha for k, alpha in enumerate(alphas) if k < m)
        return self.concentration * avg_pos_charge

    def with_concentration(self, concentration: float) -> Self:
        return replace(self, concentration=concentration)

    @property
    def resolved_species_labels(self) -> tuple[str, ...]:
        if self.species_labels is not None:
            return self.species_labels
        return default_weak_base_species_labels(len(self.pkb_values))

    @property
    def equivalence_steps(self) -> int:
        return len(self.pkb_values)


AqueousSpecies = StrongAcid | StrongBase | WeakAcid | WeakBase


def charge_balance_residual(
    ph: float,
    species: Sequence[AqueousSpecies],
    kw: float = KW_25C,
) -> float:
    """Evaluate exact net charge residual Phi(pH) = [H+] - [OH-] + sum(Q_i(pH)).

    Phi(pH) is strictly monotonically decreasing in pH for all physical aqueous
    mixtures, guaranteeing a unique root where electroneutrality holds.
    """
    h_plus = 10.0 ** (-ph)
    oh_minus = kw / h_plus
    total_charge = h_plus - oh_minus
    for item in species:
        total_charge += item.charge_contribution(ph, kw=kw)
    return total_charge


def solve_ph(
    species: Sequence[AqueousSpecies],
    kw: float = KW_25C,
    ph_min: float = DEFAULT_PH_MIN,
    ph_max: float = DEFAULT_PH_MAX,
) -> float:
    """Solve for exact equilibrium pH using scipy.optimize.brentq on [ph_min, ph_max]."""
    root = brentq(
        charge_balance_residual,
        ph_min,
        ph_max,
        args=(species, kw),
        xtol=1e-12,
        rtol=1e-12,
        maxiter=200,
    )
    return float(root)


@dataclass(frozen=True)
class ComputedPoint:
    """Exact coordinate (volume, pH) for a key titration milestone."""

    volume_ml: float
    ph: float
    label: str


@dataclass(frozen=True)
class ComputedBufferRegion:
    """Buffer window metadata around a weak analyte half-equivalence point."""

    pka: float
    ph_min: float
    ph_max: float
    half_equivalence_volume_ml: float
    half_equivalence_ph: float
    label: str


@dataclass(frozen=True)
class TitrationSimulationResult:
    """Immutable full-precision output of a titration curve simulation."""

    max_titrant_volume_ml: float
    kw: float
    volumes_ml: tuple[float, ...]
    ph_values: tuple[float, ...]
    dph_dv: tuple[float, ...]
    species_fractions: dict[str, tuple[float, ...]] | None
    initial_point: ComputedPoint
    equivalence_points: tuple[ComputedPoint, ...]
    half_equivalence_points: tuple[ComputedPoint, ...]
    buffer_regions: tuple[ComputedBufferRegion, ...]


def _build_smart_volume_grid(
    max_volume_ml: float,
    v_eq_step_ml: float,
    eq_volumes: Sequence[float],
    half_eq_volumes: Sequence[float],
) -> np.ndarray:
    """Build a sorted, deduplicated volume grid with dense refinement near equivalence points."""
    candidates: list[float] = [0.0, max_volume_ml]

    # Uniform baseline sampling across the full domain
    candidates.extend(np.linspace(0.0, max_volume_ml, 160).tolist())

    # Mild refinement near V = 0 for sharp initial weak-acid/base slope
    for frac in (0.002, 0.005, 0.01, 0.02, 0.04, 0.08):
        v = frac * v_eq_step_ml
        if 0.0 < v < max_volume_ml:
            candidates.append(v)

    # Exact half-equivalence points
    for v_half in half_eq_volumes:
        if 0.0 < v_half <= max_volume_ml:
            candidates.append(v_half)

    # Dense symmetric multi-scale refinement around each equivalence point
    scale = v_eq_step_ml / 25.0
    relative_offsets = (
        0.001,
        0.0025,
        0.005,
        0.01,
        0.02,
        0.04,
        0.08,
        0.15,
        0.25,
        0.4,
        0.6,
        0.9,
        1.3,
        1.8,
        2.5,
        3.5,
    )
    for v_eq in eq_volumes:
        if 0.0 <= v_eq <= max_volume_ml:
            candidates.append(v_eq)
        for offset in relative_offsets:
            delta = offset * scale
            v_lo = v_eq - delta
            v_hi = v_eq + delta
            if 0.0 < v_lo < max_volume_ml:
                candidates.append(v_lo)
            if 0.0 < v_hi < max_volume_ml:
                candidates.append(v_hi)

    raw_sorted = sorted(candidates)
    # Deduplicate points closer than min_gap while preserving exact endpoints and key points
    min_gap = max(1e-7 * max_volume_ml, 1e-8)
    exact_preserved = set(
        [0.0, max_volume_ml]
        + [v for v in eq_volumes if 0.0 < v <= max_volume_ml]
        + [v for v in half_eq_volumes if 0.0 < v <= max_volume_ml]
    )

    deduped: list[float] = []
    for v in raw_sorted:
        if not deduped:
            deduped.append(v)
            continue
        if v - deduped[-1] < min_gap:
            # Prefer exact milestone over an adjacent generic grid point
            if v in exact_preserved and deduped[-1] not in exact_preserved:
                deduped[-1] = v
            continue
        deduped.append(v)

    if deduped[-1] != max_volume_ml:
        deduped[-1] = max_volume_ml

    return np.asarray(deduped, dtype=np.float64)


def _solve_mixture_ph(
    analyte: AqueousSpecies,
    analyte_volume_ml: float,
    titrant: StrongAcid | StrongBase,
    titrant_volume_ml: float,
    kw: float = KW_25C,
) -> float:
    """Solve exact pH of the diluted analyte + titrant mixture at volume titrant_volume_ml."""
    total_volume = analyte_volume_ml + titrant_volume_ml
    c_analyte_diluted = analyte.concentration * (analyte_volume_ml / total_volume)
    c_titrant_diluted = titrant.concentration * (titrant_volume_ml / total_volume)

    mixture: list[AqueousSpecies] = [analyte.with_concentration(c_analyte_diluted)]
    if c_titrant_diluted > 0.0:
        mixture.append(titrant.with_concentration(c_titrant_diluted))

    return solve_ph(mixture, kw=kw)


def simulate_titration(
    analyte: AqueousSpecies,
    analyte_volume_ml: float,
    titrant: StrongAcid | StrongBase,
    max_titrant_volume_ml: float | None = None,
    kw: float = KW_25C,
) -> TitrationSimulationResult:
    """Simulate a full aqueous acid-base titration curve with exact charge balance.

    Args:
        analyte: Immutable aqueous analyte species (strong/weak acid or base).
        analyte_volume_ml: Initial analyte volume in mL (> 0).
        titrant: Immutable strong titrant of opposite acid/base character.
        max_titrant_volume_ml: Optional upper volume limit in mL. Defaults to 2 * V_eq,last.
        kw: Water autoionization constant (default 1.0e-14 at 25 °C).

    Returns:
        Full-precision TitrationSimulationResult.
    """
    if analyte_volume_ml <= 0.0:
        raise ValueError("analyte_volume_ml must be strictly positive.")
    if analyte.concentration <= 0.0:
        raise ValueError("analyte concentration must be strictly positive.")
    if titrant.concentration <= 0.0:
        raise ValueError("titrant concentration must be strictly positive.")

    is_acid_analyte = isinstance(analyte, (StrongAcid, WeakAcid))
    is_base_titrant = isinstance(titrant, StrongBase)
    is_base_analyte = isinstance(analyte, (StrongBase, WeakBase))
    is_acid_titrant = isinstance(titrant, StrongAcid)

    if not ((is_acid_analyte and is_base_titrant) or (is_base_analyte and is_acid_titrant)):
        raise ValueError(
            "Acid analytes must be titrated with a strong base, and base analytes must be "
            "titrated with a strong acid."
        )

    if isinstance(analyte, (StrongAcid, StrongBase)):
        v_eq_step = (analyte.valence * analyte.concentration * analyte_volume_ml) / (
            titrant.concentration * titrant.valence
        )
        eq_volumes = [v_eq_step]
        half_eq_volumes: list[float] = []
        n_steps = 1
    else:
        n_steps = analyte.equivalence_steps
        v_eq_step = (analyte.concentration * analyte_volume_ml) / (
            titrant.concentration * titrant.valence
        )
        eq_volumes = [k * v_eq_step for k in range(1, n_steps + 1)]
        half_eq_volumes = [(k - 0.5) * v_eq_step for k in range(1, n_steps + 1)]

    v_eq_last = eq_volumes[-1]

    resolved_max_v = (
        float(max_titrant_volume_ml) if max_titrant_volume_ml is not None else 2.0 * v_eq_last
    )
    if resolved_max_v <= 0.0:
        raise ValueError("max_titrant_volume_ml must be strictly positive.")

    vol_grid = _build_smart_volume_grid(
        max_volume_ml=resolved_max_v,
        v_eq_step_ml=v_eq_step,
        eq_volumes=eq_volumes,
        half_eq_volumes=half_eq_volumes,
    )

    ph_list = [
        _solve_mixture_ph(analyte, analyte_volume_ml, titrant, float(v), kw=kw) for v in vol_grid
    ]
    ph_array = np.asarray(ph_list, dtype=np.float64)

    # First derivative dpH/dV using second-order accurate finite differences on non-uniform grid
    dph_dv_array = np.gradient(ph_array, vol_grid, edge_order=2)

    # Species fractional composition curves for weak acids / weak bases
    species_fractions: dict[str, tuple[float, ...]] | None = None
    if isinstance(analyte, WeakAcid):
        labels = analyte.resolved_species_labels
        matrix = [analyte.alpha_fractions(ph) for ph in ph_list]
        species_fractions = {
            label: tuple(row[idx] for row in matrix) for idx, label in enumerate(labels)
        }
    elif isinstance(analyte, WeakBase):
        labels = analyte.resolved_species_labels
        matrix = [analyte.alpha_fractions(ph, kw=kw) for ph in ph_list]
        species_fractions = {
            label: tuple(row[idx] for row in matrix) for idx, label in enumerate(labels)
        }

    # Exact key points
    initial_point = ComputedPoint(
        volume_ml=0.0,
        ph=ph_list[0],
        label="Initial Point",
    )

    equivalence_points = tuple(
        ComputedPoint(
            volume_ml=v_eq,
            ph=_solve_mixture_ph(analyte, analyte_volume_ml, titrant, v_eq, kw=kw),
            label="Equivalence Point" if n_steps == 1 else f"Equivalence Point {idx}",
        )
        for idx, v_eq in enumerate(eq_volumes, start=1)
    )

    half_equivalence_points: list[ComputedPoint] = []
    buffer_regions: list[ComputedBufferRegion] = []
    if isinstance(analyte, WeakAcid):
        for idx, (v_half, pka) in enumerate(
            zip(half_eq_volumes, analyte.pka_values, strict=True), 1
        ):
            ph_half = _solve_mixture_ph(analyte, analyte_volume_ml, titrant, v_half, kw=kw)
            half_label = "Half-Equivalence" if n_steps == 1 else f"Half-Equivalence {idx}"
            buf_label = (
                f"Buffer Window (pKa = {pka:.2f})"
                if n_steps == 1
                else f"Buffer Window {idx} (pKa{idx} = {pka:.2f})"
            )
            half_equivalence_points.append(
                ComputedPoint(volume_ml=v_half, ph=ph_half, label=half_label)
            )
            buffer_regions.append(
                ComputedBufferRegion(
                    pka=pka,
                    ph_min=pka - 1.0,
                    ph_max=pka + 1.0,
                    half_equivalence_volume_ml=v_half,
                    half_equivalence_ph=ph_half,
                    label=buf_label,
                )
            )
    elif isinstance(analyte, WeakBase):
        pkw = -math.log10(kw)
        # In base + strong acid titration, step 1 corresponds to pKb_1 (highest conjugate pKa)
        for idx, (v_half, pkb) in enumerate(
            zip(half_eq_volumes, analyte.pkb_values, strict=True), 1
        ):
            conj_pka = pkw - pkb
            ph_half = _solve_mixture_ph(analyte, analyte_volume_ml, titrant, v_half, kw=kw)
            half_label = "Half-Equivalence" if n_steps == 1 else f"Half-Equivalence {idx}"
            buf_label = (
                f"Buffer Window (pKa,conj = {conj_pka:.2f})"
                if n_steps == 1
                else f"Buffer Window {idx} (pKa,conj = {conj_pka:.2f})"
            )
            half_equivalence_points.append(
                ComputedPoint(volume_ml=v_half, ph=ph_half, label=half_label)
            )
            buffer_regions.append(
                ComputedBufferRegion(
                    pka=conj_pka,
                    ph_min=conj_pka - 1.0,
                    ph_max=conj_pka + 1.0,
                    half_equivalence_volume_ml=v_half,
                    half_equivalence_ph=ph_half,
                    label=buf_label,
                )
            )

    return TitrationSimulationResult(
        max_titrant_volume_ml=resolved_max_v,
        kw=kw,
        volumes_ml=tuple(float(v) for v in vol_grid),
        ph_values=tuple(ph_list),
        dph_dv=tuple(float(d) for d in dph_dv_array),
        species_fractions=species_fractions,
        initial_point=initial_point,
        equivalence_points=equivalence_points,
        half_equivalence_points=tuple(half_equivalence_points),
        buffer_regions=tuple(buffer_regions),
    )
