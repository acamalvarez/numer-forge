"""Pydantic v2 schemas for the Adiabatic Calorimetry & Enthalpy Balance solver."""

from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

MaterialPhase = Literal["solid", "liquid"]
OxidizerType = Literal["air", "pure_o2"]


class CalorimetryMaterialRecord(BaseModel):
    """Validated reference solid or liquid material for thermal mixing calorimetry."""

    id: str
    name: str
    formula: str
    phase: MaterialPhase
    cp_j_per_g_k: float = Field(gt=0.0, description="Specific heat capacity in J/(g·K).")
    density_g_per_ml: float = Field(gt=0.0, description="Density at 25 °C in g/mL.")
    notes: str | None = None


class CalorimetryReactionRecord(BaseModel):
    """Validated constant-pressure aqueous reaction reference entry."""

    id: str
    name: str
    equation: str
    delta_h_kj_per_mol: float = Field(
        description="Standard molar enthalpy of reaction at 25 °C (kJ/mol)."
    )
    reactant_a_label: str
    reactant_b_label: str
    stoich_a: float = Field(gt=0.0)
    stoich_b: float = Field(gt=0.0)
    notes: str | None = None


class ShomateRangeRecord(BaseModel):
    """Temperature validity range and NIST Shomate polynomial coefficients."""

    t_min_k: float = Field(gt=0.0)
    t_max_k: float = Field(gt=0.0)
    a: float
    b: float
    c: float
    d: float
    e: float

    @model_validator(mode="after")
    def validate_bounds(self) -> Self:
        if self.t_max_k <= self.t_min_k:
            raise ValueError("Shomate range requires t_max_k > t_min_k.")
        return self


class ShomateSpeciesRecord(BaseModel):
    """Gas-phase thermodynamic species with piecewise NIST Shomate Cp(T) polynomials."""

    id: str
    name: str
    formula: str
    delta_hf_298_kj_per_mol: float
    ranges: list[ShomateRangeRecord] = Field(min_length=1)


class CombustionFuelRecord(BaseModel):
    """Combustion fuel linked to a Shomate species and complete-combustion stoichiometry."""

    id: str
    species_id: str
    name: str
    formula: str
    equation: str
    nu_o2: float = Field(gt=0.0)
    nu_co2: float = Field(ge=0.0)
    nu_h2o: float = Field(ge=0.0)
    notes: str | None = None


class CalorimetryDataset(BaseModel):
    """Complete validated calorimetry dataset loaded from calorimetry_data.json."""

    materials: list[CalorimetryMaterialRecord]
    reactions: list[CalorimetryReactionRecord]
    shomate_species: list[ShomateSpeciesRecord]
    fuels: list[CombustionFuelRecord]


class CalorimetryReferenceResponse(BaseModel):
    """Public reference dataset returned by GET /api/data/calorimetry."""

    materials: list[CalorimetryMaterialRecord]
    reactions: list[CalorimetryReactionRecord]
    fuels: list[CombustionFuelRecord]


# ---------------------------------------------------------------------------
# Shared Output Structures
# ---------------------------------------------------------------------------


class EnergyTerm(BaseModel):
    """Single signed enthalpy transfer term in kJ (sum across all terms ≈ 0)."""

    label: str
    enthalpy_kj: float = Field(description="Signed enthalpy change ΔH (kJ).")
    category: Literal["source", "sink", "latent", "calorimeter"]


# ---------------------------------------------------------------------------
# Mode 1: Thermal Mixing & Ice Phase-Change Calorimetry
# ---------------------------------------------------------------------------


class CustomMaterialInput(BaseModel):
    """Optional custom solid/liquid thermal properties."""

    name: str = Field(default="Custom Sample", min_length=1, max_length=80)
    cp_j_per_g_k: float = Field(gt=0.0, le=50.0, description="Specific heat capacity in J/(g·K).")


