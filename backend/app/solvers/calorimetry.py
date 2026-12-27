"""Exact adiabatic calorimetry and enthalpy-balance physics solver.

Pure numerical thermodynamics module completely decoupled from FastAPI and
Pydantic schemas. Implements three unified First-Law enthalpy balance solvers
using immutable domain value objects and scipy.optimize.brentq:

1. Thermal mixing & ice–water latent-heat phase-change equilibrium
2. Constant-pressure coffee-cup reaction calorimetry & Newton cooling curves
3. NIST Shomate Cp(T) gas-phase adiabatic flame temperature & equivalence sweep
"""

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Literal

import numpy as np
from scipy.optimize import brentq

KELVIN_OFFSET: float = 273.15
T_REF_K: float = 298.15
CP_WATER_J_PER_G_K: float = 4.184
CP_ICE_J_PER_G_K: float = 2.093
DH_FUS_WATER_J_PER_G: float = 333.55
AIR_N2_TO_O2_RATIO: float = 79.0 / 21.0


@dataclass(frozen=True)
class EnergyBreakdownTerm:
    """Single signed enthalpy change ΔH (kJ) in an adiabatic balance."""

    label: str
    enthalpy_kj: float
    category: Literal["source", "sink", "latent", "calorimeter"]


@dataclass(frozen=True)
class ThermalBody:
    """Immutable constant-Cp thermal mass (solid or non-phase-changing liquid)."""

    name: str
    mass_g: float
    cp_j_per_g_k: float
    initial_temp_c: float

    @property
    def heat_capacity_j_per_k(self) -> float:
        return self.mass_g * self.cp_j_per_g_k


@dataclass(frozen=True)
class ShomateRange:
    """Single temperature interval of a NIST Shomate Cp(T) polynomial."""

    t_min_k: float
    t_max_k: float
    a: float
    b: float
    c: float
    d: float
    e: float

    def cp_j_per_mol_k(self, temp_k: float) -> float:
        """Evaluate molar heat capacity Cp°(T) in J/(mol·K)."""
        t = temp_k / 1000.0
        return self.a + self.b * t + self.c * t**2 + self.d * t**3 + self.e / (t**2)

    def enthalpy_primitive_kj_per_mol(self, temp_k: float) -> float:
        """Evaluate antiderivative ∫ Cp°(T) dT in kJ/mol (since t = T/1000)."""
        t = temp_k / 1000.0
        return (
            self.a * t
            + 0.5 * self.b * t**2
            + (self.c / 3.0) * t**3
            + 0.25 * self.d * t**4
            - self.e / t
        )


@dataclass(frozen=True)
class ShomateSpecies:
    """Immutable gas-phase species with piecewise NIST Shomate Cp(T) data."""

    species_id: str
    name: str
    formula: str
    delta_hf_298_kj_per_mol: float
    ranges: tuple[ShomateRange, ...]

    def _sorted_ranges(self) -> tuple[ShomateRange, ...]:
        return tuple(sorted(self.ranges, key=lambda r: r.t_min_k))

    def cp_j_per_mol_k(self, temp_k: float) -> float:
        """Evaluate Cp°(T) in J/(mol·K), clamping smoothly to edge range if needed."""
        ordered = self._sorted_ranges()
        for r in ordered:
            if r.t_min_k <= temp_k <= r.t_max_k:
                return r.cp_j_per_mol_k(temp_k)
        if temp_k < ordered[0].t_min_k:
            return ordered[0].cp_j_per_mol_k(temp_k)
        return ordered[-1].cp_j_per_mol_k(temp_k)

    def sensible_enthalpy_kj_per_mol(self, t1_k: float, t2_k: float) -> float:
        """Exact piecewise analytical integral ∫_{t1}^{t2} Cp°(T) dT in kJ/mol."""
        if t1_k == t2_k:
            return 0.0
        sign = 1.0
        lo, hi = t1_k, t2_k
        if hi < lo:
            lo, hi = hi, lo
            sign = -1.0

        ordered = self._sorted_ranges()
        total_kj = 0.0
        n_ranges = len(ordered)

        for idx, r in enumerate(ordered):
            seg_min = -float("inf") if idx == 0 else r.t_min_k
            seg_max = float("inf") if idx == n_ranges - 1 else r.t_max_k
            a = max(lo, seg_min)
            b = min(hi, seg_max)
            if b > a:
                total_kj += r.enthalpy_primitive_kj_per_mol(b) - r.enthalpy_primitive_kj_per_mol(a)

        return sign * total_kj


