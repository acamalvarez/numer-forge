"""Unit tests for the decoupled exact adiabatic calorimetry & enthalpy-balance solver."""

import math

import pytest

from app.data.store import load_reference_data
from app.solvers.calorimetry import (
    CombustionFuel,
    ShomateRange,
    ShomateSpecies,
    ThermalBody,
    solve_adiabatic_flame,
    solve_reaction_calorimetry,
    solve_thermal_mixing,
)


def test_copper_in_water_exact_equilibrium() -> None:
    """100 g Cu at 100 °C + 200 g water at 20 °C -> T_eq ≈ 23.5188 °C with zero residual."""
    copper = ThermalBody(name="Copper", mass_g=100.0, cp_j_per_g_k=0.385, initial_temp_c=100.0)
    water = ThermalBody(name="Water", mass_g=200.0, cp_j_per_g_k=4.184, initial_temp_c=20.0)

    res = solve_thermal_mixing(sample=copper, bath=water, bath_is_water=True)

    assert res.phase_status == "no_phase_change"
    assert res.equilibrium_temp_c == pytest.approx(23.5188, abs=1e-3)
    assert res.equilibrium_temp_k == pytest.approx(296.6688, abs=1e-3)
    assert abs(res.energy_residual_j) < 1e-9
    assert math.isclose(sum(t.enthalpy_kj for t in res.energy_breakdown), 0.0, abs_tol=1e-9)


def test_ice_partial_melt_pins_at_zero_celsius() -> None:
    """100 g ice (-10 °C) + 100 g water (40 °C) lands on two-phase plateau at 0.00 °C."""
    empty_sample = ThermalBody(name="None", mass_g=0.0, cp_j_per_g_k=0.385, initial_temp_c=25.0)
    water = ThermalBody(name="Water", mass_g=100.0, cp_j_per_g_k=4.184, initial_temp_c=40.0)

    res = solve_thermal_mixing(
        sample=empty_sample,
        bath=water,
        bath_is_water=True,
        ice_mass_g=100.0,
        ice_temp_c=-10.0,
    )

    assert res.phase_status == "two_phase_ice_water"
    assert res.equilibrium_temp_c == pytest.approx(0.0, abs=1e-12)
    # Exact analytical melted mass: (16736 - 2093) / 333.55 = 43.9005 g
    assert res.ice_melted_g == pytest.approx(43.9005, abs=1e-2)
    assert res.ice_remaining_g == pytest.approx(56.0995, abs=1e-2)
    assert res.ice_remaining_fraction == pytest.approx(56.0995 / 200.0, abs=1e-3)
    assert abs(res.energy_residual_j) < 1e-9


def test_ice_complete_melt_above_zero() -> None:
    """20 g ice (0 °C) + 200 g water (50 °C) melts completely -> T_eq ≈ 38.20 °C."""
    empty_sample = ThermalBody(name="None", mass_g=0.0, cp_j_per_g_k=0.385, initial_temp_c=25.0)
    water = ThermalBody(name="Water", mass_g=200.0, cp_j_per_g_k=4.184, initial_temp_c=50.0)

    res = solve_thermal_mixing(
        sample=empty_sample,
        bath=water,
        bath_is_water=True,
        ice_mass_g=20.0,
        ice_temp_c=0.0,
    )

    assert res.phase_status == "all_liquid"
    # H_init = 200*4.184*50 - 20*333.55 = 35169 J -> T = 35169 / (220*4.184) = 38.207 °C
    assert res.equilibrium_temp_c == pytest.approx(38.207, abs=0.02)
    assert res.ice_melted_g == pytest.approx(20.0, abs=1e-9)
    assert res.ice_remaining_g == 0.0
    assert abs(res.energy_residual_j) < 1e-9


def test_coffee_cup_exothermic_and_endothermic_reactions() -> None:
    """HCl + NaOH neutralization raises temperature ~6.85 °C; NH4NO3 dissolution cools solution."""
    # Exothermic neutralization: 0.05 mol HCl + 0.05 mol NaOH in 100 mL water
    exo = solve_reaction_calorimetry(
        delta_h_rxn_kj_per_mol=-57.32,
        moles_a=0.05,
        moles_b=0.05,
        stoich_a=1.0,
        stoich_b=1.0,
        reactant_a_label="HCl",
        reactant_b_label="NaOH",
        solution_volume_ml=100.0,
        initial_temp_c=25.0,
        calorimeter_c_j_per_k=0.0,
    )
    assert exo.limiting_reagent == "Stoichiometric (Equimolar)"
    assert exo.heat_released_kj == pytest.approx(2.866, abs=1e-4)
    assert exo.delta_t_c == pytest.approx(2866.0 / 418.4, abs=1e-3)
    assert exo.final_temp_c == pytest.approx(31.85, abs=0.01)
    assert abs(exo.energy_residual_j) < 1e-9

    # Endothermic NH4NO3 cold-pack dissolution: 0.10 mol in 100 mL water
    endo = solve_reaction_calorimetry(
        delta_h_rxn_kj_per_mol=25.69,
        moles_a=0.10,
        moles_b=5.0,
        stoich_a=1.0,
        stoich_b=1.0,
        reactant_a_label="NH₄NO₃(s)",
        reactant_b_label="Water",
        solution_volume_ml=100.0,
        initial_temp_c=25.0,
    )
    assert endo.limiting_reagent == "NH₄NO₃(s)"
    assert endo.delta_t_c < -6.0
    assert endo.final_temp_c == pytest.approx(25.0 - 2569.0 / 418.4, abs=0.01)


def test_methane_air_shomate_adiabatic_flame() -> None:
    """Stoichiometric CH4 + air at 298.15 K gives exact complete-combustion T_ad ≈ 2327 K."""
    store = load_reference_data()
    species_map = {
        sp_id: ShomateSpecies(
            species_id=rec.id,
            name=rec.name,
            formula=rec.formula,
            delta_hf_298_kj_per_mol=rec.delta_hf_298_kj_per_mol,
            ranges=tuple(
                ShomateRange(
                    t_min_k=r.t_min_k,
                    t_max_k=r.t_max_k,
                    a=r.a,
                    b=r.b,
                    c=r.c,
                    d=r.d,
                    e=r.e,
                )
                for r in rec.ranges
            ),
        )
        for sp_id, rec in store.shomate_species_by_id.items()
    }
    ch4_rec = store.get_fuel("methane")
    assert ch4_rec is not None
    fuel = CombustionFuel(
        fuel_id=ch4_rec.id,
        species=species_map[ch4_rec.species_id],
        name=ch4_rec.name,
        formula=ch4_rec.formula,
        equation=ch4_rec.equation,
        nu_o2=ch4_rec.nu_o2,
        nu_co2=ch4_rec.nu_co2,
        nu_h2o=ch4_rec.nu_h2o,
    )

    res = solve_adiabatic_flame(
        fuel=fuel,
        oxidizer="air",
        equivalence_ratio=1.0,
        inlet_temp_k=298.15,
        species_map=species_map,
    )

    # Complete-combustion CH4-air adiabatic flame temperature is ~2327 K (no dissociation)
    assert 2280.0 <= res.adiabatic_temp_k <= 2360.0
    # Naive constant-Cp estimate substantially overpredicts T_ad (> 2700 K)
    assert res.constant_cp_temp_k > res.adiabatic_temp_k + 350.0
    assert res.delta_h_combustion_kj_per_mol == pytest.approx(-802.29, abs=0.2)
    assert abs(res.energy_residual_j) < 1e-6
    assert res.percent_excess_air == pytest.approx(0.0, abs=1e-9)
