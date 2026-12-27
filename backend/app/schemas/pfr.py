"""Pydantic v2 schemas for the Plug Flow Reactor (PFR) Conversion & Sizing solver."""

from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

ReactorPhase = Literal["liquid", "gas"]
ThermalMode = Literal["isothermal", "adiabatic", "jacketed"]


class PfrReactionRecord(BaseModel):
    """Validated curated PFR reaction kinetics record loaded from pfr_reactions.json."""

    id: str
    name: str
    equation: str
    phase: ReactorPhase
    reversible: bool
    species_a: str
    species_b: str | None = None
    species_c: str
    species_d: str | None = None
    nu_b: float = Field(ge=0.0)
    nu_c: float = Field(ge=0.0)
    nu_d: float = Field(ge=0.0)
    order_a: float = Field(ge=0.0, le=4.0)
    order_b: float = Field(ge=0.0, le=4.0)
    order_c: float = Field(ge=0.0, le=4.0)
    order_d: float = Field(ge=0.0, le=4.0)
    k_ref: float = Field(gt=0.0)
    t_ref_k: float = Field(gt=0.0)
    ea_kj_per_mol: float = Field(ge=0.0)
    delta_h_rxn_kj_per_mol: float
    kc_ref: float | None = Field(default=None, gt=0.0)
    cp_mix_j_per_mol_a_k: float = Field(gt=0.0)
    default_thermal_mode: ThermalMode
    default_fa0_mol_per_s: float = Field(gt=0.0)
    default_ca0_mol_per_l: float = Field(gt=0.0)
    default_theta_b: float = Field(ge=0.0)
    default_ya0: float = Field(gt=0.0, le=1.0)
    default_t0_k: float = Field(gt=0.0)
    default_volume_l: float = Field(gt=0.0)
    default_target_conversion: float = Field(gt=0.0, lt=1.0)
    default_ua_w_per_l_k: float = Field(ge=0.0)
    default_ta_k: float = Field(gt=0.0)
    default_alpha_p_per_l: float = Field(ge=0.0)
    notes: str | None = None

    @model_validator(mode="after")
    def validate_reversibility(self) -> Self:
        if self.reversible and self.kc_ref is None:
            raise ValueError(f"Reversible reaction '{self.id}' must define kc_ref.")
        return self


class CustomPfrReactionInput(BaseModel):
    """User-defined PFR reaction kinetics when not selecting a curated preset."""

    name: str = Field(default="Custom Reaction", min_length=1, max_length=80)
    phase: ReactorPhase = "liquid"
    reversible: bool = False
    nu_b: float = Field(default=0.0, ge=0.0, le=10.0)
    nu_c: float = Field(default=1.0, ge=0.0, le=10.0)
    nu_d: float = Field(default=0.0, ge=0.0, le=10.0)
    order_a: float = Field(default=1.0, ge=0.0, le=4.0)
    order_b: float = Field(default=0.0, ge=0.0, le=4.0)
    order_c: float = Field(default=0.0, ge=0.0, le=4.0)
    order_d: float = Field(default=0.0, ge=0.0, le=4.0)
    k_ref: float = Field(gt=0.0, le=1e6, description="Forward rate constant at T_ref.")
    t_ref_k: float = Field(default=300.0, ge=150.0, le=2500.0)
    ea_kj_per_mol: float = Field(default=50.0, ge=0.0, le=500.0)
    delta_h_rxn_kj_per_mol: float = Field(default=-50.0, ge=-2000.0, le=2000.0)
    kc_ref: float | None = Field(default=None, gt=0.0, le=1e9)
    cp_mix_j_per_mol_a_k: float = Field(default=500.0, gt=10.0, le=50000.0)

    @model_validator(mode="after")
    def validate_custom_reversibility(self) -> Self:
        if self.reversible and self.kc_ref is None:
            raise ValueError("Custom reversible reaction requires kc_ref > 0.")
        return self