@dataclass(frozen=True)
class CombustionFuel:
    """Immutable complete-combustion stoichiometry for a gas-phase fuel."""

    fuel_id: str
    species: ShomateSpecies
    name: str
    formula: str
    equation: str
    nu_o2: float
    nu_co2: float
    nu_h2o: float


# ---------------------------------------------------------------------------
# Mode 1: Thermal Mixing & Ice Phase-Change Equilibrium
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class ThermalMixingResult:
    """Full-precision output of thermal mixing with optional ice phase change."""

    equilibrium_temp_c: float
    equilibrium_temp_k: float
    bath_delta_t_c: float
    total_heat_transferred_kj: float
    phase_status: Literal["all_liquid", "two_phase_ice_water", "all_solid_ice", "no_phase_change"]
    ice_melted_g: float
    ice_remaining_g: float
    ice_remaining_fraction: float
    energy_residual_j: float
    energy_breakdown: tuple[EnergyBreakdownTerm, ...]
    sweep_x_label: str
    sweep_x_values: tuple[float, ...]
    sweep_eq_temp_c: tuple[float, ...]
    sweep_ice_remaining_fraction: tuple[float, ...]


def _solve_mixing_single_point(
    sample: ThermalBody,
    bath: ThermalBody,
    bath_is_water: bool,
    ice_mass_g: float,
    ice_temp_c: float,
    calorimeter_c_j_per_k: float,
) -> tuple[
    float,
    Literal["all_liquid", "two_phase_ice_water", "all_solid_ice", "no_phase_change"],
    float,
    float,
    float,
    float,
    tuple[EnergyBreakdownTerm, ...],
]:
    """Solve single adiabatic thermal mixing equilibrium point via exact enthalpy balance."""
    c_sample = sample.heat_capacity_j_per_k
    c_cal = calorimeter_c_j_per_k

    # Case A: No ice added and bath does not undergo ice/water phase transition
    if ice_mass_g == 0.0:
        c_bath = bath.heat_capacity_j_per_k

        def residual_simple(temp_c: float) -> float:
            return (
                c_sample * (temp_c - sample.initial_temp_c)
                + c_bath * (temp_c - bath.initial_temp_c)
                + c_cal * (temp_c - bath.initial_temp_c)
            )

        t_lo = min(sample.initial_temp_c, bath.initial_temp_c) - 1.0
        t_hi = max(sample.initial_temp_c, bath.initial_temp_c) + 1.0
        t_eq = float(brentq(residual_simple, t_lo, t_hi, xtol=1e-12, rtol=1e-12))

        q_sample_j = c_sample * (t_eq - sample.initial_temp_c)
        q_bath_j = c_bath * (t_eq - bath.initial_temp_c)
        q_cal_j = c_cal * (t_eq - bath.initial_temp_c)
        residual_j = q_sample_j + q_bath_j + q_cal_j

        terms: list[EnergyBreakdownTerm] = []
        if sample.mass_g > 0.0:
            terms.append(
                EnergyBreakdownTerm(
                    label=f"Sample ({sample.name})",
                    enthalpy_kj=q_sample_j / 1000.0,
                    category="source" if q_sample_j < 0 else "sink",
                )
            )
        terms.append(
            EnergyBreakdownTerm(
                label=f"Bath ({bath.name})",
                enthalpy_kj=q_bath_j / 1000.0,
                category="source" if q_bath_j < 0 else "sink",
            )
        )
        if c_cal > 0.0:
            terms.append(
                EnergyBreakdownTerm(
                    label="Calorimeter Vessel",
                    enthalpy_kj=q_cal_j / 1000.0,
                    category="calorimeter",
                )
            )

        return (t_eq, "no_phase_change", 0.0, 0.0, 0.0, residual_j, tuple(terms))

    # Case B: Water bath + ice phase-change equilibrium (reference: liquid water at 0 °C)
    if not bath_is_water:
        raise ValueError("Ice phase-change equilibrium requires a liquid water bath.")

    m_water = bath.mass_g
    m_total_h2o = m_water + ice_mass_g

    # Total initial enthalpy relative to 0 °C liquid water and 0 °C sample/calorimeter
    h_init_j = (
        c_sample * sample.initial_temp_c
        + c_cal * bath.initial_temp_c
        + m_water * CP_WATER_J_PER_G_K * bath.initial_temp_c
        + ice_mass_g * (-DH_FUS_WATER_J_PER_G + CP_ICE_J_PER_G_K * ice_temp_c)
    )
    h_all_solid_0_j = -m_total_h2o * DH_FUS_WATER_J_PER_G

    if h_init_j > 0.0:
        # All ice melts and final mixture is liquid water at T_eq > 0 °C
        def residual_liquid(temp_c: float) -> float:
            h_final = (c_sample + c_cal + m_total_h2o * CP_WATER_J_PER_G_K) * temp_c
            return h_final - h_init_j

        t_upper = max(sample.initial_temp_c, bath.initial_temp_c, 100.0) + 10.0
        t_eq = float(brentq(residual_liquid, 0.0, t_upper, xtol=1e-12, rtol=1e-12))
        phase_status: Literal[
            "all_liquid", "two_phase_ice_water", "all_solid_ice", "no_phase_change"
        ] = "all_liquid"
        ice_remaining_g = 0.0
        ice_melted_g = ice_mass_g

        q_sample_j = c_sample * (t_eq - sample.initial_temp_c)
        q_bath_j = m_water * CP_WATER_J_PER_G_K * (t_eq - bath.initial_temp_c)
        q_cal_j = c_cal * (t_eq - bath.initial_temp_c)
        q_ice_warm_j = ice_mass_g * CP_ICE_J_PER_G_K * (0.0 - ice_temp_c)
        q_latent_j = ice_mass_g * DH_FUS_WATER_J_PER_G
        q_meltwater_warm_j = ice_mass_g * CP_WATER_J_PER_G_K * (t_eq - 0.0)
        residual_j = (
            q_sample_j + q_bath_j + q_cal_j + q_ice_warm_j + q_latent_j + q_meltwater_warm_j
        )

        terms_list: list[EnergyBreakdownTerm] = []
        if sample.mass_g > 0.0:
            terms_list.append(
                EnergyBreakdownTerm(
                    label=f"Sample ({sample.name})",
                    enthalpy_kj=q_sample_j / 1000.0,
                    category="source" if q_sample_j < 0 else "sink",
                )
            )
        terms_list.append(
            EnergyBreakdownTerm(
                label="Water Bath Sensible",
                enthalpy_kj=q_bath_j / 1000.0,
                category="source" if q_bath_j < 0 else "sink",
            )
        )
        if q_ice_warm_j != 0.0:
            terms_list.append(
                EnergyBreakdownTerm(
                    label="Ice Warming (to 0 °C)",
                    enthalpy_kj=q_ice_warm_j / 1000.0,
                    category="sink",
                )
            )
        terms_list.append(
            EnergyBreakdownTerm(
                label="Latent Heat of Fusion",
                enthalpy_kj=q_latent_j / 1000.0,
                category="latent",
            )
        )
        terms_list.append(
            EnergyBreakdownTerm(
                label="Meltwater Heating",
                enthalpy_kj=q_meltwater_warm_j / 1000.0,
                category="sink",
            )
        )
        if c_cal > 0.0:
            terms_list.append(
                EnergyBreakdownTerm(
                    label="Calorimeter Vessel",
                    enthalpy_kj=q_cal_j / 1000.0,
                    category="calorimeter",
                )
            )

    elif h_init_j >= h_all_solid_0_j:
        # Two-phase ice–water equilibrium pinned at exact 0.0 °C
        t_eq = 0.0
        phase_status = "two_phase_ice_water"
        ice_remaining_g = float(-h_init_j / DH_FUS_WATER_J_PER_G)
        net_melted_g = ice_mass_g - ice_remaining_g
        ice_melted_g = max(0.0, net_melted_g)

        q_sample_j = c_sample * (0.0 - sample.initial_temp_c)
        q_bath_j = m_water * CP_WATER_J_PER_G_K * (0.0 - bath.initial_temp_c)
        q_cal_j = c_cal * (0.0 - bath.initial_temp_c)
        q_ice_warm_j = ice_mass_g * CP_ICE_J_PER_G_K * (0.0 - ice_temp_c)
        q_latent_j = net_melted_g * DH_FUS_WATER_J_PER_G
        residual_j = q_sample_j + q_bath_j + q_cal_j + q_ice_warm_j + q_latent_j

        terms_list = []
        if sample.mass_g > 0.0:
            terms_list.append(
                EnergyBreakdownTerm(
                    label=f"Sample ({sample.name})",
                    enthalpy_kj=q_sample_j / 1000.0,
                    category="source" if q_sample_j < 0 else "sink",
                )
            )
        terms_list.append(
            EnergyBreakdownTerm(
                label="Water Bath Cooling (to 0 °C)",
                enthalpy_kj=q_bath_j / 1000.0,
                category="source" if q_bath_j < 0 else "sink",
            )
        )
        if q_ice_warm_j != 0.0:
            terms_list.append(
                EnergyBreakdownTerm(
                    label="Ice Warming (to 0 °C)",
                    enthalpy_kj=q_ice_warm_j / 1000.0,
                    category="sink",
                )
            )
        terms_list.append(
            EnergyBreakdownTerm(
                label="Latent Heat (Partial Melt)"
                if net_melted_g >= 0
                else "Latent Heat (Freezing)",
                enthalpy_kj=q_latent_j / 1000.0,
                category="latent",
            )
        )
        if c_cal > 0.0:
            terms_list.append(
                EnergyBreakdownTerm(
                    label="Calorimeter Vessel",
                    enthalpy_kj=q_cal_j / 1000.0,
                    category="calorimeter",
                )
            )
    else:
        # All liquid water freezes and total solid ice cools below 0 °C
        def residual_solid(temp_c: float) -> float:
            h_final = h_all_solid_0_j + (c_sample + c_cal + m_total_h2o * CP_ICE_J_PER_G_K) * temp_c
            return h_final - h_init_j

        t_lower = min(sample.initial_temp_c, ice_temp_c, -100.0) - 50.0
        t_eq = float(brentq(residual_solid, t_lower, 0.0, xtol=1e-12, rtol=1e-12))
        phase_status = "all_solid_ice"
        ice_remaining_g = m_total_h2o
        ice_melted_g = 0.0

        q_sample_j = c_sample * (t_eq - sample.initial_temp_c)
        q_bath_cool_j = m_water * CP_WATER_J_PER_G_K * (0.0 - bath.initial_temp_c)
        q_freeze_j = -m_water * DH_FUS_WATER_J_PER_G
        q_solid_cool_j = (
            m_water * CP_ICE_J_PER_G_K * (t_eq - 0.0)
            + ice_mass_g * CP_ICE_J_PER_G_K * (t_eq - ice_temp_c)
        )
        q_cal_j = c_cal * (t_eq - bath.initial_temp_c)
        residual_j = q_sample_j + q_bath_cool_j + q_freeze_j + q_solid_cool_j + q_cal_j

        terms_list = []
        if sample.mass_g > 0.0:
            terms_list.append(
                EnergyBreakdownTerm(
                    label=f"Sample ({sample.name})",
                    enthalpy_kj=q_sample_j / 1000.0,
                    category="source" if q_sample_j < 0 else "sink",
                )
            )
        terms_list.append(
            EnergyBreakdownTerm(
                label="Water Bath Cooling (to 0 °C)",
                enthalpy_kj=q_bath_cool_j / 1000.0,
                category="source",
            )
        )
        terms_list.append(
            EnergyBreakdownTerm(
                label="Latent Heat of Freezing",
                enthalpy_kj=q_freeze_j / 1000.0,
                category="latent",
            )
        )
        terms_list.append(
            EnergyBreakdownTerm(
                label="Solid Ice Cooling",
                enthalpy_kj=q_solid_cool_j / 1000.0,
                category="sink" if q_solid_cool_j >= 0 else "source",
            )
        )
        if c_cal > 0.0:
            terms_list.append(
                EnergyBreakdownTerm(
                    label="Calorimeter Vessel",
                    enthalpy_kj=q_cal_j / 1000.0,
                    category="calorimeter",
                )
            )

    ice_fraction = ice_remaining_g / m_total_h2o if m_total_h2o > 0.0 else 0.0
    return (
        t_eq,
        phase_status,
        ice_melted_g,
        ice_remaining_g,
        ice_fraction,
        residual_j,
        tuple(terms_list),
    )


