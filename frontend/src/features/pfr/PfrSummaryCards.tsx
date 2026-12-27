import type { PfrSimulationResponse } from '../../types/numerforge'

interface PfrSummaryCardsProps {
  data: PfrSimulationResponse | null
  isLoading: boolean
}

export function PfrSummaryCards({ data, isLoading }: PfrSummaryCardsProps) {
  return (
    <section aria-label="PFR Performance Metrics" className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
      {/* Outlet Conversion */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          Outlet Conversion
        </p>
        <p className="mt-1.5 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
          {data ? `${(data.outlet_conversion * 100).toFixed(1)}%` : isLoading ? '…' : '—'}
        </p>
        <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
          {data
            ? data.outlet_eq_conversion !== null
              ? `X_eq(T_out) = ${(data.outlet_eq_conversion * 100).toFixed(1)}%`
              : `X = ${data.outlet_conversion.toFixed(4)} at exit`
            : 'Exit conversion'}
        </p>
      </div>

      {/* Target Sizing: PFR vs CSTR */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          Target Sizing (V<sub>PFR</sub>)
        </p>
        <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
          {!data
            ? isLoading
              ? '…'
              : '—'
            : data.sizing.reached && data.sizing.pfr_volume_l !== null
              ? `${data.sizing.pfr_volume_l.toFixed(2)} L`
              : 'Not Reached'}
        </p>
        <p className="mt-1 font-mono text-xs text-teal-800 tabular-nums">
          {data && data.sizing.reached && data.sizing.cstr_volume_l !== null
            ? `CSTR: ${data.sizing.cstr_volume_l.toFixed(1)} L (${data.sizing.cstr_to_pfr_ratio?.toFixed(2)}×)`
            : data
              ? `Target X = ${(data.sizing.target_conversion * 100).toFixed(0)}%`
              : 'PFR vs. CSTR sizing'}
        </p>
      </div>

      {/* Peak & Exit Temperature */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          Peak / Exit Temp
        </p>
        <p className="mt-1.5 font-mono text-2xl font-semibold text-amber-800 tabular-nums">
          {data ? `${data.peak_temp_k.toFixed(1)} K` : isLoading ? '…' : '—'}
        </p>
        <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
          {data
            ? `Exit: ${data.outlet_temp_k.toFixed(1)} K (ΔT ${(data.outlet_temp_k - data.inlet_temp_k) >= 0 ? '+' : ''}${(data.outlet_temp_k - data.inlet_temp_k).toFixed(1)} K)`
            : 'Reactor thermal profile'}
        </p>
      </div>

      {/* Space Time & Pressure Ratio */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          Space Time &amp; P/P₀
        </p>
        <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
          {data ? `${data.space_time_s.toFixed(1)} s` : isLoading ? '…' : '—'}
        </p>
        <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
          {data
            ? `Exit P/P₀ = ${data.outlet_pressure_ratio.toFixed(3)} · ε = ${data.epsilon.toFixed(2)}`
            : 'τ = V/v₀ & Ergun drop'}
        </p>
      </div>
    </section>
  )
}
