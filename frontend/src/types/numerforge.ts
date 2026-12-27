export type CompoundType = 'strong_acid' | 'strong_base' | 'weak_acid' | 'weak_base'

export type ProblemStatus = 'available' | 'coming_soon'

export interface ProblemMetadata {
  slug: string
  title: string
  discipline: string
  tags: string[]
  summary: string
  status: ProblemStatus
  route: string | null
}

export interface CompoundRecord {
  id: string
  name: string
  formula: string
  type: CompoundType
  valence?: number
  pka_values: number[] | null
  pkb_values: number[] | null
  species_labels: string[] | null
  notes: string | null
}

export interface CustomAnalyteInput {
  name: string
  type: CompoundType
  pka_values?: number[]
  pkb_values?: number[]
}

export interface TitrationRequest {
  analyte_id?: string
  custom_analyte?: CustomAnalyteInput
  analyte_concentration_m: number
  analyte_volume_ml: number
  titrant_id: string
  titrant_concentration_m: number
  max_titrant_volume_ml?: number
}

export interface TitrationPoint {
  volume_ml: number
  ph: number
  label: string
}

export interface BufferRegion {
  pka: number
  ph_min: number
  ph_max: number
  half_equivalence_volume_ml: number
  half_equivalence_ph: number
  label: string
}

export interface KeyPoints {
  initial: TitrationPoint
  equivalence_points: TitrationPoint[]
  half_equivalence_points: TitrationPoint[]
  buffer_regions: BufferRegion[]
}

export interface CompoundSummary {
  id: string | null
  name: string
  formula: string
  type: CompoundType
  pka_values: number[] | null
  pkb_values: number[] | null
}

export interface TitrationResponse {
  analyte: CompoundSummary
  titrant: CompoundSummary
  analyte_concentration_m: number
  analyte_volume_ml: number
  titrant_concentration_m: number
  max_titrant_volume_ml: number
  kw: number
  volumes_ml: number[]
  ph_values: number[]
  dph_dv: number[]
  species_fractions: Record<string, number[]> | null
  key_points: KeyPoints
}

// ---------------------------------------------------------------------------
// Calorimetry & Enthalpy Balance Types
// ---------------------------------------------------------------------------

export type CalorimetryMode = 'mixing' | 'reaction' | 'adiabatic'
export type OxidizerType = 'air' | 'pure_o2'

export interface CalorimetryMaterialRecord {
  id: string
  name: string
  formula: string
  phase: 'solid' | 'liquid'
  cp_j_per_g_k: number
  density_g_per_ml: number
  notes: string | null
}

export interface CalorimetryReactionRecord {
  id: string
  name: string
  equation: string
  delta_h_kj_per_mol: number
  reactant_a_label: string
  reactant_b_label: string
  stoich_a: number
  stoich_b: number
  notes: string | null
}

export interface CombustionFuelRecord {
  id: string
  species_id: string
  name: string
  formula: string
  equation: string
  nu_o2: number
  nu_co2: number
  nu_h2o: number
  notes: string | null
}

export interface CalorimetryReferenceResponse {
  materials: CalorimetryMaterialRecord[]
  reactions: CalorimetryReactionRecord[]
  fuels: CombustionFuelRecord[]
}

export interface EnergyTerm {
  label: string
  enthalpy_kj: number
  category: 'source' | 'sink' | 'latent' | 'calorimeter'
}

export interface ThermalMixingRequest {
  sample_material_id?: string
  custom_sample?: { name: string; cp_j_per_g_k: number }
  sample_mass_g: number
  sample_temp_c: number
  bath_material_id: string
  bath_mass_g: number
  bath_temp_c: number
  ice_mass_g: number
  ice_temp_c: number
  calorimeter_c_j_per_k: number
}

export interface ThermalMixingResponse {
  sample_name: string
  bath_name: string
  equilibrium_temp_c: number
  equilibrium_temp_k: number
  bath_delta_t_c: number
  total_heat_transferred_kj: number
  phase_status: 'all_liquid' | 'two_phase_ice_water' | 'all_solid_ice' | 'no_phase_change'
  ice_melted_g: number
  ice_remaining_g: number
  ice_remaining_fraction: number
  energy_residual_j: number
  energy_breakdown: EnergyTerm[]
  sweep: {
    x_label: string
    x_values: number[]
    eq_temp_c: number[]
    ice_remaining_fraction: number[]
  }
}

export interface ReactionCalorimetryRequest {
  reaction_id?: string
  custom_reaction?: {
    name: string
    delta_h_kj_per_mol: number
    stoich_a: number
    stoich_b: number
  }
  moles_a: number
  moles_b: number
  solution_volume_ml: number
  initial_temp_c: number
  solution_density_g_per_ml: number
  solution_cp_j_per_g_k: number
  calorimeter_c_j_per_k: number
  cooling_rate_per_min: number
  ambient_temp_c: number
}