def solve_thermal_mixing(
    sample: ThermalBody,
    bath: ThermalBody,
    bath_is_water: bool = True,
    ice_mass_g: float = 0.0,
    ice_temp_c: float = 0.0,
    calorimeter_c_j_per_k: float = 0.0,
) -> ThermalMixingResult:
    """Solve adiabatic thermal mixing equilibrium and compute a parametric mass sweep."""
    (
        t_eq,
        phase_status,
        ice_melted_g,
        ice_remaining_g,
        ice_fraction,
        residual_j,
        terms,
    ) = _solve_mixing_single_point(
        sample=sample,
        bath=bath,
        bath_is_water=bath_is_water,
        ice_mass_g=ice_mass_g,
        ice_temp_c=ice_temp_c,
        calorimeter_c_j_per_k=calorimeter_c_j_per_k,
    )

    total_heat_kj = sum(t.enthalpy_kj for t in terms if t.enthalpy_kj > 0.0)

    # Sweep added ice mass when ice is present (reveals 0 °C melting plateau), else sample mass
    if ice_mass_g > 0.0:
        x_max = max(2.5 * ice_mass_g, 50.0)
        x_grid = np.linspace(0.0, x_max, 81)
        x_label = "Added Ice Mass (g)"
        sweep_t: list[float] = []
        sweep_ice_frac: list[float] = []
        for m_ice_val in x_grid:
            pt_t, _, _, _, pt_frac, _, _ = _solve_mixing_single_point(
                sample=sample,
                bath=bath,
                bath_is_water=bath_is_water,
                ice_mass_g=float(m_ice_val),
                ice_temp_c=ice_temp_c,
                calorimeter_c_j_per_k=calorimeter_c_j_per_k,
            )
            sweep_t.append(pt_t)
            sweep_ice_frac.append(pt_frac)
    else:
        x_max = max(2.5 * sample.mass_g, 100.0)
        x_grid = np.linspace(0.0, x_max, 81)
        x_label = f"Sample Mass, {sample.name} (g)"
        sweep_t = []
        sweep_ice_frac = []
        for m_s_val in x_grid:
            varied_sample = ThermalBody(
                name=sample.name,
                mass_g=float(m_s_val),
                cp_j_per_g_k=sample.cp_j_per_g_k,
                initial_temp_c=sample.initial_temp_c,
            )
            pt_t, _, _, _, pt_frac, _, _ = _solve_mixing_single_point(
                sample=varied_sample,
                bath=bath,
                bath_is_water=bath_is_water,
                ice_mass_g=0.0,
                ice_temp_c=0.0,
                calorimeter_c_j_per_k=calorimeter_c_j_per_k,
            )
            sweep_t.append(pt_t)
            sweep_ice_frac.append(pt_frac)

    return ThermalMixingResult(
        equilibrium_temp_c=t_eq,
        equilibrium_temp_k=t_eq + KELVIN_OFFSET,
        bath_delta_t_c=t_eq - bath.initial_temp_c,
        total_heat_transferred_kj=total_heat_kj,
        phase_status=phase_status,
        ice_melted_g=ice_melted_g,
        ice_remaining_g=ice_remaining_g,
        ice_remaining_fraction=ice_fraction,
        energy_residual_j=residual_j,
        energy_breakdown=terms,
        sweep_x_label=x_label,
        sweep_x_values=tuple(float(v) for v in x_grid),
        sweep_eq_temp_c=tuple(sweep_t),
        sweep_ice_remaining_fraction=tuple(sweep_ice_frac),
    )


