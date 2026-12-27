"""Coupled 1D Plug Flow Reactor (PFR) mole, energy, and pressure-drop ODE solver.

Pure chemical reaction engineering physics module completely decoupled from
FastAPI and Pydantic schemas. Integrates the steady-state PFR design equations
along reactor volume using scipy.integrate.solve_ivp (RK45 with automatic Radau
stiff fallback) and event detection for exact target-conversion sizing.
"""

import math
from dataclasses import dataclass
from typing import Literal

import numpy as np
from scipy.integrate import solve_ivp
from scipy.optimize import brentq

GAS_CONSTANT_J_PER_MOL_K: float = 8.314462618
MIN_PRESSURE_RATIO: float = 0.05
MIN_TEMP_K: float = 150.0
MAX_TEMP_K: float = 3500.0


@dataclass(frozen=True)
class ReactionKinetics:
    """Immutable stoichiometry, Arrhenius kinetics, and thermodynamic parameters."""

    name: str
    equation: str
    phase: Literal["liquid", "gas"]
    reversible: bool
    species_a: str
    species_b: str | None
    species_c: str
    species_d: str | None
    nu_b: float
    nu_c: float
    nu_d: float
    order_a: float
    order_b: float
    order_c: float
    order_d: float
    k_ref: float
    t_ref_k: float
    ea_kj_per_mol: float
    delta_h_rxn_kj_per_mol: float
    kc_ref: float | None
    cp_mix_j_per_mol_a_k: float

    @property
    def delta_moles(self) -> float:
        """Net change in total moles per mole of A reacted: δ = ν_C + ν_D - 1 - ν_B."""
        return self.nu_c + self.nu_d - 1.0 - self.nu_b

    def rate_constant(self, temp_k: float) -> float:
        """Arrhenius forward rate constant k(T)."""
        exponent = (self.ea_kj_per_mol * 1000.0 / GAS_CONSTANT_J_PER_MOL_K) * (
            1.0 / self.t_ref_k - 1.0 / temp_k
        )
        exponent = max(-100.0, min(100.0, exponent))
        return self.k_ref * math.exp(exponent)

    def equilibrium_constant(self, temp_k: float) -> float | None:
        """van 't Hoff equilibrium constant Kc(T) for reversible reactions."""
        if not self.reversible or self.kc_ref is None:
            return None
        exponent = (self.delta_h_rxn_kj_per_mol * 1000.0 / GAS_CONSTANT_J_PER_MOL_K) * (
            1.0 / self.t_ref_k - 1.0 / temp_k
        )
        exponent = max(-100.0, min(100.0, exponent))
        return self.kc_ref * math.exp(exponent)


@dataclass(frozen=True)
class FeedConditions:
    """Immutable PFR inlet feed and operating conditions."""

    fa0_mol_per_s: float
    ca0_mol_per_l: float
    theta_b: float
    ya0: float
    t0_k: float
    reactor_volume_l: float
    target_conversion: float
    thermal_mode: Literal["isothermal", "adiabatic", "jacketed"]
    ua_w_per_l_k: float = 0.0
    ta_k: float = 298.15
    alpha_p_per_l: float = 0.0

    @property
    def volumetric_flow_l_per_s(self) -> float:
        return self.fa0_mol_per_s / self.ca0_mol_per_l


@dataclass(frozen=True)
class PfrSizingResult:
    """Target conversion sizing and CSTR comparison."""

    target_conversion: float
    reached: bool
    pfr_volume_l: float | None
    cstr_volume_l: float | None
    cstr_to_pfr_ratio: float | None
    note: str


@dataclass(frozen=True)
class PfrSimulationResult:
    """Immutable full-precision coupled PFR simulation results."""

    epsilon: float
    volumetric_flow_v0_l_per_s: float
    space_time_s: float
    outlet_conversion: float
    outlet_eq_conversion: float | None
    inlet_temp_k: float
    outlet_temp_k: float
    peak_temp_k: float
    peak_temp_volume_l: float
    outlet_pressure_ratio: float
    terminated_early: bool
    termination_reason: str | None
    sizing: PfrSizingResult
    volumes_l: tuple[float, ...]
    conversions: tuple[float, ...]
    equilibrium_conversions: tuple[float, ...] | None
    temperatures_k: tuple[float, ...]
    pressure_ratios: tuple[float, ...]
    rates_mol_per_l_s: tuple[float, ...]
    concentrations_m: dict[str, tuple[float, ...]]
    levenspiel_y: tuple[float | None, ...]
    heat_gen_w_per_l: tuple[float, ...]
    heat_rem_w_per_l: tuple[float, ...]


