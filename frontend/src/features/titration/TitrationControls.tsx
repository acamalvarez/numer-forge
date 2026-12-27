import { RotateCcw, Sparkles } from 'lucide-react'
import { useMemo } from 'react'
import type { CompoundRecord, CompoundType } from '../../types/numerforge'

export interface TitrationFormState {
  mode: 'dataset' | 'custom'
  analyteId: string
  customName: string
  customType: CompoundType
  customPkInput: string
  analyteConc: string
  analyteVolume: string
  titrantId: string
  titrantConc: string
  maxVolume: string
}

export interface ValidationErrors {
  customPkInput?: string
  analyteConc?: string
  analyteVolume?: string
  titrantConc?: string
  maxVolume?: string
}

interface TitrationControlsProps {
  compounds: CompoundRecord[]
  form: TitrationFormState
  errors: ValidationErrors
  onChange: (next: TitrationFormState) => void
  onReset: () => void
  isLoading: boolean
}

function isAcidType(type: CompoundType): boolean {
  return type === 'strong_acid' || type === 'weak_acid'
}

export function TitrationControls({
  compounds,
  form,
  errors,
  onChange,
  onReset,
  isLoading,
}: TitrationControlsProps) {
  const groupedAnalytes = useMemo(() => {
    const strongAcids = compounds.filter((c) => c.type === 'strong_acid')
    const weakMonoAcids = compounds.filter(
      (c) => c.type === 'weak_acid' && (c.pka_values?.length ?? 0) === 1,
    )
    const polyproticAcids = compounds.filter(
      (c) => c.type === 'weak_acid' && (c.pka_values?.length ?? 0) > 1,
    )
    const strongBases = compounds.filter((c) => c.type === 'strong_base')
    const weakBases = compounds.filter((c) => c.type === 'weak_base')
    return { strongAcids, weakMonoAcids, polyproticAcids, strongBases, weakBases }
  }, [compounds])

  const selectedDatasetAnalyte = useMemo(
    () => compounds.find((c) => c.id === form.analyteId) ?? null,
    [compounds, form.analyteId],
  )

  const activeAnalyteType: CompoundType =
    form.mode === 'dataset' ? (selectedDatasetAnalyte?.type ?? 'weak_acid') : form.customType

  const requiredTitrantType: CompoundType = isAcidType(activeAnalyteType)
    ? 'strong_base'
    : 'strong_acid'

  const validTitrants = useMemo(
    () => compounds.filter((c) => c.type === requiredTitrantType),
    [compounds, requiredTitrantType],
  )

  const updateField = <K extends keyof TitrationFormState>(key: K, value: TitrationFormState[K]) => {
    onChange({ ...form, [key]: value })
  }

  const handleAnalyteSelect = (newId: string) => {
    const rec = compounds.find((c) => c.id === newId)
    const nextType = rec?.type ?? 'weak_acid'
    const nextTitrantType: CompoundType = isAcidType(nextType) ? 'strong_base' : 'strong_acid'
    const compatibleTitrants = compounds.filter((c) => c.type === nextTitrantType)
    const keepTitrant = compatibleTitrants.some((t) => t.id === form.titrantId)

    onChange({
      ...form,
      analyteId: newId,
      titrantId: keepTitrant ? form.titrantId : (compatibleTitrants[0]?.id ?? form.titrantId),
      maxVolume: '',
    })
  }

  const handleCustomTypeChange = (nextType: CompoundType) => {
    const nextTitrantType: CompoundType = isAcidType(nextType) ? 'strong_base' : 'strong_acid'
    const compatibleTitrants = compounds.filter((c) => c.type === nextTitrantType)
    const keepTitrant = compatibleTitrants.some((t) => t.id === form.titrantId)

    let defaultPk = form.customPkInput
    if (nextType === 'weak_acid' && !defaultPk.trim()) defaultPk = '4.76'
    if (nextType === 'weak_base' && !defaultPk.trim()) defaultPk = '4.75'

    onChange({
      ...form,
      customType: nextType,
      customPkInput: defaultPk,
      titrantId: keepTitrant ? form.titrantId : (compatibleTitrants[0]?.id ?? form.titrantId),
      maxVolume: '',
    })
  }

  const applyPreset = (preset: Partial<TitrationFormState>) => {
    onChange({
      ...form,
      mode: 'dataset',
      maxVolume: '',
      ...preset,
    })
  }

  return (
    <aside
      aria-label="Simulation Parameters"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
        <div>
          <h2 className="text-base font-semibold text-slate-950">Simulation Setup</h2>
          <p className="text-xs text-slate-500">Live exact charge-balance recalculation</p>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950"
          title="Reset to default Acetic Acid + NaOH"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset
        </button>
      </div>

      {/* Quick Presets */}
      <div className="mt-4">
        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <Sparkles className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
          Quick Benchmarks
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() =>
              applyPreset({
                analyteId: 'acetic_acid',
                analyteConc: '0.1',
                analyteVolume: '25',
                titrantId: 'naoh',
                titrantConc: '0.1',
              })
            }
            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
          >
            CH₃COOH + NaOH
          </button>
          <button
            type="button"
            onClick={() =>
              applyPreset({
                analyteId: 'phosphoric_acid',
                analyteConc: '0.1',
                analyteVolume: '25',
                titrantId: 'naoh',
                titrantConc: '0.1',
              })
            }
            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
          >
            H₃PO₄ (Triprotic)
          </button>
          <button
            type="button"
            onClick={() =>
              applyPreset({
                analyteId: 'ammonia',
                analyteConc: '0.1',
                analyteVolume: '25',
                titrantId: 'hcl',
                titrantConc: '0.1',
              })
            }
            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
          >
            NH₃ + HCl
          </button>
          <button
            type="button"
            onClick={() =>
              applyPreset({
                analyteId: 'hcl',
                analyteConc: '1e-8',
                analyteVolume: '25',
                titrantId: 'naoh',
                titrantConc: '1e-8',
              })
            }
            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
          >
            10⁻⁸ M HCl (Dilute)
          </button>
        </div>
      </div>

      <form
        className="mt-5 space-y-5"
        onSubmit={(e) => e.preventDefault()}
        noValidate
        aria-label="Acid-base titration parameters"
      >
        {/* Analyte Fieldset */}
        <fieldset className="space-y-3.5">
          <legend className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            1. Analyte (Flask)
          </legend>

          {/* Mode switch */}
          <div className="grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-100/80 p-1">
            <button
              type="button"
              aria-pressed={form.mode === 'dataset'}
              onClick={() => updateField('mode', 'dataset')}
              className={`min-h-9 rounded-md px-3 text-xs font-medium transition-colors ${
                form.mode === 'dataset'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Curated Dataset
            </button>
            <button
              type="button"
              aria-pressed={form.mode === 'custom'}
              onClick={() => updateField('mode', 'custom')}
              className={`min-h-9 rounded-md px-3 text-xs font-medium transition-colors ${
                form.mode === 'custom'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Custom Compound
            </button>
          </div>

          {form.mode === 'dataset' ? (
            <div>
              <label
                htmlFor="analyte-select"
                className="block text-sm font-medium text-slate-800"
              >
                Analyte Species
              </label>
              <select
                id="analyte-select"
                name="analyte_id"
                value={form.analyteId}
                onChange={(e) => handleAnalyteSelect(e.target.value)}
                disabled={compounds.length === 0}
                className="mt-1.5 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 transition-colors hover:border-slate-400"
              >
                <optgroup label="Strong Acids">
                  {groupedAnalytes.strongAcids.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.formula})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Weak Monoprotic Acids">
                  {groupedAnalytes.weakMonoAcids.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.formula}) — pKa {c.pka_values?.join(', ')}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Polyprotic Weak Acids">
                  {groupedAnalytes.polyproticAcids.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.formula}) — pKa {c.pka_values?.join(', ')}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Strong Bases">
                  {groupedAnalytes.strongBases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.formula})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Weak Bases">
                  {groupedAnalytes.weakBases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.formula}) — pKb {c.pkb_values?.join(', ')}
                    </option>
                  ))}
                </optgroup>
              </select>

              {selectedDatasetAnalyte?.notes && (
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  {selectedDatasetAnalyte.notes}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
              <div>
                <label
                  htmlFor="custom-analyte-name"
                  className="block text-xs font-medium text-slate-700"
                >
                  Compound Name
                </label>
                <input
                  id="custom-analyte-name"
                  name="custom_name"
                  type="text"
                  value={form.customName}
                  onChange={(e) => updateField('customName', e.target.value)}
                  maxLength={80}
                  className="mt-1 block min-h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
                  placeholder="e.g., Citric Acid"
                />
              </div>

              <div>
                <label
                  htmlFor="custom-analyte-type"
                  className="block text-xs font-medium text-slate-700"
                >
                  Classification
                </label>
                <select
                  id="custom-analyte-type"
                  name="custom_type"
                  value={form.customType}
                  onChange={(e) => handleCustomTypeChange(e.target.value as CompoundType)}
                  className="mt-1 block min-h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
                >
                  <option value="weak_acid">Weak Acid (monoprotic or polyprotic)</option>
                  <option value="weak_base">Weak Base</option>
                  <option value="strong_acid">Strong Acid</option>
                  <option value="strong_base">Strong Base</option>
                </select>
              </div>

              {(form.customType === 'weak_acid' || form.customType === 'weak_base') && (
                <div>
                  <label
                    htmlFor="custom-pk-values"
                    className="block text-xs font-medium text-slate-700"
                  >
                    {form.customType === 'weak_acid'
                      ? 'pKa value(s) at 25 °C'
                      : 'pKb value(s) at 25 °C'}
                  </label>
                  <p id="custom-pk-hint" className="mt-0.5 text-[11px] text-slate-500">
                    Comma-separated for polyprotic species (e.g., 3.13, 4.76, 6.40)
                  </p>
                  <input
                    id="custom-pk-values"
                    name="custom_pk"
                    type="text"
                    inputMode="decimal"
                    value={form.customPkInput}
                    onChange={(e) => updateField('customPkInput', e.target.value)}
                    aria-invalid={Boolean(errors.customPkInput)}
                    aria-describedby={
                      errors.customPkInput ? 'custom-pk-error custom-pk-hint' : 'custom-pk-hint'
                    }
                    className={`mt-1 block min-h-10 w-full rounded-md border bg-white px-3 py-1.5 font-mono text-sm text-slate-900 ${
                      errors.customPkInput ? 'border-red-500' : 'border-slate-300'
                    }`}
                  />
                  {errors.customPkInput && (
                    <p id="custom-pk-error" className="mt-1 text-xs font-medium text-red-700">
                      {errors.customPkInput}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Analyte Concentration & Volume */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <div>
              <label
                htmlFor="analyte-conc"
                className="block text-sm font-medium text-slate-800"
              >
                Concentration
              </label>
              <div className="relative mt-1.5">
                <input
                  id="analyte-conc"
                  name="analyte_concentration_m"
                  type="text"
                  inputMode="decimal"
                  value={form.analyteConc}
                  onChange={(e) => updateField('analyteConc', e.target.value)}
                  aria-invalid={Boolean(errors.analyteConc)}
                  aria-describedby={errors.analyteConc ? 'analyte-conc-error' : undefined}
                  className={`block min-h-11 w-full rounded-lg border bg-white py-2 pr-14 pl-3 font-mono text-sm text-slate-900 tabular-nums ${
                    errors.analyteConc ? 'border-red-500' : 'border-slate-300'
                  }`}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 font-mono text-xs font-medium text-slate-500"
                >
                  mol/L
                </span>
              </div>
              {errors.analyteConc && (
                <p id="analyte-conc-error" className="mt-1 text-xs font-medium text-red-700">
                  {errors.analyteConc}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="analyte-vol"
                className="block text-sm font-medium text-slate-800"
              >
                Initial Volume
              </label>
              <div className="relative mt-1.5">
                <input
                  id="analyte-vol"
                  name="analyte_volume_ml"
                  type="text"
                  inputMode="decimal"
                  value={form.analyteVolume}
                  onChange={(e) => updateField('analyteVolume', e.target.value)}
                  aria-invalid={Boolean(errors.analyteVolume)}
                  aria-describedby={errors.analyteVolume ? 'analyte-vol-error' : undefined}
                  className={`block min-h-11 w-full rounded-lg border bg-white py-2 pr-12 pl-3 font-mono text-sm text-slate-900 tabular-nums ${
                    errors.analyteVolume ? 'border-red-500' : 'border-slate-300'
                  }`}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 font-mono text-xs font-medium text-slate-500"
                >
                  mL
                </span>
              </div>
              {errors.analyteVolume && (
                <p id="analyte-vol-error" className="mt-1 text-xs font-medium text-red-700">
                  {errors.analyteVolume}
                </p>
              )}
            </div>
          </div>
        </fieldset>

        {/* Titrant Fieldset */}
        <fieldset className="space-y-3.5 border-t border-slate-100 pt-4">
          <legend className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            2. Titrant (Burette)
          </legend>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="titrant-select" className="block text-sm font-medium text-slate-800">
                Strong Titrant
              </label>
              <span className="font-mono text-[11px] text-slate-500">
                {requiredTitrantType === 'strong_base' ? 'Strong Base' : 'Strong Acid'}
              </span>
            </div>
            <select
              id="titrant-select"
              name="titrant_id"
              value={form.titrantId}
              onChange={(e) => updateField('titrantId', e.target.value)}
              disabled={validTitrants.length === 0}
              className="mt-1.5 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 transition-colors hover:border-slate-400"
            >
              {validTitrants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.formula})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <div>
              <label
                htmlFor="titrant-conc"
                className="block text-sm font-medium text-slate-800"
              >
                Concentration
              </label>
              <div className="relative mt-1.5">
                <input
                  id="titrant-conc"
                  name="titrant_concentration_m"
                  type="text"
                  inputMode="decimal"
                  value={form.titrantConc}
                  onChange={(e) => updateField('titrantConc', e.target.value)}
                  aria-invalid={Boolean(errors.titrantConc)}
                  aria-describedby={errors.titrantConc ? 'titrant-conc-error' : undefined}
                  className={`block min-h-11 w-full rounded-lg border bg-white py-2 pr-14 pl-3 font-mono text-sm text-slate-900 tabular-nums ${
                    errors.titrantConc ? 'border-red-500' : 'border-slate-300'
                  }`}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 font-mono text-xs font-medium text-slate-500"
                >
                  mol/L
                </span>
              </div>
              {errors.titrantConc && (
                <p id="titrant-conc-error" className="mt-1 text-xs font-medium text-red-700">
                  {errors.titrantConc}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="max-volume"
                className="block text-sm font-medium text-slate-800"
              >
                Max Volume <span className="font-normal text-slate-400">(opt.)</span>
              </label>
              <div className="relative mt-1.5">
                <input
                  id="max-volume"
                  name="max_titrant_volume_ml"
                  type="text"
                  inputMode="decimal"
                  value={form.maxVolume}
                  onChange={(e) => updateField('maxVolume', e.target.value)}
                  placeholder="Auto"
                  aria-invalid={Boolean(errors.maxVolume)}
                  aria-describedby={errors.maxVolume ? 'max-vol-error' : undefined}
                  className={`block min-h-11 w-full rounded-lg border bg-white py-2 pr-12 pl-3 font-mono text-sm text-slate-900 tabular-nums placeholder:font-sans placeholder:text-slate-400 ${
                    errors.maxVolume ? 'border-red-500' : 'border-slate-300'
                  }`}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 font-mono text-xs font-medium text-slate-500"
                >
                  mL
                </span>
              </div>
              {errors.maxVolume && (
                <p id="max-vol-error" className="mt-1 text-xs font-medium text-red-700">
                  {errors.maxVolume}
                </p>
              )}
            </div>
          </div>
        </fieldset>

        {/* Subtle computation indicator */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span>Temperature: 25.0 °C (Kw = 10⁻¹⁴)</span>
          <span
            className={`font-mono font-medium ${isLoading ? 'text-blue-700' : 'text-emerald-700'}`}
          >
            {isLoading ? 'Solving…' : 'Exact Root Ready'}
          </span>
        </div>
      </form>
    </aside>
  )
}