class ThermalMixingRequest(BaseModel):
    """Input payload for adiabatic thermal mixing with optional ice phase change."""

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "sample_material_id": "copper",
                    "sample_mass_g": 100.0,
                    "sample_temp_c": 100.0,
                    "bath_material_id": "water",
                    "bath_mass_g": 200.0,
                    "bath_temp_c": 20.0,
                    "ice_mass_g": 0.0,
                    "ice_temp_c": -10.0,
                    "calorimeter_c_j_per_k": 0.0,
                }
            ]
        }
    )

    sample_material_id: str | None = Field(
        default=None,
        description="Material ID from GET /api/data/calorimetry. Exclusive with custom_sample.",
    )
    custom_sample: CustomMaterialInput | None = Field(
        default=None,
        description="Custom sample material specification. Exclusive with sample_material_id.",
    )
    sample_mass_g: float = Field(ge=0.0, le=100000.0, description="Sample mass in grams (g).")
    sample_temp_c: float = Field(
        gt=-273.15, le=3000.0, description="Initial sample temperature (°C)."
    )
    bath_material_id: str = Field(
        default="water",
        min_length=1,
        description="Calorimeter bath material ID (default: 'water').",
    )
    bath_mass_g: float = Field(gt=0.0, le=100000.0, description="Liquid bath mass in grams (g).")
    bath_temp_c: float = Field(
        gt=-273.15, le=1000.0, description="Initial bath and calorimeter temperature (°C)."
    )
    ice_mass_g: float = Field(
        default=0.0,
        ge=0.0,
        le=100000.0,
        description="Optional ice mass added to water bath in grams (g).",
    )
    ice_temp_c: float = Field(
        default=0.0,
        gt=-273.15,
        le=0.0,
        description="Initial temperature of added ice (°C, must be ≤ 0 °C).",
    )
    calorimeter_c_j_per_k: float = Field(
        default=0.0,
        ge=0.0,
        le=100000.0,
        description="Calorimeter vessel heat capacity constant C_cal (J/K).",
    )

    @model_validator(mode="after")
    def validate_sample_source(self) -> Self:
        has_id = self.sample_material_id is not None and self.sample_material_id.strip() != ""
        has_custom = self.custom_sample is not None
        if has_id == has_custom:
            raise ValueError(
                "Provide exactly one of 'sample_material_id' or 'custom_sample'."
            )
        if self.ice_mass_g > 0.0 and self.bath_material_id != "water":
            raise ValueError(
                "Ice phase-change modeling requires 'water' as the calorimeter bath material."
            )
        return self


class ThermalMixingSweep(BaseModel):
    """Parametric sweep of equilibrium temperature vs. added sample or ice mass."""

    x_label: str
    x_values: list[float]
    eq_temp_c: list[float]
    ice_remaining_fraction: list[float]


class ThermalMixingResponse(BaseModel):
    """Output of adiabatic thermal mixing and ice phase-change equilibrium."""

    sample_name: str
    bath_name: str
    equilibrium_temp_c: float
    equilibrium_temp_k: float
    bath_delta_t_c: float
    total_heat_transferred_kj: float
    phase_status: Literal["all_liquid", "two_phase_ice_water", "all_solid_ice", "no_phase_change"]
    ice_melted_g: float
    ice_remaining_g: float
    ice_remaining_fraction: float
    energy_residual_j: float
    energy_breakdown: list[EnergyTerm]
    sweep: ThermalMixingSweep


# ---------------------------------------------------------------------------
# Mode 2: Constant-Pressure Coffee-Cup Reaction Calorimetry
# ---------------------------------------------------------------------------


class CustomReactionInput(BaseModel):
    """User-defined aqueous reaction enthalpy."""

    name: str = Field(default="Custom Reaction", min_length=1, max_length=80)
    delta_h_kj_per_mol: float = Field(
        ge=-5000.0, le=5000.0, description="Molar enthalpy of reaction ΔH°_rxn (kJ/mol)."
    )
    stoich_a: float = Field(default=1.0, gt=0.0, le=10.0)
    stoich_b: float = Field(default=1.0, gt=0.0, le=10.0)


