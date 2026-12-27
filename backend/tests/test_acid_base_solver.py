"""Unit tests for the decoupled exact charge-balance acid-base solver."""

import math

import pytest

from app.solvers.acid_base import (
    StrongAcid,
    StrongBase,
    WeakAcid,
    WeakBase,
    charge_balance_residual,
    simulate_titration,
    solve_ph,
)


def test_strong_acid_standard_and_dilute_ph() -> None:
    """0.1 M HCl gives pH 1.00; dilute 1e-8 M HCl accounts for water autoionization (~6.98)."""
    ph_standard = solve_ph([StrongAcid(concentration=0.1, formula="HCl")])
    assert ph_standard == pytest.approx(1.0, abs=1e-4)

    ph_dilute = solve_ph([StrongAcid(concentration=1e-8, formula="HCl")])
    # Exact analytic root of h^2 - 1e-8*h - 1e-14 = 0 is pH = 6.97829...
    assert ph_dilute == pytest.approx(6.9783, abs=1e-3)
    assert ph_dilute < 7.0


def test_strong_base_dilute_ph() -> None:
    """Dilute 1e-8 M NaOH gives slightly basic pH (~7.02), never 6.0."""
    ph_dilute = solve_ph([StrongBase(concentration=1e-8, formula="NaOH")])
    assert ph_dilute == pytest.approx(7.0217, abs=1e-3)
    assert ph_dilute > 7.0


def test_pure_water_ph_is_exact_seven() -> None:
    """Pure water with no added solute yields exact pH 7.000000 at Kw = 1e-14."""
    assert solve_ph([]) == pytest.approx(7.0, abs=1e-10)


def test_acetic_acid_plus_naoh_titration_milestones() -> None:
    """0.1 M Acetic Acid (25 mL, pKa=4.76) + 0.1 M NaOH hits textbook equilibrium points."""
    analyte = WeakAcid(
        concentration=0.1,
        pka_values=(4.76,),
        formula="CH₃COOH",
        species_labels=("CH₃COOH", "CH₃COO⁻"),
    )
    titrant = StrongBase(concentration=0.1, formula="NaOH")

    result = simulate_titration(analyte=analyte, analyte_volume_ml=25.0, titrant=titrant)

    # Initial point: pH ≈ 2.88
    assert result.initial_point.volume_ml == 0.0
    assert result.initial_point.ph == pytest.approx(2.883, abs=0.01)

    # Half-equivalence: V = 12.5 mL, pH ≈ 4.76
    assert len(result.half_equivalence_points) == 1
    half_eq = result.half_equivalence_points[0]
    assert half_eq.volume_ml == pytest.approx(12.5, abs=1e-9)
    assert half_eq.ph == pytest.approx(4.76, abs=0.01)

    # Buffer region: pKa ± 1
    assert len(result.buffer_regions) == 1
    assert result.buffer_regions[0].ph_min == pytest.approx(3.76, abs=1e-9)
    assert result.buffer_regions[0].ph_max == pytest.approx(5.76, abs=1e-9)

    # Equivalence point: V = 25.0 mL, pH ≈ 8.73 (hydrolysis of 0.05 M acetate)
    assert len(result.equivalence_points) == 1
    eq = result.equivalence_points[0]
    assert eq.volume_ml == pytest.approx(25.0, abs=1e-9)
    assert eq.ph == pytest.approx(8.7295, abs=0.01)

    # Default max volume is 2 * V_eq = 50.0 mL
    assert result.max_titrant_volume_ml == pytest.approx(50.0, abs=1e-9)

    # First derivative peak occurs at the equivalence volume
    max_deriv_idx = max(range(len(result.dph_dv)), key=lambda i: result.dph_dv[i])
    assert result.volumes_ml[max_deriv_idx] == pytest.approx(25.0, abs=0.05)

    # Species fractions sum to 1 everywhere and cross at half-equivalence (~0.5 / 0.5)
    assert result.species_fractions is not None
    assert set(result.species_fractions.keys()) == {"CH₃COOH", "CH₃COO⁻"}
    for ha, a_minus in zip(
        result.species_fractions["CH₃COOH"], result.species_fractions["CH₃COO⁻"], strict=True
    ):
        assert ha + a_minus == pytest.approx(1.0, abs=1e-12)


