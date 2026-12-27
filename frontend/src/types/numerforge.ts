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
