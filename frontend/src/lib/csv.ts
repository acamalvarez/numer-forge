import type { TitrationResponse } from '../types/numerforge'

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
  const csv = buildTitrationCsv(data)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)

  const slug = data.analyte.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  const titrantSlug = data.titrant.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

  const link = document.createElement('a')
  link.href = url
  link.download = `numerforge-titration-${slug}-with-${titrantSlug}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