# ---------------------------------------------------------------------------
# Mode 2: Constant-Pressure Coffee-Cup Reaction Calorimetry
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class ReactionCalorimetryResult:
    """Full-precision output of constant-pressure coffee-cup reaction calorimetry."""

    limiting_reagent: str
    reaction_extent_mol: float
    heat_released_kj: float
    initial_temp_c: float
    final_temp_c: float
    final_temp_k: float
    delta_t_c: float
    solution_mass_g: float
    total_heat_capacity_j_per_k: float
    energy_residual_j: float
    energy_breakdown: tuple[EnergyBreakdownTerm, ...]
    sweep_moles_a: tuple[float, ...]
    sweep_final_temp_c: tuple[float, ...]
    sweep_heat_released_kj: tuple[float, ...]
    cooling_time_min: tuple[float, ...]
    cooling_measured_temp_c: tuple[float, ...]
    cooling_extrapolated_temp_c: tuple[float, ...]


def solve_reaction_calorimetry(
    delta_h_rxn_kj_per_mol: float,
    moles_a: float,
    moles_b: float,
    stoich_a: float,
    stoich_b: float,
    reactant_a_label: str,
    reactant_b_label: str,
    solution_volume_ml: float,
    initial_temp_c: float,
    solution_density_g_per_ml: float = 1.0,
    solution_cp_j_per_g_k: float = CP_WATER_J_PER_G_K,
    calorimeter_c_j_per_k: float = 0.0,
    cooling_rate_per_min: float = 0.04,
    ambient_temp_c: float = 25.0,
) -> ReactionCalorimetryResult:
    """Solve constant-pressure aqueous reaction calorimetry and simulate cooling trace."""
    ext_a = moles_a / stoich_a
    ext_b = moles_b / stoich_b
    if abs(ext_a - ext_b) <= 1e-12 * max(ext_a, ext_b, 1.0):
        extent = ext_a
        limiting = "Stoichiometric (Equimolar)"
    elif ext_a < ext_b:
        extent = ext_a
        limiting = reactant_a_label
    else:
        extent = ext_b
        limiting = reactant_b_label

    solution_mass_g = solution_volume_ml * solution_density_g_per_ml
    c_sol = solution_mass_g * solution_cp_j_per_g_k
    c_total = c_sol + calorimeter_c_j_per_k

    # ΔH_rxn_total (kJ): negative when exothermic; heat released to solution is -ΔH_rxn_total
    delta_h_rxn_total_kj = extent * delta_h_rxn_kj_per_mol
    heat_released_kj = -delta_h_rxn_total_kj

    def energy_residual(temp_c: float) -> float:
        return c_total * (temp_c - initial_temp_c) + delta_h_rxn_total_kj * 1000.0

    # Wide physical bracket around initial temperature
    est_dt = abs(heat_released_kj * 1000.0 / c_total) + 20.0
    t_final = float(
        brentq(
            energy_residual,
            initial_temp_c - est_dt,
            initial_temp_c + est_dt,
            xtol=1e-12,
            rtol=1e-12,
        )
    )
    delta_t = t_final - initial_temp_c

    q_sol_kj = c_sol * delta_t / 1000.0
    q_cal_kj = calorimeter_c_j_per_k * delta_t / 1000.0
    residual_j = (delta_h_rxn_total_kj + q_sol_kj + q_cal_kj) * 1000.0

    terms: list[EnergyBreakdownTerm] = [
        EnergyBreakdownTerm(
            label="Reaction Enthalpy (ξ·ΔH°rxn)",
            enthalpy_kj=delta_h_rxn_total_kj,
            category="source" if delta_h_rxn_total_kj < 0 else "sink",
        ),
        EnergyBreakdownTerm(
            label="Aqueous Solution Sensible",
            enthalpy_kj=q_sol_kj,
            category="sink" if q_sol_kj >= 0 else "source",
        ),
    ]
    if calorimeter_c_j_per_k > 0.0:
        terms.append(
            EnergyBreakdownTerm(
                label="Calorimeter Vessel",
                enthalpy_kj=q_cal_kj,
                category="calorimeter",
            )
        )

    # Sweep moles of reactant A from 0 to 2.2 * moles_a (shows limiting-reagent kink!)
    moles_a_max = max(2.2 * moles_a, 1.5 * ext_b * stoich_a)
    moles_grid = np.linspace(0.0, moles_a_max, 65)
    sweep_t: list[float] = []
    sweep_q: list[float] = []
    for n_a in moles_grid:
        ext_val = min(float(n_a) / stoich_a, ext_b)
        q_val_kj = -ext_val * delta_h_rxn_kj_per_mol
        t_val = initial_temp_c + (q_val_kj * 1000.0) / c_total
        sweep_t.append(t_val)
        sweep_q.append(q_val_kj)

    # Simulate coffee-cup cooling curve T(t) over [0, 10] min + linear back-extrapolation
    t_grid = np.linspace(0.0, 10.0, 101)
    tau_mix = 0.25  # fast thermal equilibration time constant (min)
    k_loss = cooling_rate_per_min
    measured = (
        ambient_temp_c
        + (t_final - ambient_temp_c) * np.exp(-k_loss * t_grid)
        - (t_final - initial_temp_c) * np.exp(-t_grid / tau_mix)
    )
    # Linear fit on post-mixing tail t ∈ [2.5, 10.0] min back-extrapolated to t = 0
    tail_mask = t_grid >= 2.5
    slope, intercept = np.polyfit(t_grid[tail_mask], measured[tail_mask], 1)
    extrapolated = intercept + slope * t_grid

    return ReactionCalorimetryResult(
        limiting_reagent=limiting,
        reaction_extent_mol=extent,
        heat_released_kj=heat_released_kj,
        initial_temp_c=initial_temp_c,
        final_temp_c=t_final,
        final_temp_k=t_final + KELVIN_OFFSET,
        delta_t_c=delta_t,
        solution_mass_g=solution_mass_g,
        total_heat_capacity_j_per_k=c_total,
        energy_residual_j=residual_j,
        energy_breakdown=tuple(terms),
        sweep_moles_a=tuple(float(v) for v in moles_grid),
        sweep_final_temp_c=tuple(sweep_t),
        sweep_heat_released_kj=tuple(sweep_q),
        cooling_time_min=tuple(float(v) for v in t_grid),
        cooling_measured_temp_c=tuple(float(v) for v in measured),
        cooling_extrapolated_temp_c=tuple(float(v) for v in extrapolated),
    )


