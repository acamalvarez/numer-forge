import { RotateCcw, Sparkles } from 'lucide-react'
import type { PfrReactionRecord, ReactorPhase, ThermalMode } from '../../types/numerforge'

export interface PfrFormState {
  mode: 'preset' | 'custom'
  reactionId: string
  customName: string
  customPhase: ReactorPhase
  customReversible: boolean
  customOrderA: string
  customKRef: string
  customTRefK: string
  customEaKj: string
  customDeltaHKj: string
  customKcRef: string
  customCpMix: string
  thermalMode: ThermalMode
  fa0: string
  ca0: string
  thetaB: string
  ya0: string
  t0K: string
  volumeL: string
  targetConversion: string
  uaWPerLK: string
  taK: string
  alphaP: string
}

interface PfrControlsProps {
  reactions: PfrReactionRecord[]
  form: PfrFormState
  onChange: (next: PfrFormState) => void
  onSelectPreset: (record: PfrReactionRecord) => void
  onReset: () => void
  isLoading: boolean
}

function UnitField({
  id,
  label,
  value,
  unit,
  onChange,
}: {
  id: string
  label: string
  value: string
  unit: string
  onChange: (val: string) => void
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-slate-700">
        {label}
      </label>
      <div className="relative mt-1">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="block min-h-10 w-full rounded-lg border border-slate-300 bg-white py-1.5 pr-14 pl-2.5 font-mono text-sm text-slate-900 tabular-nums"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2.5 font-mono text-[11px] font-medium text-slate-500"
        >
          {unit}
        </span>
      </div>
    </div>
  )
}