class ReactionCalorimetryRequest(BaseModel):
    """Input payload for constant-pressure coffee-cup reaction calorimetry."""

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "reaction_id": "hcl_naoh_neutralization",
                    "moles_a": 0.05,
                    "moles_b": 0.05,
                    "solution_volume_ml": 100.0,
                    "initial_temp_c": 25.0,
                    "solution_density_g_per_ml": 1.0,
                    "solution_cp_j_per_g_k": 4.184,
                    "calorimeter_c_j_per_k": 0.0,
                    "cooling_rate_per_min": 0.04,
                    "ambient_temp_c": 25.0,
                }
            ]
        }
    )

    reaction_id: str | None = Field(
        default=None,
        description="Reaction ID from GET /api/data/calorimetry. Exclusive with custom_reaction.",
    )
    custom_reaction: CustomReactionInput | None = Field(
        default=None,
        description="Custom reaction parameters. Exclusive with reaction_id.",
    )
    moles_a: float = Field(gt=0.0, le=100.0, description="Moles of reactant A (mol).")
    moles_b: float = Field(gt=0.0, le=100.0, description="Moles of reactant B (mol).")
    solution_volume_ml: float = Field(
        gt=0.0, le=50000.0, description="Total aqueous solution volume (mL)."
    )
    initial_temp_c: float = Field(
        gt=0.0, le=100.0, description="Initial solution temperature (°C)."
    )
    solution_density_g_per_ml: float = Field(
        default=1.0, gt=0.1, le=5.0, description="Aqueous solution density (g/mL)."
    )
    solution_cp_j_per_g_k: float = Field(
        default=4.184, gt=0.5, le=20.0, description="Aqueous solution specific heat (J/(g·K))."
    )
    calorimeter_c_j_per_k: float = Field(
        default=0.0, ge=0.0, le=100000.0, description="Calorimeter constant C_cal (J/K)."
    )
    cooling_rate_per_min: float = Field(
        default=0.04,
        ge=0.0,
        le=2.0,
        description="Newton cooling constant k_loss (min⁻¹) for experimental T(t) curve.",
    )
    ambient_temp_c: float = Field(
        default=25.0, gt=-50.0, le=100.0, description="Ambient room temperature (°C)."
    )

    @model_validator(mode="after")
    def validate_reaction_source(self) -> Self:
        has_id = self.reaction_id is not None and self.reaction_id.strip() != ""
        has_custom = self.custom_reaction is not None
        if has_id == has_custom:
            raise ValueError("Provide exactly one of 'reaction_id' or 'custom_reaction'.")
        return self


class ReactionSweep(BaseModel):
    """Parametric sweep of adiabatic final temperature vs. reaction extent."""

    moles_a_values: list[float]
    final_temp_c: list[float]
    heat_released_kj: list[float]


class CoolingCurve(BaseModel):
    """Simulated coffee-cup temperature-time trace and linear back-extrapolation."""

    time_min: list[float]
    measured_temp_c: list[float]
    extrapolated_temp_c: list[float]


class ReactionCalorimetryResponse(BaseModel):
    """Output of constant-pressure coffee-cup reaction calorimetry simulation."""

    reaction_name: str
    equation: str
    delta_h_rxn_kj_per_mol: float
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
    energy_breakdown: list[EnergyTerm]
    sweep: ReactionSweep
    cooling_curve: CoolingCurve


# ---------------------------------------------------------------------------
# Mode 3: Shomate Cp(T) Adiabatic Flame / Gas-Phase Enthalpy Balance
# ---------------------------------------------------------------------------


class AdiabaticFlameRequest(BaseModel):
    """Input payload for NIST Shomate Cp(T) adiabatic combustion balance."""

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "fuel_id": "methane",
                    "oxidizer": "air",
                    "equivalence_ratio": 1.0,
                    "inlet_temp_k": 298.15,
                }
            ]
        }
    )

    fuel_id: str = Field(min_length=1, description="Fuel ID from GET /api/data/calorimetry.")
    oxidizer: OxidizerType = Field(
        default="air",
        description="Oxidizer stream: 'air' (21% O2 / 79% N2) or 'pure_o2'.",
    )
    equivalence_ratio: float = Field(
        default=1.0,
        ge=0.2,
        le=1.0,
        description=(
            "Lean-to-stoichiometric equivalence ratio φ ∈ [0.2, 1.0] (1.0 = stoichiometric)."
        ),
    )
    inlet_temp_k: float = Field(
        default=298.15,
        ge=250.0,
        le=1200.0,
        description="Reactant inlet temperature T₀ (K).",
    )


class AdiabaticSweep(BaseModel):
    """Adiabatic flame temperature sweep across equivalence ratio φ ∈ [0.2, 1.0]."""

    equivalence_ratios: list[float]
    exact_shomate_temp_k: list[float]
    constant_cp_temp_k: list[float]


class SpeciesCpCurves(BaseModel):
    """Temperature-dependent molar heat capacities Cp(T) in J/(mol·K)."""

    temperatures_k: list[float]
    species_cp_j_per_mol_k: dict[str, list[float]]


class AdiabaticFlameResponse(BaseModel):
    """Output of NIST Shomate Cp(T) adiabatic flame enthalpy balance."""

    fuel_name: str
    fuel_formula: str
    equation: str
    oxidizer: OxidizerType
    equivalence_ratio: float
    percent_excess_air: float
    inlet_temp_k: float
    adiabatic_temp_k: float
    adiabatic_temp_c: float
    constant_cp_temp_k: float
    delta_h_combustion_kj_per_mol: float
    product_moles: dict[str, float]
    energy_residual_j: float
    energy_breakdown: list[EnergyTerm]
    sweep: AdiabaticSweep
    cp_curves: SpeciesCpCurves