# ---------------------------------------------------------------------------
# Mode 3: NIST Shomate Cp(T) Adiabatic Flame Temperature
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class AdiabaticFlameResult:
    """Full-precision output of NIST Shomate Cp(T) adiabatic combustion solver."""

    percent_excess_air: float
    adiabatic_temp_k: float
    adiabatic_temp_c: float
    constant_cp_temp_k: float
    delta_h_combustion_kj_per_mol: float
    product_moles: dict[str, float]
    energy_residual_j: float
    energy_breakdown: tuple[EnergyBreakdownTerm, ...]
    sweep_phi: tuple[float, ...]
    sweep_exact_temp_k: tuple[float, ...]
    sweep_const_cp_temp_k: tuple[float, ...]
    cp_temps_k: tuple[float, ...]
    species_cp_j_per_mol_k: dict[str, tuple[float, ...]]


def _solve_flame_point(
    fuel: CombustionFuel,
    oxidizer: Literal["air", "pure_o2"],
    equivalence_ratio: float,
    inlet_temp_k: float,
    species_map: Mapping[str, ShomateSpecies],
) -> tuple[float, float, float, dict[str, float], float, tuple[EnergyBreakdownTerm, ...]]:
    """Solve single adiabatic flame point with exact Shomate integration + constant-Cp baseline."""
    co2 = species_map["CO2"]
    h2o = species_map["H2O_g"]
    o2 = species_map["O2"]
    n2 = species_map["N2"]

    n_o2_in = fuel.nu_o2 / equivalence_ratio
    n_n2_in = AIR_N2_TO_O2_RATIO * n_o2_in if oxidizer == "air" else 0.0

    n_co2_out = fuel.nu_co2
    n_h2o_out = fuel.nu_h2o
    n_o2_out = max(0.0, n_o2_in - fuel.nu_o2)
    n_n2_out = n_n2_in

    # Standard molar enthalpy of complete combustion at 298.15 K (kJ/mol fuel)
    dh_comb_298_kj = (
        n_co2_out * co2.delta_hf_298_kj_per_mol
        + n_h2o_out * h2o.delta_hf_298_kj_per_mol
        - fuel.species.delta_hf_298_kj_per_mol
    )

    # Reactant sensible enthalpy change from 298.15 K to inlet_temp_k (kJ/mol fuel)
    dh_react_preheat_kj = (
        fuel.species.sensible_enthalpy_kj_per_mol(T_REF_K, inlet_temp_k)
        + n_o2_in * o2.sensible_enthalpy_kj_per_mol(T_REF_K, inlet_temp_k)
        + n_n2_in * n2.sensible_enthalpy_kj_per_mol(T_REF_K, inlet_temp_k)
    )

    q_available_kj = -dh_comb_298_kj + dh_react_preheat_kj

    product_specs: list[tuple[ShomateSpecies, float]] = [
        (co2, n_co2_out),
        (h2o, n_h2o_out),
        (o2, n_o2_out),
        (n2, n_n2_out),
    ]

    def enthalpy_balance_kj(temp_k: float) -> float:
        dh_prod = sum(
            moles * sp.sensible_enthalpy_kj_per_mol(T_REF_K, temp_k)
            for sp, moles in product_specs
            if moles > 0.0
        )
        return dh_prod - q_available_kj

    t_ad_k = float(brentq(enthalpy_balance_kj, 250.0, 6000.0, xtol=1e-10, rtol=1e-10))
    residual_j = enthalpy_balance_kj(t_ad_k) * 1000.0

    # Constant-Cp comparison using 298.15 K molar heat capacities
    cp_prod_298_j_per_k = sum(
        moles * sp.cp_j_per_mol_k(T_REF_K) for sp, moles in product_specs if moles > 0.0
    )
    t_const_k = T_REF_K + (q_available_kj * 1000.0) / cp_prod_298_j_per_k

    # Breakdown terms summing to ~0
    terms: list[EnergyBreakdownTerm] = [
        EnergyBreakdownTerm(
            label="Combustion ΔH°c (298 K)",
            enthalpy_kj=dh_comb_298_kj,
            category="source",
        )
    ]
    if abs(dh_react_preheat_kj) > 1e-6:
        terms.append(
            EnergyBreakdownTerm(
                label="Reactant Preheat",
                enthalpy_kj=-dh_react_preheat_kj,
                category="source" if dh_react_preheat_kj > 0 else "sink",
            )
        )

    product_moles_dict: dict[str, float] = {}
    for sp, moles in product_specs:
        if moles > 1e-9:
            product_moles_dict[sp.formula] = moles
            dh_sp = moles * sp.sensible_enthalpy_kj_per_mol(T_REF_K, t_ad_k)
            terms.append(
                EnergyBreakdownTerm(
                    label=f"Sensible Heating ({sp.formula})",
                    enthalpy_kj=dh_sp,
                    category="sink",
                )
            )

    return (t_ad_k, t_const_k, dh_comb_298_kj, product_moles_dict, residual_j, tuple(terms))


