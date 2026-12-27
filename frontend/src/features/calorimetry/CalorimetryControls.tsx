import { RotateCcw, Sparkles } from 'lucide-react'
import type {
  CalorimetryMode,
  CalorimetryReferenceResponse,
  OxidizerType,
} from '../../types/numerforge'

export interface MixingFormState {
  sampleMaterialId: string
  sampleMassG: string
  sampleTempC: string
  bathMaterialId: string
  bathMassG: string
  bathTempC: string
  iceMassG: string
  iceTempC: string
  calorimeterC: string
}

export interface ReactionFormState {
  reactionId: string
  molesA: string
  molesB: string
  solutionVolMl: string
  initialTempC: string
  calorimeterC: string
  coolingRate: string
  ambientTempC: string
}

export interface AdiabaticFormState {
  fuelId: string
  oxidizer: OxidizerType
  equivalenceRatio: string
  inletTempK: string
}

interface CalorimetryControlsProps {
  mode: CalorimetryMode
  reference: CalorimetryReferenceResponse | null
  mixingForm: MixingFormState
  reactionForm: ReactionFormState
  adiabaticForm: AdiabaticFormState
  onMixingChange: (next: MixingFormState) => void
  onReactionChange: (next: ReactionFormState) => void
  onAdiabaticChange: (next: AdiabaticFormState) => void
  onReset: () => void
  isLoading: boolean
}