def test_ammonia_plus_hcl_titration_acidic_equivalence() -> None:
    """0.1 M NH3 (25 mL, pKb=4.75) + 0.1 M HCl has acidic equivalence at 25.0 mL (pH ≈ 5.28)."""
    analyte = WeakBase(
        concentration=0.1,
        pkb_values=(4.75,),
        formula="NH₃",
        species_labels=("NH₄⁺", "NH₃"),
    )
    titrant = StrongAcid(concentration=0.1, formula="HCl")

    result = simulate_titration(analyte=analyte, analyte_volume_ml=25.0, titrant=titrant)

    # Initial NH3 pH ≈ 11.12
    assert result.initial_point.ph == pytest.approx(11.12, abs=0.02)

    # Half-equivalence at 12.5 mL: pH ≈ pKa(NH4+) = 9.25
    assert len(result.half_equivalence_points) == 1
    assert result.half_equivalence_points[0].volume_ml == pytest.approx(12.5, abs=1e-9)
    assert result.half_equivalence_points[0].ph == pytest.approx(9.25, abs=0.01)

    # Acidic equivalence point at 25.0 mL: pH ≈ 5.28
    assert len(result.equivalence_points) == 1
    assert result.equivalence_points[0].volume_ml == pytest.approx(25.0, abs=1e-9)
    assert result.equivalence_points[0].ph == pytest.approx(5.276, abs=0.01)

    # Derivative is negative for base titrated with acid; minimum occurs at V_eq = 25.0 mL
    min_deriv_idx = min(range(len(result.dph_dv)), key=lambda i: result.dph_dv[i])
    assert result.volumes_ml[min_deriv_idx] == pytest.approx(25.0, abs=0.05)


def test_phosphoric_acid_polyprotic_equivalence_points() -> None:
    """0.1 M H3PO4 (25 mL) + 0.1 M NaOH shows 3 stoichiometric equivalence points & 4 species."""
    analyte = WeakAcid(
        concentration=0.1,
        pka_values=(2.15, 7.20, 12.35),
        formula="H₃PO₄",
        species_labels=("H₃PO₄", "H₂PO₄⁻", "HPO₄²⁻", "PO₄³⁻"),
    )
    titrant = StrongBase(concentration=0.1, formula="NaOH")

    result = simulate_titration(analyte=analyte, analyte_volume_ml=25.0, titrant=titrant)

    assert len(result.equivalence_points) == 3
    eq1, eq2, eq3 = result.equivalence_points

    assert eq1.volume_ml == pytest.approx(25.0, abs=1e-9)
    assert eq2.volume_ml == pytest.approx(50.0, abs=1e-9)
    assert eq3.volume_ml == pytest.approx(75.0, abs=1e-9)

    # Exact charge-balance equivalence pH values (including dilution & Kw):
    # eq1 ≈ 4.68, eq2 ≈ 9.66 (lower than naive (pKa2+pKa3)/2 = 9.78 due to Kw), eq3 ≈ 12.16
    assert eq1.ph == pytest.approx(4.68, abs=0.05)
    assert eq2.ph == pytest.approx(9.663, abs=0.01)
    assert eq3.ph > 11.8
    assert eq1.ph < eq2.ph < eq3.ph

    # Species fractions include all 4 protonation states and sum to 1 everywhere
    assert result.species_fractions is not None
    assert list(result.species_fractions.keys()) == ["H₃PO₄", "H₂PO₄⁻", "HPO₄²⁻", "PO₄³⁻"]
    for idx in range(len(result.volumes_ml)):
        total_alpha = sum(vals[idx] for vals in result.species_fractions.values())
        assert total_alpha == pytest.approx(1.0, abs=1e-12)


def test_charge_balance_residual_accuracy_and_immutability() -> None:
    """Solver enforces electroneutrality to tight tolerance and species are immutable."""
    acid = WeakAcid(concentration=0.05, pka_values=(4.20,))
    base = StrongBase(concentration=0.025)
    ph = solve_ph([acid, base])
    assert math.isclose(charge_balance_residual(ph, [acid, base]), 0.0, abs_tol=1e-11)

    with pytest.raises(AttributeError):
        acid.concentration = 0.2  # type: ignore[misc]


def test_mismatched_acid_acid_rejected_by_solver() -> None:
    """Pure solver raises ValueError on mismatched acid + strong acid titration."""
    with pytest.raises(ValueError, match="strong base"):
        simulate_titration(
            analyte=StrongAcid(concentration=0.1),
            analyte_volume_ml=25.0,
            titrant=StrongAcid(concentration=0.1),
        )