class PfrSimulationRequest(BaseModel):
    """Input payload for coupled 1D PFR mole, energy, and pressure-drop ODE integration."""

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "reaction_id": "acetic_anhydride_hydrolysis",
                    "thermal_mode": "isothermal",
                    "fa0_mol_per_s": 0.05,
                    "ca0_mol_per_l": 1.0,
                    "theta_b": 22.0,
                    "ya0": 1.0,
                    "t0_k": 298.15,
                    "reactor_volume_l": 40.0,
                    "target_conversion": 0.80,
                    "ua_w_per_l_k": 60.0,
                    "ta_k": 298.15,
                    "alpha_p_per_l": 0.0,
                }
            ]
        }
    )

    reaction_id: str | None = Field(
        default=None,
        description="Preset ID from GET /api/data/pfr/reactions. Exclusive with custom_reaction.",
    )
    custom_reaction: CustomPfrReactionInput | None = Field(
        default=None,
        description="Custom kinetics input. Exclusive with reaction_id.",
    )
    thermal_mode: ThermalMode = Field(
        default="isothermal",
        description="Thermal operating mode: isothermal, adiabatic, or jacketed.",
    )
    fa0_mol_per_s: float = Field(gt=0.0, le=1000.0, description="Inlet molar flow of A (mol/s).")
    ca0_mol_per_l: float = Field(
        gt=0.0, le=50.0, description="Inlet molar concentration of A (mol/L)."
    )
    theta_b: float = Field(
        default=0.0, ge=0.0, le=1000.0, description="Inlet molar ratio Θ_B = F_B0 / F_A0."
    )
    ya0: float = Field(
        default=1.0,
        gt=0.0,
        le=1.0,
        description="Inlet mole fraction of A (used for gas ε = yA0·δ).",
    )
    t0_k: float = Field(ge=200.0, le=2000.0, description="Inlet feed temperature T₀ (K).")
    reactor_volume_l: float = Field(
        gt=0.0, le=100000.0, description="Total PFR reactor volume V_max (L)."
    )
    target_conversion: float = Field(
        default=0.80,
        gt=0.0,
        lt=0.999,
        description="Target conversion X_target ∈ (0, 0.999) for PFR vs. CSTR sizing.",
    )
    ua_w_per_l_k: float = Field(
        default=0.0,
        ge=0.0,
        le=100000.0,
        description="Volumetric heat-transfer coefficient Ua in W/(L·K) (jacketed mode).",
    )
    ta_k: float = Field(
        default=298.15,
        ge=150.0,
        le=2000.0,
        description="Coolant / furnace jacket temperature T_a (K).",
    )
    alpha_p_per_l: float = Field(
        default=0.0,
        ge=0.0,
        le=1.0,
        description="Ergun pressure-drop parameter α_P (L⁻¹) for gas-phase packed beds.",
    )

    @model_validator(mode="after")
    def validate_reaction_source(self) -> Self:
        has_id = self.reaction_id is not None and self.reaction_id.strip() != ""
        has_custom = self.custom_reaction is not None
        if has_id == has_custom:
            raise ValueError("Provide exactly one of 'reaction_id' or 'custom_reaction'.")
        return self


class PfrSizingSummary(BaseModel):
    """PFR vs. CSTR target-conversion sizing comparison."""

    target_conversion: float
    reached: bool
    pfr_volume_l: float | None = Field(
        default=None, description="Exact PFR volume (L) to reach target conversion."
    )
    cstr_volume_l: float | None = Field(
        default=None, description="Equivalent single-CSTR volume (L) at exit rate of X_target."
    )
    cstr_to_pfr_ratio: float | None = Field(
        default=None, description="Volume ratio V_CSTR / V_PFR (> 1 indicates PFR advantage)."
    )
    note: str


class PfrSimulationResponse(BaseModel):
    """Full-precision coupled PFR ODE integration results."""

    reaction_name: str
    equation: str
    phase: ReactorPhase
    reversible: bool
    thermal_mode: ThermalMode
    epsilon: float = Field(description="Gas-phase volumetric expansion factor ε = y_A0 · δ.")
    volumetric_flow_v0_l_per_s: float
    space_time_s: float = Field(description="Reactor space time τ = V_max / v₀ (s).")
    outlet_conversion: float
    outlet_eq_conversion: float | None = None
    inlet_temp_k: float
    outlet_temp_k: float
    peak_temp_k: float
    peak_temp_volume_l: float
    outlet_pressure_ratio: float
    terminated_early: bool
    termination_reason: str | None = None
    sizing: PfrSizingSummary
    volumes_l: list[float]
    conversions: list[float]
    equilibrium_conversions: list[float] | None = None
    temperatures_k: list[float]
    pressure_ratios: list[float]
    rates_mol_per_l_s: list[float]
    concentrations_m: dict[str, list[float]]
    levenspiel_y: list[float | None] = Field(
        description="F_A0 / (-r_A) in L for Levenspiel plot (null where rate ≤ 0)."
    )
    heat_gen_w_per_l: list[float]
    heat_rem_w_per_l: list[float]
