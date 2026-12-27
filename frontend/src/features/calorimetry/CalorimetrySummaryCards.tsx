import type {
  AdiabaticFlameResponse,
  CalorimetryMode,
  ReactionCalorimetryResponse,
  ThermalMixingResponse,
} from '../../types/numerforge'

interface CalorimetrySummaryCardsProps {
  mode: CalorimetryMode
  mixingData: ThermalMixingResponse | null
  reactionData: ReactionCalorimetryResponse | null
  adiabaticData: AdiabaticFlameResponse | null
  isLoading: boolean
}

const PHASE_LABELS: Record<ThermalMixingResponse['phase_status'], string> = {
  no_phase_change: 'Single Phase',
  all_liquid: 'All Ice Melted',
  two_phase_ice_water: 'Ice + Water (0 °C)',
  all_solid_ice: 'All Frozen (Ice)',
}

export function CalorimetrySummaryCards({
  mode,
  mixingData,
  reactionData,
  adiabaticData,
  isLoading,
}: CalorimetrySummaryCardsProps) {
  if (mode === 'mixing') {
    const d = mixingData
    return (
      <section aria-label="Thermal Mixing Metrics" className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            Equilibrium Temp
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
            {d ? `${d.equilibrium_temp_c.toFixed(2)} °C` : isLoading ? '…' : '—'}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            {d ? `${d.equilibrium_temp_k.toFixed(2)} K` : 'Adiabatic final state'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Bath ΔT</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {d
              ? `${d.bath_delta_t_c >= 0 ? '+' : ''}${d.bath_delta_t_c.toFixed(2)} °C`
              : isLoading
                ? '…'
                : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {d ? `Bath: ${d.bath_name}` : 'Temperature shift'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            Heat Exchanged (Q)
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-teal-800 tabular-nums">
            {d ? `${d.total_heat_transferred_kj.toFixed(2)} kJ` : isLoading ? '…' : '—'}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            {d ? `Residual: ${Math.abs(d.energy_residual_j).toExponential(1)} J` : 'First-law check'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Phase State</p>
          <p className="mt-1.5 text-lg font-semibold text-amber-800">
            {d ? PHASE_LABELS[d.phase_status] : isLoading ? '…' : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {d
              ? d.phase_status === 'no_phase_change'
                ? 'No latent transition'
                : `Melted: ${d.ice_melted_g.toFixed(1)} g · Ice left: ${d.ice_remaining_g.toFixed(1)} g`
              : 'Solid / liquid status'}
          </p>
        </div>
      </section>
    )
  }

  if (mode === 'reaction') {
    const d = reactionData
    return (
      <section
        aria-label="Reaction Calorimetry Metrics"
        className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            Adiabatic Final T
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
            {d ? `${d.final_temp_c.toFixed(2)} °C` : isLoading ? '…' : '—'}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            {d ? `${d.final_temp_k.toFixed(2)} K (from ${d.initial_temp_c.toFixed(1)} °C)` : 'Coffee-cup T_final'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            Temperature Change
          </p>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              d && d.delta_t_c < 0 ? 'text-blue-700' : 'text-amber-800'
            }`}
          >
            {d
              ? `${d.delta_t_c >= 0 ? '+' : ''}${d.delta_t_c.toFixed(2)} °C`
              : isLoading
                ? '…'
                : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {d ? (d.delta_t_c >= 0 ? 'Exothermic heating' : 'Endothermic cooling') : 'ΔT = T_f − T_0'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            Heat Released (Q)
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-teal-800 tabular-nums">
            {d ? `${d.heat_released_kj.toFixed(3)} kJ` : isLoading ? '…' : '—'}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            {d ? `ξ = ${d.reaction_extent_mol.toFixed(4)} mol` : 'Extent of reaction'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            Limiting Reagent
          </p>
          <p className="mt-1.5 truncate text-lg font-semibold text-slate-900">
            {d ? d.limiting_reagent : isLoading ? '…' : '—'}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            {d ? `C_tot = ${d.total_heat_capacity_j_per_k.toFixed(1)} J/K` : 'Total heat capacity'}
          </p>
        </div>
      </section>
    )
  }

  // Mode 3: Adiabatic Flame
  const d = adiabaticData
  return (
    <section
      aria-label="Adiabatic Flame Metrics"
      className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
    >
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          Adiabatic T (Shomate)
        </p>
        <p className="mt-1.5 font-mono text-2xl font-semibold text-amber-800 tabular-nums">
          {d ? `${d.adiabatic_temp_k.toFixed(1)} K` : isLoading ? '…' : '—'}
        </p>
        <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
          {d ? `${d.adiabatic_temp_c.toFixed(1)} °C` : 'Exact Cp(T) root'}
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          Constant-Cp Estimate
        </p>
        <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-700 tabular-nums">
          {d ? `${d.constant_cp_temp_k.toFixed(1)} K` : isLoading ? '…' : '—'}
        </p>
        <p className="mt-1 font-mono text-xs text-red-700 tabular-nums">
          {d
            ? `Overpredicts by +${(d.constant_cp_temp_k - d.adiabatic_temp_k).toFixed(0)} K`
            : '298 K Cp baseline'}
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          Combustion ΔH°c
        </p>
        <p className="mt-1.5 font-mono text-2xl font-semibold text-teal-800 tabular-nums">
          {d ? `${d.delta_h_combustion_kj_per_mol.toFixed(1)} kJ` : isLoading ? '…' : '—'}
        </p>
        <p className="mt-1 text-xs text-slate-500">Per mol {d ? d.fuel_formula : 'fuel'} (LHV)</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          Excess Oxidizer
        </p>
        <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
          {d ? `${d.percent_excess_air.toFixed(1)}%` : isLoading ? '…' : '—'}
        </p>
        <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
          {d ? `φ = ${d.equivalence_ratio.toFixed(2)} (${d.oxidizer === 'air' ? 'Air' : 'O₂'})` : 'Stoichiometry'}
        </p>
      </div>
    </section>
  )
}