def _compute_concentrations(
    x: float,
    temp_k: float,
    y_press: float,
    kinetics: ReactionKinetics,
    feed: FeedConditions,
    epsilon: float,
) -> tuple[float, float, float, float]:
    """Compute local species concentrations (C_A, C_B, C_C, C_D) in mol/L."""
    x_clamped = max(0.0, min(1.0, x))
    if kinetics.phase == "gas":
        expansion_denom = max(1e-6, 1.0 + epsilon * x_clamped)
        scale = (
            feed.ca0_mol_per_l
            * (feed.t0_k / max(temp_k, 1.0))
            * max(y_press, 0.0)
            / expansion_denom
        )
    else:
        scale = feed.ca0_mol_per_l

    ca = scale * max(0.0, 1.0 - x_clamped)
    cb = scale * max(0.0, feed.theta_b - kinetics.nu_b * x_clamped)
    cc = scale * max(0.0, kinetics.nu_c * x_clamped)
    cd = scale * max(0.0, kinetics.nu_d * x_clamped)
    return (ca, cb, cc, cd)


def _compute_rate(
    x: float,
    temp_k: float,
    y_press: float,
    kinetics: ReactionKinetics,
    feed: FeedConditions,
    epsilon: float,
) -> float:
    """Compute local reaction rate -r_A in mol/(L·s)."""
    ca, cb, cc, cd = _compute_concentrations(x, temp_k, y_press, kinetics, feed, epsilon)
    k_fwd = kinetics.rate_constant(temp_k)

    fwd = (ca**kinetics.order_a if kinetics.order_a > 0.0 else 1.0) * (
        cb**kinetics.order_b if kinetics.order_b > 0.0 else 1.0
    )

    if not kinetics.reversible:
        return k_fwd * fwd

    kc = kinetics.equilibrium_constant(temp_k)
    assert kc is not None and kc > 0.0
    rev = (cc**kinetics.order_c if kinetics.order_c > 0.0 else 1.0) * (
        cd**kinetics.order_d if kinetics.order_d > 0.0 else 1.0
    )
    return k_fwd * (fwd - rev / kc)


def _compute_equilibrium_conversion(
    temp_k: float,
    y_press: float,
    kinetics: ReactionKinetics,
    feed: FeedConditions,
    epsilon: float,
) -> float:
    """Solve thermodynamic equilibrium conversion X_eq(T, y) via Brent's method."""
    x_stoich_max = 1.0
    if kinetics.nu_b > 0.0 and feed.theta_b > 0.0:
        x_stoich_max = min(1.0, feed.theta_b / kinetics.nu_b)

    def rate_at_x(x_val: float) -> float:
        return _compute_rate(x_val, temp_k, y_press, kinetics, feed, epsilon)

    r_zero = rate_at_x(0.0)
    r_max = rate_at_x(x_stoich_max)
    if r_zero <= 0.0:
        return 0.0
    if r_max >= 0.0:
        return x_stoich_max
    return float(brentq(rate_at_x, 0.0, x_stoich_max, xtol=1e-10, rtol=1e-10))