function UnitInput({
  id,
  label,
  value,
  unit,
  onChange,
  hint,
}: {
  id: string
  label: string
  value: string
  unit: string
  onChange: (val: string) => void
  hint?: string
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">
        {label}
      </label>
      <div className="relative mt-1.5">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="block min-h-11 w-full rounded-lg border border-slate-300 bg-white py-2 pr-14 pl-3 font-mono text-sm text-slate-900 tabular-nums"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 font-mono text-xs font-medium text-slate-500"
        >
          {unit}
        </span>
      </div>
      {hint && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
    </div>
  )
}

export function CalorimetryControls({
  mode,
  reference,
  mixingForm,
  reactionForm,
  adiabaticForm,
  onMixingChange,
  onReactionChange,
  onAdiabaticChange,
  onReset,
  isLoading,
}: CalorimetryControlsProps) {
  const materials = reference?.materials ?? []
  const liquids = materials.filter((m) => m.phase === 'liquid')
  const reactions = reference?.reactions ?? []
  const fuels = reference?.fuels ?? []

  const selectedReaction = reactions.find((r) => r.id === reactionForm.reactionId)
  const selectedFuel = fuels.find((f) => f.id === adiabaticForm.fuelId)

  return (
    <aside
      aria-label="Calorimetry Parameters"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
        <div>
          <h2 className="text-base font-semibold text-slate-950">Calorimeter Setup</h2>
          <p className="text-xs text-slate-500">Live First-Law enthalpy balance</p>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset
        </button>
      </div>

      {/* Mode 1: Thermal Mixing & Ice Phase Change */}
      {mode === 'mixing' && (
        <form className="mt-4 space-y-5" onSubmit={(e) => e.preventDefault()} noValidate>
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <Sparkles className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              Quick Benchmarks
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onMixingChange({
                    sampleMaterialId: 'copper',
                    sampleMassG: '100',
                    sampleTempC: '100',
                    bathMaterialId: 'water',
                    bathMassG: '200',
                    bathTempC: '20',
                    iceMassG: '0',
                    iceTempC: '0',
                    calorimeterC: '0',
                  })
                }
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                Cu in Water
              </button>
              <button
                type="button"
                onClick={() =>
                  onMixingChange({
                    sampleMaterialId: 'copper',
                    sampleMassG: '0',
                    sampleTempC: '25',
                    bathMaterialId: 'water',
                    bathMassG: '100',
                    bathTempC: '40',
                    iceMassG: '100',
                    iceTempC: '-10',
                    calorimeterC: '0',
                  })
                }
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                Ice Phase Plateau
              </button>
              <button
                type="button"
                onClick={() =>
                  onMixingChange({
                    sampleMaterialId: 'copper',
                    sampleMassG: '0',
                    sampleTempC: '25',
                    bathMaterialId: 'water',
                    bathMassG: '200',
                    bathTempC: '50',
                    iceMassG: '20',
                    iceTempC: '0',
                    calorimeterC: '0',
                  })
                }
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                Complete Ice Melt
              </button>
            </div>
          </div>

          <fieldset className="space-y-3">
            <legend className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              1. Sample Material
            </legend>
            <div>
              <label htmlFor="mix-sample-mat" className="block text-sm font-medium text-slate-800">
                Sample
              </label>
              <select
                id="mix-sample-mat"
                value={mixingForm.sampleMaterialId}
                onChange={(e) =>
                  onMixingChange({ ...mixingForm, sampleMaterialId: e.target.value })
                }
                className="mt-1.5 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.formula}) — cp {m.cp_j_per_g_k} J/(g·K)
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <UnitInput
                id="mix-sample-mass"
                label="Mass"
                value={mixingForm.sampleMassG}
                unit="g"
                onChange={(v) => onMixingChange({ ...mixingForm, sampleMassG: v })}
              />
              <UnitInput
                id="mix-sample-temp"
                label="Initial T"
                value={mixingForm.sampleTempC}
                unit="°C"
                onChange={(v) => onMixingChange({ ...mixingForm, sampleTempC: v })}
              />
            </div>
          </fieldset>

          <fieldset className="space-y-3 border-t border-slate-100 pt-4">
            <legend className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              2. Calorimeter Bath
            </legend>
            <div>
              <label htmlFor="mix-bath-mat" className="block text-sm font-medium text-slate-800">
                Bath Liquid
              </label>
              <select
                id="mix-bath-mat"
                value={mixingForm.bathMaterialId}
                onChange={(e) => {
                  const nextBath = e.target.value
                  onMixingChange({
                    ...mixingForm,
                    bathMaterialId: nextBath,
                    iceMassG: nextBath === 'water' ? mixingForm.iceMassG : '0',
                  })
                }}
                className="mt-1.5 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {liquids.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.formula})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <UnitInput
                id="mix-bath-mass"
                label="Bath Mass"
                value={mixingForm.bathMassG}
                unit="g"
                onChange={(v) => onMixingChange({ ...mixingForm, bathMassG: v })}
              />
              <UnitInput
                id="mix-bath-temp"
                label="Bath T"
                value={mixingForm.bathTempC}
                unit="°C"
                onChange={(v) => onMixingChange({ ...mixingForm, bathTempC: v })}
              />
            </div>
            <UnitInput
              id="mix-cal-c"
              label="Calorimeter Constant (C_cal)"
              value={mixingForm.calorimeterC}
              unit="J/K"
              onChange={(v) => onMixingChange({ ...mixingForm, calorimeterC: v })}
            />
          </fieldset>

          {mixingForm.bathMaterialId === 'water' && (
            <fieldset className="space-y-3 border-t border-slate-100 pt-4">
              <legend className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                3. Optional Ice Phase Change
              </legend>
              <div className="grid grid-cols-2 gap-3">
                <UnitInput
                  id="mix-ice-mass"
                  label="Ice Mass"
                  value={mixingForm.iceMassG}
                  unit="g"
                  onChange={(v) => onMixingChange({ ...mixingForm, iceMassG: v })}
                />
                <UnitInput
                  id="mix-ice-temp"
                  label="Ice T (≤ 0)"
                  value={mixingForm.iceTempC}
                  unit="°C"
                  onChange={(v) => onMixingChange({ ...mixingForm, iceTempC: v })}
                />
              </div>
            </fieldset>
          )}
        </form>
      )}

      {/* Mode 2: Coffee-Cup Reaction Calorimetry */}
      {mode === 'reaction' && (
        <form className="mt-4 space-y-5" onSubmit={(e) => e.preventDefault()} noValidate>
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <Sparkles className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              Quick Benchmarks
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onReactionChange({
                    reactionId: 'hcl_naoh_neutralization',
                    molesA: '0.05',
                    molesB: '0.05',
                    solutionVolMl: '100',
                    initialTempC: '25',
                    calorimeterC: '0',
                    coolingRate: '0.04',
                    ambientTempC: '25',
                  })
                }
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                HCl + NaOH
              </button>
              <button
                type="button"
                onClick={() =>
                  onReactionChange({
                    reactionId: 'nh4no3_dissolution',
                    molesA: '0.10',
                    molesB: '5.0',
                    solutionVolMl: '100',
                    initialTempC: '25',
                    calorimeterC: '15',
                    coolingRate: '0.03',
                    ambientTempC: '25',
                  })
                }
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                NH₄NO₃ Cold Pack
              </button>
              <button
                type="button"
                onClick={() =>
                  onReactionChange({
                    reactionId: 'mg_hcl_reaction',
                    molesA: '0.01',
                    molesB: '0.05',
                    solutionVolMl: '100',
                    initialTempC: '22',
                    calorimeterC: '25',
                    coolingRate: '0.05',
                    ambientTempC: '22',
                  })
                }
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                Mg + 2 HCl
              </button>
            </div>
          </div>

          <fieldset className="space-y-3">
            <legend className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              1. Aqueous Reaction
            </legend>
            <div>
              <label htmlFor="rxn-select" className="block text-sm font-medium text-slate-800">
                Reaction
              </label>
              <select
                id="rxn-select"
                value={reactionForm.reactionId}
                onChange={(e) => onReactionChange({ ...reactionForm, reactionId: e.target.value })}
                className="mt-1.5 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {reactions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} (ΔH° {r.delta_h_kj_per_mol > 0 ? '+' : ''}
                    {r.delta_h_kj_per_mol} kJ/mol)
                  </option>
                ))}
              </select>
              {selectedReaction && (
                <p className="mt-1.5 font-mono text-xs text-slate-600">
                  {selectedReaction.equation}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <UnitInput
                id="rxn-moles-a"
                label={selectedReaction?.reactant_a_label ?? 'Reactant A'}
                value={reactionForm.molesA}
                unit="mol"
                onChange={(v) => onReactionChange({ ...reactionForm, molesA: v })}
              />
              <UnitInput
                id="rxn-moles-b"
                label={selectedReaction?.reactant_b_label ?? 'Reactant B'}
                value={reactionForm.molesB}
                unit="mol"
                onChange={(v) => onReactionChange({ ...reactionForm, molesB: v })}
              />
            </div>
          </fieldset>

          <fieldset className="space-y-3 border-t border-slate-100 pt-4">
            <legend className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              2. Solution &amp; Calorimeter
            </legend>
            <div className="grid grid-cols-2 gap-3">
              <UnitInput
                id="rxn-vol"
                label="Solution Vol"
                value={reactionForm.solutionVolMl}
                unit="mL"
                onChange={(v) => onReactionChange({ ...reactionForm, solutionVolMl: v })}
              />
              <UnitInput
                id="rxn-t0"
                label="Initial T"
                value={reactionForm.initialTempC}
                unit="°C"
                onChange={(v) => onReactionChange({ ...reactionForm, initialTempC: v })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <UnitInput
                id="rxn-cal-c"
                label="C_cal"
                value={reactionForm.calorimeterC}
                unit="J/K"
                onChange={(v) => onReactionChange({ ...reactionForm, calorimeterC: v })}
              />
              <UnitInput
                id="rxn-kloss"
                label="Cooling k"
                value={reactionForm.coolingRate}
                unit="min⁻¹"
                onChange={(v) => onReactionChange({ ...reactionForm, coolingRate: v })}
              />
            </div>
          </fieldset>
        </form>
      )}

      {/* Mode 3: NIST Shomate Cp(T) Adiabatic Flame */}
      {mode === 'adiabatic' && (
        <form className="mt-4 space-y-5" onSubmit={(e) => e.preventDefault()} noValidate>
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <Sparkles className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              Quick Benchmarks
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onAdiabaticChange({
                    fuelId: 'methane',
                    oxidizer: 'air',
                    equivalenceRatio: '1.0',
                    inletTempK: '298.15',
                  })
                }
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                CH₄ + Air
              </button>
              <button
                type="button"
                onClick={() =>
                  onAdiabaticChange({
                    fuelId: 'hydrogen',
                    oxidizer: 'air',
                    equivalenceRatio: '1.0',
                    inletTempK: '298.15',
                  })
                }
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                H₂ + Air
              </button>
              <button
                type="button"
                onClick={() =>
                  onAdiabaticChange({
                    fuelId: 'methane',
                    oxidizer: 'pure_o2',
                    equivalenceRatio: '0.8',
                    inletTempK: '298.15',
                  })
                }
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                CH₄ + Pure O₂
              </button>
            </div>
          </div>

          <fieldset className="space-y-3.5">
            <legend className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Combustion Stream (NIST Shomate)
            </legend>
            <div>
              <label htmlFor="ad-fuel" className="block text-sm font-medium text-slate-800">
                Fuel (1 mol basis)
              </label>
              <select
                id="ad-fuel"
                value={adiabaticForm.fuelId}
                onChange={(e) => onAdiabaticChange({ ...adiabaticForm, fuelId: e.target.value })}
                className="mt-1.5 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {fuels.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.formula})
                  </option>
                ))}
              </select>
              {selectedFuel && (
                <p className="mt-1.5 font-mono text-xs text-slate-600">{selectedFuel.equation}</p>
              )}
            </div>

            <div>
              <span className="block text-sm font-medium text-slate-800">Oxidizer Stream</span>
              <div className="mt-1.5 grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-100/80 p-1">
                <button
                  type="button"
                  aria-pressed={adiabaticForm.oxidizer === 'air'}
                  onClick={() => onAdiabaticChange({ ...adiabaticForm, oxidizer: 'air' })}
                  className={`min-h-9 rounded-md px-3 text-xs font-medium transition-colors ${
                    adiabaticForm.oxidizer === 'air'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Dry Air (21% O₂)
                </button>
                <button
                  type="button"
                  aria-pressed={adiabaticForm.oxidizer === 'pure_o2'}
                  onClick={() => onAdiabaticChange({ ...adiabaticForm, oxidizer: 'pure_o2' })}
                  className={`min-h-9 rounded-md px-3 text-xs font-medium transition-colors ${
                    adiabaticForm.oxidizer === 'pure_o2'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pure O₂
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <UnitInput
                id="ad-phi"
                label="Equiv. Ratio (φ)"
                value={adiabaticForm.equivalenceRatio}
                unit="0.2–1"
                onChange={(v) => onAdiabaticChange({ ...adiabaticForm, equivalenceRatio: v })}
              />
              <UnitInput
                id="ad-t0"
                label="Inlet Temp T₀"
                value={adiabaticForm.inletTempK}
                unit="K"
                onChange={(v) => onAdiabaticChange({ ...adiabaticForm, inletTempK: v })}
              />
            </div>
          </fieldset>
        </form>
      )}

      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
        <span>Solver: SciPy Brentq</span>
        <span
          className={`font-mono font-medium ${isLoading ? 'text-blue-700' : 'text-emerald-700'}`}
        >
          {isLoading ? 'Solving…' : '∑ΔH = 0 Converged'}
        </span>
      </div>
    </aside>
  )
}