def solve_adiabatic_flame(
    fuel: CombustionFuel,
    oxidizer: Literal["air", "pure_o2"],
    equivalence_ratio: float,
    inlet_temp_k: float,
    species_map: Mapping[str, ShomateSpecies],
) -> AdiabaticFlameResult:
    """Solve Shomate Cp(T) adiabatic flame balance, φ-sweep, and Cp(T) curves."""
    t_ad_k, t_const_k, dh_comb_kj, product_moles, residual_j, terms = _solve_flame_point(
        fuel=fuel,
        oxidizer=oxidizer,
        equivalence_ratio=equivalence_ratio,
        inlet_temp_k=inlet_temp_k,
        species_map=species_map,
    )

    percent_excess = 100.0 * (1.0 / equivalence_ratio - 1.0)

    # Equivalence ratio sweep φ ∈ [0.2, 1.0]
    phi_grid = np.linspace(0.2, 1.0, 41)
    sweep_exact: list[float] = []
    sweep_const: list[float] = []
    for phi_val in phi_grid:
        ex_t, co_t, _, _, _, _ = _solve_flame_point(
            fuel=fuel,
            oxidizer=oxidizer,
            equivalence_ratio=float(phi_val),
            inlet_temp_k=inlet_temp_k,
            species_map=species_map,
        )
        sweep_exact.append(ex_t)
        sweep_const.append(co_t)

    # Cp(T) curves across [300 K, min(max(t_ad_k + 200, 1500), 3500) K]
    cp_max_t = min(max(t_ad_k + 200.0, 1500.0), 3500.0)
    cp_temps = np.linspace(300.0, cp_max_t, 60)
    species_cp: dict[str, tuple[float, ...]] = {}
    for sp_id in ("CO2", "H2O_g", "O2", "N2"):
        sp = species_map[sp_id]
        if sp.formula in product_moles or sp_id in ("CO2", "H2O_g", "N2"):
            species_cp[sp.formula] = tuple(sp.cp_j_per_mol_k(float(t)) for t in cp_temps)

    return AdiabaticFlameResult(
        percent_excess_air=percent_excess,
        adiabatic_temp_k=t_ad_k,
        adiabatic_temp_c=t_ad_k - KELVIN_OFFSET,
        constant_cp_temp_k=t_const_k,
        delta_h_combustion_kj_per_mol=dh_comb_kj,
        product_moles=product_moles,
        energy_residual_j=residual_j,
        energy_breakdown=terms,
        sweep_phi=tuple(float(v) for v in phi_grid),
        sweep_exact_temp_k=tuple(sweep_exact),
        sweep_const_cp_temp_k=tuple(sweep_const),
        cp_temps_k=tuple(float(v) for v in cp_temps),
        species_cp_j_per_mol_k=species_cp,
    )
