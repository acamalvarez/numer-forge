import type {
  AdiabaticFlameResponse,
  PfrSimulationResponse,
  ReactionCalorimetryResponse,
  ThermalMixingResponse,
  TitrationResponse,
} from '../types/numerforge'

function triggerCsvDownload(csv: string, filename: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * Build a CSV string of the computed titration table (volume_ml, ph, dph_dv, plus optional alpha fractions).
 */
export function buildTitrationCsv(data: TitrationResponse): string {
  const speciesKeys = data.species_fractions ? Object.keys(data.species_fractions) : []
  const headers = ['volume_ml', 'ph', 'dph_dv', ...speciesKeys.map((s) => `alpha_${s}`)]

  const rows: string[] = [headers.join(',')]
  for (let i = 0; i < data.volumes_ml.length; i += 1) {
    const baseCols = [
      data.volumes_ml[i].toString(),
      data.ph_values[i].toString(),
      data.dph_dv[i].toString(),
    ]
    const alphaCols = speciesKeys.map((k) => (data.species_fractions?.[k]?.[i] ?? 0).toString())
    rows.push([...baseCols, ...alphaCols].join(','))
  }

  return rows.join('\n') + '\n'
}

/**
 * Trigger a browser download of the computed titration CSV file.
 */
export function downloadTitrationCsv(data: TitrationResponse): void {
  const slug = data.analyte.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  const titrantSlug = data.titrant.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

  triggerCsvDownload(buildTitrationCsv(data), `numerforge-titration-${slug}-with-${titrantSlug}.csv`)
}

export function downloadMixingCsv(data: ThermalMixingResponse): void {
  const rows = ['mass_g,equilibrium_temp_c,ice_remaining_fraction']
  for (let i = 0; i < data.sweep.x_values.length; i += 1) {
    rows.push(
      [
        data.sweep.x_values[i],
        data.sweep.eq_temp_c[i],
        data.sweep.ice_remaining_fraction[i],
      ].join(','),
    )
  }
  triggerCsvDownload(rows.join('\n') + '\n', 'numerforge-calorimetry-thermal-mixing.csv')
}

export function downloadReactionCsv(data: ReactionCalorimetryResponse): void {
  const rows = ['moles_a,final_temp_c,heat_released_kj']
  for (let i = 0; i < data.sweep.moles_a_values.length; i += 1) {
    rows.push(
      [
        data.sweep.moles_a_values[i],
        data.sweep.final_temp_c[i],
        data.sweep.heat_released_kj[i],
      ].join(','),
    )
  }
  triggerCsvDownload(rows.join('\n') + '\n', 'numerforge-calorimetry-reaction.csv')
}

export function downloadAdiabaticCsv(data: AdiabaticFlameResponse): void {
  const rows = ['equivalence_ratio,exact_shomate_temp_k,constant_cp_temp_k']
  for (let i = 0; i < data.sweep.equivalence_ratios.length; i += 1) {
    rows.push(
      [
        data.sweep.equivalence_ratios[i],
        data.sweep.exact_shomate_temp_k[i],
        data.sweep.constant_cp_temp_k[i],
      ].join(','),
    )
  }
  triggerCsvDownload(rows.join('\n') + '\n', 'numerforge-calorimetry-adiabatic-flame.csv')
}

export function downloadPfrCsv(data: PfrSimulationResponse): void {
  const concKeys = Object.keys(data.concentrations_m)
  const headers = [
    'volume_l',
    'conversion',
    'temperature_k',
    'pressure_ratio',
    'rate_mol_per_l_s',
    'levenspiel_fa0_over_ra_l',
    ...concKeys.map((k) => `conc_${k.replace(/[^a-zA-Z0-9]+/g, '_')}_m`),
  ]
  const rows = [headers.join(',')]
  for (let i = 0; i < data.volumes_l.length; i += 1) {
    rows.push(
      [
        data.volumes_l[i],
        data.conversions[i],
        data.temperatures_k[i],
        data.pressure_ratios[i],
        data.rates_mol_per_l_s[i],
        data.levenspiel_y[i] ?? '',
        ...concKeys.map((k) => data.concentrations_m[k][i]),
      ].join(','),
    )
  }
  const slug = data.reaction_name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  triggerCsvDownload(rows.join('\n') + '\n', `numerforge-pfr-${slug}.csv`)
}