def simulate_pfr(
    kinetics: ReactionKinetics,
    feed: FeedConditions,
) -> PfrSimulationResult:
    """Integrate coupled steady-state 1D PFR mole, energy, and Ergun pressure-drop ODEs."""
    epsilon = feed.ya0 * kinetics.delta_moles if kinetics.phase == "gas" else 0.0
    v0 = feed.volumetric_flow_l_per_s
    space_time = feed.reactor_volume_l / v0
    dh_j_per_mol = kinetics.delta_h_rxn_kj_per_mol * 1000.0
    heat_cap_rate_w_per_k = feed.fa0_mol_per_s * kinetics.cp_mix_j_per_mol_a_k
    alpha_p = feed.alpha_p_per_l if kinetics.phase == "gas" else 0.0
    ua = feed.ua_w_per_l_k if feed.thermal_mode == "jacketed" else 0.0

    def rhs(_v: float, state: np.ndarray) -> list[float]:
        x_val = float(state[0])
        t_val = float(state[1])
        y_val = float(state[2])

        rate = _compute_rate(x_val, t_val, y_val, kinetics, feed, epsilon)
        dx_dv = rate / feed.fa0_mol_per_s

        if feed.thermal_mode == "isothermal":
            dt_dv = 0.0
        else:
            q_gen = rate * (-dh_j_per_mol)
            q_rem = ua * (t_val - feed.ta_k)
            dt_dv = (q_gen - q_rem) / heat_cap_rate_w_per_k

        if alpha_p > 0.0:
            dy_dv = -(alpha_p / (2.0 * max(y_val, 1e-4))) * (t_val / feed.t0_k) * max(
                1e-6, 1.0 + epsilon * max(0.0, x_val)
            )
        else:
            dy_dv = 0.0

        return [dx_dv, dt_dv, dy_dv]

    # Event definitions
    def event_target_x(_v: float, state: np.ndarray) -> float:
        return float(state[0]) - feed.target_conversion

    event_target_x.terminal = False  # type: ignore[attr-defined]
    event_target_x.direction = 1  # type: ignore[attr-defined]

    def event_low_pressure(_v: float, state: np.ndarray) -> float:
        return float(state[2]) - MIN_PRESSURE_RATIO

    event_low_pressure.terminal = True  # type: ignore[attr-defined]
    event_low_pressure.direction = -1  # type: ignore[attr-defined]

    def event_high_temp(_v: float, state: np.ndarray) -> float:
        return MAX_TEMP_K - float(state[1])

    event_high_temp.terminal = True  # type: ignore[attr-defined]
    event_high_temp.direction = -1  # type: ignore[attr-defined]

    def event_low_temp(_v: float, state: np.ndarray) -> float:
        return float(state[1]) - MIN_TEMP_K

    event_low_temp.terminal = True  # type: ignore[attr-defined]
    event_low_temp.direction = -1  # type: ignore[attr-defined]

    events = [event_target_x, event_low_pressure, event_high_temp, event_low_temp]
    y0 = [0.0, feed.t0_k, 1.0]

    sol = solve_ivp(
        rhs,
        (0.0, feed.reactor_volume_l),
        y0,
        method="RK45",
        rtol=1e-7,
        atol=1e-9,
        dense_output=True,
        events=events,
    )
    if not sol.success:
        sol = solve_ivp(
            rhs,
            (0.0, feed.reactor_volume_l),
            y0,
            method="Radau",
            rtol=1e-6,
            atol=1e-8,
            dense_output=True,
            events=events,
        )
    if not sol.success:
        raise RuntimeError(f"PFR ODE integration failed: {sol.message}")

    v_end = float(sol.t[-1])
    terminated_early = v_end < feed.reactor_volume_l - 1e-6
    termination_reason: str | None = None
    if len(sol.t_events[1]) > 0:
        termination_reason = (
            f"Pressure ratio dropped to safety floor ({MIN_PRESSURE_RATIO:.2f}) "
            f"at V = {v_end:.2f} L."
        )
    elif len(sol.t_events[2]) > 0:
        termination_reason = (
            f"Thermal runaway guard triggered ({MAX_TEMP_K:.0f} K) at V = {v_end:.2f} L."
        )
    elif len(sol.t_events[3]) > 0:
        termination_reason = (
            f"Endothermic cooling floor ({MIN_TEMP_K:.0f} K) reached at V = {v_end:.2f} L."
        )

    # Target conversion sizing from event detection
    v_target: float | None = None
    cstr_vol: float | None = None
    cstr_ratio: float | None = None
    target_reached = len(sol.t_events[0]) > 0

    if target_reached:
        v_target = float(sol.t_events[0][0])
        state_target = sol.y_events[0][0]
        rate_target = _compute_rate(
            float(state_target[0]),
            float(state_target[1]),
            float(state_target[2]),
            kinetics,
            feed,
            epsilon,
        )
        if rate_target > 1e-12:
            cstr_vol = (feed.fa0_mol_per_s * feed.target_conversion) / rate_target
            cstr_ratio = cstr_vol / v_target if v_target > 1e-12 else None
        sizing_note = (
            f"Target X = {feed.target_conversion * 100:.1f}% reached at V_PFR = {v_target:.2f} L."
        )
    else:
        final_x = float(sol.y[0, -1])
        sizing_note = (
            f"Target X = {feed.target_conversion * 100:.1f}% not reached within V = {v_end:.2f} L "
            f"(outlet X = {final_x * 100:.1f}%)."
        )

    # Build smooth evaluation grid including exact v_target if present
    raw_grid = list(np.linspace(0.0, v_end, 180).tolist())
    if v_target is not None and 0.0 < v_target < v_end:
        raw_grid.append(v_target)
    raw_grid.sort()

    dedup_grid: list[float] = []
    min_gap = max(1e-7 * v_end, 1e-9)
    for v_pt in raw_grid:
        if not dedup_grid or (v_pt - dedup_grid[-1]) >= min_gap:
            dedup_grid.append(v_pt)
    if dedup_grid[-1] != v_end:
        dedup_grid[-1] = v_end

    v_arr = np.asarray(dedup_grid, dtype=np.float64)
    states = sol.sol(v_arr)

    x_list = [max(0.0, float(v)) for v in states[0]]
    t_list = [float(v) for v in states[1]]
    y_list = [max(0.0, float(v)) for v in states[2]]

    rates_list: list[float] = []
    levenspiel_list: list[float | None] = []
    heat_gen_list: list[float] = []
    heat_rem_list: list[float] = []
    eq_x_list: list[float] | None = [] if kinetics.reversible else None

    ca_list: list[float] = []
    cb_list: list[float] = []
    cc_list: list[float] = []
    cd_list: list[float] = []

    for x_i, t_i, y_i in zip(x_list, t_list, y_list, strict=True):
        ca, cb, cc, cd = _compute_concentrations(x_i, t_i, y_i, kinetics, feed, epsilon)
        ca_list.append(ca)
        cb_list.append(cb)
        cc_list.append(cc)
        cd_list.append(cd)

        r_i = _compute_rate(x_i, t_i, y_i, kinetics, feed, epsilon)
        rates_list.append(r_i)
        levenspiel_list.append(feed.fa0_mol_per_s / r_i if r_i > 1e-12 else None)

        heat_gen_list.append(r_i * (-dh_j_per_mol))
        heat_rem_list.append(ua * (t_i - feed.ta_k))

        if eq_x_list is not None:
            eq_x_list.append(_compute_equilibrium_conversion(t_i, y_i, kinetics, feed, epsilon))

    concentrations_m: dict[str, tuple[float, ...]] = {
        kinetics.species_a: tuple(ca_list),
    }
    if kinetics.species_b is not None and (kinetics.nu_b > 0.0 or feed.theta_b > 0.0):
        concentrations_m[kinetics.species_b] = tuple(cb_list)
    if kinetics.nu_c > 0.0:
        concentrations_m[kinetics.species_c] = tuple(cc_list)
    if kinetics.species_d is not None and kinetics.nu_d > 0.0:
        concentrations_m[kinetics.species_d] = tuple(cd_list)

    peak_idx = max(range(len(t_list)), key=lambda idx: t_list[idx])

    return PfrSimulationResult(
        epsilon=epsilon,
        volumetric_flow_v0_l_per_s=v0,
        space_time_s=space_time,
        outlet_conversion=x_list[-1],
        outlet_eq_conversion=eq_x_list[-1] if eq_x_list is not None else None,
        inlet_temp_k=feed.t0_k,
        outlet_temp_k=t_list[-1],
        peak_temp_k=t_list[peak_idx],
        peak_temp_volume_l=dedup_grid[peak_idx],
        outlet_pressure_ratio=y_list[-1],
        terminated_early=terminated_early,
        termination_reason=termination_reason,
        sizing=PfrSizingResult(
            target_conversion=feed.target_conversion,
            reached=target_reached,
            pfr_volume_l=v_target,
            cstr_volume_l=cstr_vol,
            cstr_to_pfr_ratio=cstr_ratio,
            note=sizing_note,
        ),
        volumes_l=tuple(dedup_grid),
        conversions=tuple(x_list),
        equilibrium_conversions=tuple(eq_x_list) if eq_x_list is not None else None,
        temperatures_k=tuple(t_list),
        pressure_ratios=tuple(y_list),
        rates_mol_per_l_s=tuple(rates_list),
        concentrations_m=concentrations_m,
        levenspiel_y=tuple(levenspiel_list),
        heat_gen_w_per_l=tuple(heat_gen_list),
        heat_rem_w_per_l=tuple(heat_rem_list),
    )
