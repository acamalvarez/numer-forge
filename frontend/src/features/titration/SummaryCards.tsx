import type { TitrationResponse } from '../../types/numerforge'

interface SummaryCardsProps {
  data: TitrationResponse | null
  isLoading: boolean
}

function fmt(value: number, digits = 2): string {
  return value.toFixed(digits)
}

export function SummaryCards({ data, isLoading }: SummaryCardsProps) {
  const eqPoints = data?.key_points.equivalence_points ?? []
  const buffers = data?.key_points.buffer_regions ?? []

  return (
    <section aria-label="Key Titration Metrics" className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
      {/* Initial pH */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Initial pH</p>
        <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
          {data ? fmt(data.key_points.initial.ph, 2) : isLoading ? '…' : '—'}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {data
            ? `At V = 0.00 mL (${data.analyte.formula})`
            : 'Analyte solution before titrant'}
        </p>
      </div>

      {/* Equivalence Volume(s) */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          Equivalence Vol{eqPoints.length > 1 ? 's' : ''} (V<sub>eq</sub>)
        </p>
        <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
          {!data ? (
            isLoading ? (
              '…'
            ) : (
              '—'
            )
          ) : eqPoints.length === 1 ? (
            <>
              {fmt(eqPoints[0].volume_ml, 2)}{' '}
              <span className="text-sm font-normal text-slate-500">mL</span>
            </>
          ) : (
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-lg">
              {eqPoints.map((pt, idx) => (
                <span key={pt.label}>
                  {fmt(pt.volume_ml, 1)}
                  {idx < eqPoints.length - 1 && (
                    <span className="ml-1 text-slate-300">/</span>
                  )}
                </span>
              ))}
              <span className="text-xs font-normal text-slate-500">mL</span>
            </div>
          )}
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {eqPoints.length > 1
            ? `${eqPoints.length} stoichiometric steps`
            : 'Stoichiometric neutralization point'}
        </p>
      </div>

      {/* Equivalence pH */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          Equivalence pH
        </p>
        <div className="mt-1.5 font-mono text-2xl font-semibold text-amber-800 tabular-nums">
          {!data ? (
            isLoading ? (
              '…'
            ) : (
              '—'
            )
          ) : eqPoints.length === 1 ? (
            fmt(eqPoints[0].ph, 2)
          ) : (
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-lg">
              {eqPoints.map((pt, idx) => (
                <span key={pt.label}>
                  {fmt(pt.ph, 2)}
                  {idx < eqPoints.length - 1 && (
                    <span className="ml-1 text-slate-300">/</span>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {!data
            ? 'Exact charge-balance root'
            : eqPoints.length === 1
              ? eqPoints[0].ph > 7.05
                ? 'Basic equivalence (weak acid salt)'
                : eqPoints[0].ph < 6.95
                  ? 'Acidic equivalence (weak base salt)'
                  : 'Neutral equivalence (strong + strong)'
              : 'Distinct step equivalence pH values'}
        </p>
      </div>

      {/* Buffer Window */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          Buffer Window{buffers.length > 1 ? 's' : ''}
        </p>
        <div className="mt-1.5 font-mono text-slate-950 tabular-nums">
          {!data ? (
            <span className="text-2xl font-semibold">{isLoading ? '…' : '—'}</span>
          ) : buffers.length === 0 ? (
            <span className="text-lg font-medium text-slate-400">None</span>
          ) : buffers.length === 1 ? (
            <span className="text-2xl font-semibold text-teal-800">
              {fmt(buffers[0].ph_min, 2)}–{fmt(buffers[0].ph_max, 2)}
            </span>
          ) : (
            <div className="space-y-0.5 text-xs font-semibold text-teal-800">
              {buffers.map((b, idx) => (
                <div key={b.label}>
                  pK<sub>a{idx + 1}</sub>±1: {fmt(b.ph_min, 2)}–{fmt(b.ph_max, 2)}
                </div>
              ))}
            </div>
          )}
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {buffers.length === 0
            ? 'Strong electrolyte (no buffer region)'
            : buffers.length === 1
              ? `V₁/₂ = ${fmt(buffers[0].half_equivalence_volume_ml, 2)} mL (pH ${fmt(buffers[0].half_equivalence_ph, 2)})`
              : `pKa ± 1 around ${buffers.length} half-eq points`}
        </p>
      </div>
    </section>
  )
}