export function PfrControls({
  reactions,
  form,
  onChange,
  onSelectPreset,
  onReset,
  isLoading,
}: PfrControlsProps) {
  const selectedPreset = reactions.find((r) => r.id === form.reactionId) ?? null
  const activePhase: ReactorPhase =
    form.mode === 'preset' ? (selectedPreset?.phase ?? 'liquid') : form.customPhase

  const update = <K extends keyof PfrFormState>(key: K, val: PfrFormState[K]) => {
    onChange({ ...form, [key]: val })
  }

  return (
    <aside
      aria-label="PFR Reactor Parameters"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
        <div>
          <h2 className="text-base font-semibold text-slate-950">Reactor Setup</h2>
          <p className="text-xs text-slate-500">Live coupled ODE integration</p>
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

      {/* Quick Benchmarks */}
      <div className="mt-4">
        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <Sparkles className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
          Quick Benchmarks
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {reactions.map((rec) => (
            <button
              key={rec.id}
              type="button"
              onClick={() => onSelectPreset(rec)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                form.mode === 'preset' && form.reactionId === rec.id
                  ? 'border-blue-300 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800'
              }`}
            >
              {rec.id === 'acetic_anhydride_hydrolysis'
                ? 'Ac₂O Hydrolysis'
                : rec.id === 'propylene_glycol_synthesis'
                  ? 'Propylene Glycol'
                  : rec.id === 'n_butane_isomerization'
                    ? 'n-Butane (Rev.)'
                    : rec.id === 'ethane_pyrolysis'
                      ? 'Ethane Cracking'
                      : 'Ethylene Oxide (ΔP)'}
            </button>
          ))}
        </div>
      </div>

      <form className="mt-5 space-y-5" onSubmit={(e) => e.preventDefault()} noValidate>
        {/* 1. Reaction Kinetics */}
        <fieldset className="space-y-3">
          <legend className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            1. Reaction &amp; Kinetics
          </legend>

          <div className="grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-100/80 p-1">
            <button
              type="button"
              aria-pressed={form.mode === 'preset'}
              onClick={() => update('mode', 'preset')}
              className={`min-h-9 rounded-md px-3 text-xs font-medium transition-colors ${
                form.mode === 'preset'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Curated Presets
            </button>
            <button
              type="button"
              aria-pressed={form.mode === 'custom'}
              onClick={() => update('mode', 'custom')}
              className={`min-h-9 rounded-md px-3 text-xs font-medium transition-colors ${
                form.mode === 'custom'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Custom Kinetics
            </button>
          </div>

          {form.mode === 'preset' ? (
            <div>
              <label htmlFor="pfr-preset" className="block text-sm font-medium text-slate-800">
                Reaction System
              </label>
              <select
                id="pfr-preset"
                value={form.reactionId}
                onChange={(e) => {
                  const found = reactions.find((r) => r.id === e.target.value)
                  if (found) onSelectPreset(found)
                }}
                className="mt-1.5 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {reactions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.phase})
                  </option>
                ))}
              </select>
              {selectedPreset && (
                <div className="mt-2 rounded-md border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <p className="font-mono font-medium text-slate-800">{selectedPreset.equation}</p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    Ea = {selectedPreset.ea_kj_per_mol} kJ/mol · ΔH°rxn ={' '}
                    {selectedPreset.delta_h_rxn_kj_per_mol} kJ/mol
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <div>
                <label htmlFor="pfr-cname" className="block text-xs font-medium text-slate-700">
                  Name
                </label>
                <input
                  id="pfr-cname"
                  type="text"
                  value={form.customName}
                  onChange={(e) => update('customName', e.target.value)}
                  className="mt-1 block min-h-10 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="pfr-cphase" className="block text-xs font-medium text-slate-700">
                    Phase
                  </label>
                  <select
                    id="pfr-cphase"
                    value={form.customPhase}
                    onChange={(e) => update('customPhase', e.target.value as ReactorPhase)}
                    className="mt-1 block min-h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900"
                  >
                    <option value="liquid">Liquid</option>
                    <option value="gas">Gas</option>
                  </select>
                </div>
                <UnitField
                  id="pfr-corder"
                  label="Order (α)"
                  value={form.customOrderA}
                  unit="—"
                  onChange={(v) => update('customOrderA', v)}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <UnitField
                  id="pfr-ckref"
                  label="k(T_ref)"
                  value={form.customKRef}
                  unit="s⁻¹"
                  onChange={(v) => update('customKRef', v)}
                />
                <UnitField
                  id="pfr-ctref"
                  label="T_ref"
                  value={form.customTRefK}
                  unit="K"
                  onChange={(v) => update('customTRefK', v)}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <UnitField
                  id="pfr-cea"
                  label="E_a"
                  value={form.customEaKj}
                  unit="kJ/mol"
                  onChange={(v) => update('customEaKj', v)}
                />
                <UnitField
                  id="pfr-cdh"
                  label="ΔH_rxn"
                  value={form.customDeltaHKj}
                  unit="kJ/mol"
                  onChange={(v) => update('customDeltaHKj', v)}
                />
              </div>
              <UnitField
                id="pfr-ccp"
                label="Mixture Cp (∑ΘᵢCpᵢ)"
                value={form.customCpMix}
                unit="J/mol·K"
                onChange={(v) => update('customCpMix', v)}
              />
            </div>
          )}
        </fieldset>

        {/* 2. Thermal Mode */}
        <fieldset className="space-y-3 border-t border-slate-100 pt-4">
          <legend className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            2. Thermal Mode
          </legend>
          <div className="grid grid-cols-3 rounded-lg border border-slate-200 bg-slate-100/80 p-1">
            {(['isothermal', 'adiabatic', 'jacketed'] as ThermalMode[]).map((tm) => (
              <button
                key={tm}
                type="button"
                aria-pressed={form.thermalMode === tm}
                onClick={() => update('thermalMode', tm)}
                className={`min-h-9 rounded-md px-2 text-xs font-medium capitalize transition-colors ${
                  form.thermalMode === tm
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tm}
              </button>
            ))}
          </div>

          {form.thermalMode === 'jacketed' && (
            <div className="grid grid-cols-2 gap-2.5">
              <UnitField
                id="pfr-ua"
                label="Jacket Ua"
                value={form.uaWPerLK}
                unit="W/L·K"
                onChange={(v) => update('uaWPerLK', v)}
              />
              <UnitField
                id="pfr-ta"
                label="Coolant T_a"
                value={form.taK}
                unit="K"
                onChange={(v) => update('taK', v)}
              />
            </div>
          )}
        </fieldset>

        {/* 3. Feed & Reactor Sizing */}
        <fieldset className="space-y-3 border-t border-slate-100 pt-4">
          <legend className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            3. Feed &amp; Reactor Dimensions
          </legend>
          <div className="grid grid-cols-2 gap-2.5">
            <UnitField
              id="pfr-fa0"
              label="Inlet F_A0"
              value={form.fa0}
              unit="mol/s"
              onChange={(v) => update('fa0', v)}
            />
            <UnitField
              id="pfr-ca0"
              label="Inlet C_A0"
              value={form.ca0}
              unit="mol/L"
              onChange={(v) => update('ca0', v)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <UnitField
              id="pfr-t0"
              label="Inlet T₀"
              value={form.t0K}
              unit="K"
              onChange={(v) => update('t0K', v)}
            />
            <UnitField
              id="pfr-vmax"
              label="Reactor V_max"
              value={form.volumeL}
              unit="L"
              onChange={(v) => update('volumeL', v)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <UnitField
              id="pfr-xtarget"
              label="Target X"
              value={form.targetConversion}
              unit="0–1"
              onChange={(v) => update('targetConversion', v)}
            />
            {activePhase === 'gas' ? (
              <UnitField
                id="pfr-alphap"
                label="Ergun α_P"
                value={form.alphaP}
                unit="L⁻¹"
                onChange={(v) => update('alphaP', v)}
              />
            ) : (
              <UnitField
                id="pfr-thetab"
                label="Ratio Θ_B"
                value={form.thetaB}
                unit="mol/mol"
                onChange={(v) => update('thetaB', v)}
              />
            )}
          </div>
        </fieldset>
      </form>

      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
        <span>Integrator: SciPy RK45/Radau</span>
        <span
          className={`font-mono font-medium ${isLoading ? 'text-blue-700' : 'text-emerald-700'}`}
        >
          {isLoading ? 'Integrating…' : 'ODE Converged'}
        </span>
      </div>
    </aside>
  )
}