export interface ReactionCalorimetryResponse {
  reaction_name: string
  equation: string
  delta_h_rxn_kj_per_mol: number
  limiting_reagent: string
  reaction_extent_mol: number
  heat_released_kj: number
  initial_temp_c: number
  final_temp_c: number
  final_temp_k: number
  delta_t_c: number
  solution_mass_g: number
  total_heat_capacity_j_per_k: number
  energy_residual_j: number
  energy_breakdown: EnergyTerm[]
  sweep: {
    moles_a_values: number[]
    final_temp_c: number[]
    heat_released_kj: number[]
  }
  cooling_curve: {
    time_min: number[]
    measured_temp_c: number[]
    extrapolated_temp_c: number[]
  }
}

export interface AdiabaticFlameRequest {
  fuel_id: string
  oxidizer: OxidizerType
  equivalence_ratio: number
  inlet_temp_k: number
}

export interface AdiabaticFlameResponse {
  fuel_name: string
  fuel_formula: string
  equation: string
  oxidizer: OxidizerType
  equivalence_ratio: number
  percent_excess_air: number
  inlet_temp_k: number
  adiabatic_temp_k: number
  adiabatic_temp_c: number
  constant_cp_temp_k: number
  delta_h_combustion_kj_per_mol: number
  product_moles: Record<string, number>
  energy_residual_j: number
  energy_breakdown: EnergyTerm[]
  sweep: {
    equivalence_ratios: number[]
    exact_shomate_temp_k: number[]
    constant_cp_temp_k: number[]
  }
  cp_curves: {
    temperatures_k: number[]
    species_cp_j_per_mol_k: Record<string, number[]>
  }
}

// ---------------------------------------------------------------------------
// Plug Flow Reactor (PFR) Conversion & Sizing Types
// ---------------------------------------------------------------------------

export type ReactorPhase = 'liquid' | 'gas'
export type ThermalMode = 'isothermal' | 'adiabatic' | 'jacketed'

export interface PfrReactionRecord {
  id: string
  name: string
  equation: string
  phase: ReactorPhase
  reversible: boolean
  species_a: string
  species_b: string | null
  species_c: string
  species_d: string | null
  nu_b: number
  nu_c: number
  nu_d: number
  order_a: number
  order_b: number
  order_c: number
  order_d: number
  k_ref: number
  t_ref_k: number
  ea_kj_per_mol: number
  delta_h_rxn_kj_per_mol: number
  kc_ref: number | null
  cp_mix_j_per_mol_a_k: number
  default_thermal_mode: ThermalMode
  default_fa0_mol_per_s: number
  default_ca0_mol_per_l: number
  default_theta_b: number
  default_ya0: number
  default_t0_k: number
  default_volume_l: number
  default_target_conversion: number
  default_ua_w_per_l_k: number
  default_ta_k: number
  default_alpha_p_per_l: number
  notes: string | null
}

export interface CustomPfrReactionInput {
  name: string
  phase: ReactorPhase
  reversible: boolean
  nu_b: number
  nu_c: number
  nu_d: number
  order_a: number
  order_b: number
  order_c: number
  order_d: number
  k_ref: number
  t_ref_k: number
  ea_kj_per_mol: number
  delta_h_rxn_kj_per_mol: number
  kc_ref?: number
  cp_mix_j_per_mol_a_k: number
}

export interface PfrSimulationRequest {
  reaction_id?: string
  custom_reaction?: CustomPfrReactionInput
  thermal_mode: ThermalMode
  fa0_mol_per_s: number
  ca0_mol_per_l: number
  theta_b: number
  ya0: number
  t0_k: number
  reactor_volume_l: number
  target_conversion: number
  ua_w_per_l_k: number
  ta_k: number
  alpha_p_per_l: number
}

export interface PfrSizingSummary {
  target_conversion: number
  reached: boolean
  pfr_volume_l: number | null
  cstr_volume_l: number | null
  cstr_to_pfr_ratio: number | null
  note: string
}

export interface PfrSimulationResponse {
  reaction_name: string
  equation: string
  phase: ReactorPhase
  reversible: boolean
  thermal_mode: ThermalMode
  epsilon: number
  volumetric_flow_v0_l_per_s: number
  space_time_s: number
  outlet_conversion: number
  outlet_eq_conversion: number | null
  inlet_temp_k: number
  outlet_temp_k: number
  peak_temp_k: number
  peak_temp_volume_l: number
  outlet_pressure_ratio: number
  terminated_early: boolean
  termination_reason: string | null
  sizing: PfrSizingSummary
  volumes_l: number[]
  conversions: number[]
  equilibrium_conversions: number[] | null
  temperatures_k: number[]
  pressure_ratios: number[]
  rates_mol_per_l_s: number[]
  concentrations_m: Record<string, number[]>
  levenspiel_y: Array<number | null>
  heat_gen_w_per_l: number[]
  heat_rem_w_per_l: number[]
}
