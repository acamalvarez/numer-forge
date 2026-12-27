"""Unit tests for the decoupled coupled 1D PFR ODE solver."""

import math

import pytest

from app.solvers.pfr import FeedConditions, ReactionKinetics, simulate_pfr


def _make_first_order_liquid(k: float = 0.05) -> ReactionKinetics:
    return ReactionKinetics(
        name="First-Order Liquid",
        equation="A → C",
        phase="liquid",
        reversible=False,
        species_a="A",
        species_b=None,
        species_c="C",
        species_d=None,
        nu_b=0.0,
        nu_c=1.0,
        nu_d=0.0,
        order_a=1.0,
        order_b=0.0,
        order_c=0.0,
        order_d=0.0,
        k_ref=k,
        t_ref_k=300.0,
        ea_kj_per_mol=50.0,
        delta_h_rxn_kj_per_mol=-40.0,
        kc_ref=None,
        cp_mix_j_per_mol_a_k=1000.0,
    )


def test_isothermal_first_order_matches_exact_analytical_solution() -> None:
    """Isothermal 1st-order liquid PFR matches X(V) = 1 - exp(-kV/v0) & Levenspiel CSTR ratio."""
    k = 0.05
    fa0 = 0.1
    ca0 = 2.0
    v0 = fa0 / ca0  # 0.05 L/s
    v_max = 3.0
    x_target = 0.80

    res = simulate_pfr(
        kinetics=_make_first_order_liquid(k=k),
        feed=FeedConditions(
            fa0_mol_per_s=fa0,
            ca0_mol_per_l=ca0,
            theta_b=0.0,
            ya0=1.0,
            t0_k=300.0,
            reactor_volume_l=v_max,
            target_conversion=x_target,
            thermal_mode="isothermal",
        ),
    )

    expected_x_out = 1.0 - math.exp(-k * v_max / v0)
    expected_v_pfr = (v0 / k) * math.log(1.0 / (1.0 - x_target))
    expected_v_cstr = (v0 / k) * (x_target / (1.0 - x_target))

    assert res.outlet_conversion == pytest.approx(expected_x_out, rel=1e-5)
    assert res.sizing.reached is True
    assert res.sizing.pfr_volume_l == pytest.approx(expected_v_pfr, rel=1e-5)
    assert res.sizing.cstr_volume_l == pytest.approx(expected_v_cstr, rel=1e-5)
    assert res.sizing.cstr_to_pfr_ratio is not None
    assert res.sizing.cstr_to_pfr_ratio > 2.4  # 4 / ln(5) ≈ 2.485
    assert res.outlet_temp_k == pytest.approx(300.0, abs=1e-10)


def test_isothermal_second_order_matches_exact_analytical_solution() -> None:
    """Isothermal 2nd-order liquid PFR matches V_PFR = (v0 / (k * CA0)) * X / (1 - X)."""
    k = 0.02
    fa0 = 0.1
    ca0 = 2.0
    v0 = fa0 / ca0
    x_target = 0.75

    kinetics = ReactionKinetics(
        name="Second-Order Liquid",
        equation="A → C",
        phase="liquid",
        reversible=False,
        species_a="A",
        species_b=None,
        species_c="C",
        species_d=None,
        nu_b=0.0,
        nu_c=1.0,
        nu_d=0.0,
        order_a=2.0,
        order_b=0.0,
        order_c=0.0,
        order_d=0.0,
        k_ref=k,
        t_ref_k=300.0,
        ea_kj_per_mol=40.0,
        delta_h_rxn_kj_per_mol=-30.0,
        kc_ref=None,
        cp_mix_j_per_mol_a_k=1000.0,
    )

    res = simulate_pfr(
        kinetics=kinetics,
        feed=FeedConditions(
            fa0_mol_per_s=fa0,
            ca0_mol_per_l=ca0,
            theta_b=0.0,
            ya0=1.0,
            t0_k=300.0,
            reactor_volume_l=10.0,
            target_conversion=x_target,
            thermal_mode="isothermal",
        ),
    )

    expected_v_pfr = (v0 / (k * ca0)) * (x_target / (1.0 - x_target))
    assert res.sizing.reached is True
    assert res.sizing.pfr_volume_l == pytest.approx(expected_v_pfr, rel=1e-4)
    assert res.sizing.cstr_volume_l is not None
    assert res.sizing.cstr_volume_l > res.sizing.pfr_volume_l


def test_gas_phase_molar_expansion_dilutes_and_lowers_conversion() -> None:
    """Positive gas-phase expansion (ε = +1) reduces conversion vs. ε = 0 at same volume."""
    kinetics_gas = ReactionKinetics(
        name="Gas Cracking",
        equation="A → C + D",
        phase="gas",
        reversible=False,
        species_a="A",
        species_b=None,
        species_c="C",
        species_d="D",
        nu_b=0.0,
        nu_c=1.0,
        nu_d=1.0,
        order_a=1.0,
        order_b=0.0,
        order_c=0.0,
        order_d=0.0,
        k_ref=0.05,
        t_ref_k=1000.0,
        ea_kj_per_mol=200.0,
        delta_h_rxn_kj_per_mol=120.0,
        kc_ref=None,
        cp_mix_j_per_mol_a_k=130.0,
    )
    kinetics_no_exp = ReactionKinetics(
        **{**kinetics_gas.__dict__, "nu_d": 0.0, "species_d": None}
    )

    feed = FeedConditions(
        fa0_mol_per_s=0.05,
        ca0_mol_per_l=0.012,
        theta_b=0.0,
        ya0=1.0,
        t0_k=1000.0,
        reactor_volume_l=80.0,
        target_conversion=0.50,
        thermal_mode="isothermal",
    )

    res_exp = simulate_pfr(kinetics=kinetics_gas, feed=feed)
    res_no_exp = simulate_pfr(kinetics=kinetics_no_exp, feed=feed)

    assert res_exp.epsilon == pytest.approx(1.0)
    assert res_no_exp.epsilon == pytest.approx(0.0)
    assert res_exp.outlet_conversion < res_no_exp.outlet_conversion


def test_reversible_adiabatic_respects_equilibrium_conversion_bound() -> None:
    """Reversible exothermic n-butane isomerization stays bounded by X_eq(T(V))."""
    kinetics = ReactionKinetics(
        name="n-Butane Isomerization",
        equation="n-C4H10 ⇌ i-C4H10",
        phase="liquid",
        reversible=True,
        species_a="n-C4H10",
        species_b=None,
        species_c="i-C4H10",
        species_d=None,
        nu_b=0.0,
        nu_c=1.0,
        nu_d=0.0,
        order_a=1.0,
        order_b=0.0,
        order_c=1.0,
        order_d=0.0,
        k_ref=0.00864,
        t_ref_k=360.0,
        ea_kj_per_mol=65.7,
        delta_h_rxn_kj_per_mol=-6.90,
        kc_ref=2.51,
        cp_mix_j_per_mol_a_k=159.0,
    )
    res = simulate_pfr(
        kinetics=kinetics,
        feed=FeedConditions(
            fa0_mol_per_s=0.50,
            ca0_mol_per_l=9.3,
            theta_b=0.0,
            ya0=1.0,
            t0_k=330.0,
            reactor_volume_l=50.0,
            target_conversion=0.65,
            thermal_mode="adiabatic",
        ),
    )

    assert res.equilibrium_conversions is not None
    assert res.outlet_eq_conversion is not None
    assert res.outlet_temp_k > 330.0
    for x_val, x_eq in zip(res.conversions, res.equilibrium_conversions, strict=True):
        assert x_val <= x_eq + 1e-6


def test_jacket_cooling_suppresses_hotspot_and_ergun_drops_pressure() -> None:
    """Higher Ua lowers peak hotspot T_max; Ergun alpha_p > 0 reduces P/P0 and conversion."""
    kinetics_gas = ReactionKinetics(
        name="Exothermic Gas Catalytic",
        equation="A + 0.5 B → C",
        phase="gas",
        reversible=False,
        species_a="A",
        species_b="B",
        species_c="C",
        species_d=None,
        nu_b=0.5,
        nu_c=1.0,
        nu_d=0.0,
        order_a=1.0,
        order_b=0.5,
        order_c=0.0,
        order_d=0.0,
        k_ref=0.45,
        t_ref_k=500.0,
        ea_kj_per_mol=72.0,
        delta_h_rxn_kj_per_mol=-105.0,
        kc_ref=None,
        cp_mix_j_per_mol_a_k=320.0,
    )

    base_feed = FeedConditions(
        fa0_mol_per_s=0.02,
        ca0_mol_per_l=0.025,
        theta_b=2.0,
        ya0=0.10,
        t0_k=500.0,
        reactor_volume_l=40.0,
        target_conversion=0.50,
        thermal_mode="jacketed",
        ua_w_per_l_k=10.0,
        ta_k=490.0,
        alpha_p_per_l=0.0,
    )
    cooled_feed = FeedConditions(**{**base_feed.__dict__, "ua_w_per_l_k": 60.0})
    pdrop_feed = FeedConditions(**{**base_feed.__dict__, "alpha_p_per_l": 0.015})

    res_base = simulate_pfr(kinetics_gas, base_feed)
    res_cooled = simulate_pfr(kinetics_gas, cooled_feed)
    res_pdrop = simulate_pfr(kinetics_gas, pdrop_feed)

    assert res_base.peak_temp_k > 505.0
    assert res_cooled.peak_temp_k < res_base.peak_temp_k
    assert res_base.outlet_pressure_ratio == pytest.approx(1.0, abs=1e-9)
    assert res_pdrop.outlet_pressure_ratio < 0.80
    assert res_pdrop.outlet_conversion < res_base.outlet_conversion
