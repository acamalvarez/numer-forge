import { AlertCircle, ChevronLeft, Flame, FlaskRound, Thermometer } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalorimetryCharts } from '../features/calorimetry/CalorimetryCharts'
import {
  CalorimetryControls,
  type AdiabaticFormState,
  type MixingFormState,
  type ReactionFormState,
} from '../features/calorimetry/CalorimetryControls'
import { CalorimetrySummaryCards } from '../features/calorimetry/CalorimetrySummaryCards'
import { CalorimetryTheorySection } from '../features/calorimetry/CalorimetryTheorySection'
import {
  ApiError,
  fetchCalorimetryReference,
  simulateAdiabaticFlame,
  simulateReactionCalorimetry,
  simulateThermalMixing,
} from '../lib/api'
import type {
  AdiabaticFlameResponse,
  CalorimetryMode,
  CalorimetryReferenceResponse,
  ReactionCalorimetryResponse,
  ThermalMixingResponse,
} from '../types/numerforge'

const DEFAULT_MIXING: MixingFormState = {
  sampleMaterialId: 'copper',
  sampleMassG: '100',
  sampleTempC: '100',
  bathMaterialId: 'water',
  bathMassG: '200',
  bathTempC: '20',
  iceMassG: '0',
  iceTempC: '0',
  calorimeterC: '0',
}

const DEFAULT_REACTION: ReactionFormState = {
  reactionId: 'hcl_naoh_neutralization',
  molesA: '0.05',
  molesB: '0.05',
  solutionVolMl: '100',
  initialTempC: '25',
  calorimeterC: '0',
  coolingRate: '0.04',
  ambientTempC: '25',
}

const DEFAULT_ADIABATIC: AdiabaticFormState = {
  fuelId: 'methane',
  oxidizer: 'air',
  equivalenceRatio: '1.0',
  inletTempK: '298.15',
}

function numOrNull(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const val = Number(trimmed)
  return Number.isFinite(val) ? val : null
}

export function CalorimetryPage() {
  const [mode, setMode] = useState<CalorimetryMode>('mixing')
  const [reference, setReference] = useState<CalorimetryReferenceResponse | null>(null)
  const [refError, setRefError] = useState<string | null>(null)

  const [mixingForm, setMixingForm] = useState<MixingFormState>(DEFAULT_MIXING)
  const [reactionForm, setReactionForm] = useState<ReactionFormState>(DEFAULT_REACTION)
  const [adiabaticForm, setAdiabaticForm] = useState<AdiabaticFormState>(DEFAULT_ADIABATIC)

  const [mixingData, setMixingData] = useState<ThermalMixingResponse | null>(null)
  const [reactionData, setReactionData] = useState<ReactionCalorimetryResponse | null>(null)
  const [adiabaticData, setAdiabaticData] = useState<AdiabaticFlameResponse | null>(null)

  const [isSimulating, setIsSimulating] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Adiabatic Calorimetry & Enthalpy Balance | NumerForge'
    const controller = new AbortController()
    fetchCalorimetryReference(controller.signal)
      .then((data) => {
        setReference(data)
        setRefError(null)
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setRefError(
          err instanceof ApiError
            ? err.message
            : 'Unable to load calorimetry reference data from backend API.',
        )
      })
    return () => controller.abort()
  }, [])

  const activeRequestKey = useMemo(() => {
    if (!reference) return null
    if (mode === 'mixing') return JSON.stringify({ mode, mixingForm })
    if (mode === 'reaction') return JSON.stringify({ mode, reactionForm })
    return JSON.stringify({ mode, adiabaticForm })
  }, [adiabaticForm, mixingForm, mode, reactionForm, reference])

  useEffect(() => {
    if (!activeRequestKey || !reference) return

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setApiError(null)

      if (mode === 'mixing') {
        const sampleMass = numOrNull(mixingForm.sampleMassG)
        const sampleTemp = numOrNull(mixingForm.sampleTempC)
        const bathMass = numOrNull(mixingForm.bathMassG)
        const bathTemp = numOrNull(mixingForm.bathTempC)
        const iceMass = numOrNull(mixingForm.iceMassG)
        const iceTemp = numOrNull(mixingForm.iceTempC)
        const calC = numOrNull(mixingForm.calorimeterC)

        if (
          sampleMass === null ||
          sampleTemp === null ||
          bathMass === null ||
          bathTemp === null ||
          iceMass === null ||
          iceTemp === null ||
          calC === null
        ) {
          setApiError('Enter valid numeric values for all thermal mixing parameters.')
          return
        }

        setIsSimulating(true)
        simulateThermalMixing(
          {
            sample_material_id: mixingForm.sampleMaterialId,
            sample_mass_g: sampleMass,
            sample_temp_c: sampleTemp,
            bath_material_id: mixingForm.bathMaterialId,
            bath_mass_g: bathMass,
            bath_temp_c: bathTemp,
            ice_mass_g: iceMass,
            ice_temp_c: iceTemp,
            calorimeter_c_j_per_k: calC,
          },
          controller.signal,
        )
          .then((res) => setMixingData(res))
          .catch((err: unknown) => {
            if (err instanceof DOMException && err.name === 'AbortError') return
            setApiError(
              err instanceof ApiError
                ? err.details.join(' · ') || err.message
                : 'Thermal mixing calculation failed.',
            )
          })
          .finally(() => {
            if (!controller.signal.aborted) setIsSimulating(false)
          })
      } else if (mode === 'reaction') {
        const molesA = numOrNull(reactionForm.molesA)
        const molesB = numOrNull(reactionForm.molesB)
        const volMl = numOrNull(reactionForm.solutionVolMl)
        const initT = numOrNull(reactionForm.initialTempC)
        const calC = numOrNull(reactionForm.calorimeterC)
        const kLoss = numOrNull(reactionForm.coolingRate)
        const ambT = numOrNull(reactionForm.ambientTempC)

        if (
          molesA === null ||
          molesB === null ||
          volMl === null ||
          initT === null ||
          calC === null ||
          kLoss === null ||
          ambT === null
        ) {
          setApiError('Enter valid numeric values for all reaction calorimetry parameters.')
          return
        }

        setIsSimulating(true)
        simulateReactionCalorimetry(
          {
            reaction_id: reactionForm.reactionId,
            moles_a: molesA,
            moles_b: molesB,
            solution_volume_ml: volMl,
            initial_temp_c: initT,
            solution_density_g_per_ml: 1.0,
            solution_cp_j_per_g_k: 4.184,
            calorimeter_c_j_per_k: calC,
            cooling_rate_per_min: kLoss,
            ambient_temp_c: ambT,
          },
          controller.signal,
        )
          .then((res) => setReactionData(res))
          .catch((err: unknown) => {
            if (err instanceof DOMException && err.name === 'AbortError') return
            setApiError(
              err instanceof ApiError
                ? err.details.join(' · ') || err.message
                : 'Reaction calorimetry calculation failed.',
            )
          })
          .finally(() => {
            if (!controller.signal.aborted) setIsSimulating(false)
          })
      } else {
        const phi = numOrNull(adiabaticForm.equivalenceRatio)
        const t0 = numOrNull(adiabaticForm.inletTempK)
        if (phi === null || t0 === null) {
          setApiError('Enter valid numeric values for equivalence ratio and inlet temperature.')
          return
        }

        setIsSimulating(true)
        simulateAdiabaticFlame(
          {
            fuel_id: adiabaticForm.fuelId,
            oxidizer: adiabaticForm.oxidizer,
            equivalence_ratio: phi,
            inlet_temp_k: t0,
          },
          controller.signal,
        )
          .then((res) => setAdiabaticData(res))
          .catch((err: unknown) => {
            if (err instanceof DOMException && err.name === 'AbortError') return
            setApiError(
              err instanceof ApiError
                ? err.details.join(' · ') || err.message
                : 'Adiabatic flame calculation failed.',
            )
          })
          .finally(() => {
            if (!controller.signal.aborted) setIsSimulating(false)
          })
      }
    }, 200)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRequestKey])

  const handleReset = () => {
    if (mode === 'mixing') setMixingForm(DEFAULT_MIXING)
    else if (mode === 'reaction') setReactionForm(DEFAULT_REACTION)
    else setAdiabaticForm(DEFAULT_ADIABATIC)
  }

  return (
    <div className="space-y-6">
      {/* Header & Mode Switcher */}
      <div className="border-b border-slate-200 pb-5">
        <Link
          to="/"
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-blue-700"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Problem Catalog
        </Link>

        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h1
              id="main-heading"
              tabIndex={-1}
              className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl"
            >
              Adiabatic Calorimetry &amp; Enthalpy Balance
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              First-law energy balances with ice–water latent heat, coffee-cup reaction cooling
              curves, and NIST Shomate Cp(T) adiabatic flames.
            </p>
          </div>
          <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-600">
            Chemical Thermodynamics · First-Law Solver
          </span>
        </div>

        {/* Mode Selector */}
        <div
          role="group"
          aria-label="Calorimetry solver modes"
          className="mt-4 inline-flex flex-wrap gap-1.5 rounded-lg border border-slate-200 bg-slate-100/90 p-1"
        >
          <button
            type="button"
            aria-pressed={mode === 'mixing'}
            onClick={() => setMode('mixing')}
            className={`inline-flex min-h-10 items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${
              mode === 'mixing'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <Thermometer className="h-4 w-4 text-blue-700" aria-hidden="true" />
            Thermal Mixing &amp; Phase Change
          </button>
          <button
            type="button"
            aria-pressed={mode === 'reaction'}
            onClick={() => setMode('reaction')}
            className={`inline-flex min-h-10 items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${
              mode === 'reaction'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <FlaskRound className="h-4 w-4 text-teal-700" aria-hidden="true" />
            Coffee-Cup Reaction
          </button>
          <button
            type="button"
            aria-pressed={mode === 'adiabatic'}
            onClick={() => setMode('adiabatic')}
            className={`inline-flex min-h-10 items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${
              mode === 'adiabatic'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <Flame className="h-4 w-4 text-amber-700" aria-hidden="true" />
            Adiabatic Flame Cp(T)
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {(refError || apiError) && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">Calculation Error</p>
            <p className="mt-0.5">{refError ?? apiError}</p>
          </div>
        </div>
      )}

      {/* Workbench Layout */}
      <div className="grid items-start gap-6 lg:grid-cols-[350px_minmax(0,1fr)]">
        <CalorimetryControls
          mode={mode}
          reference={reference}
          mixingForm={mixingForm}
          reactionForm={reactionForm}
          adiabaticForm={adiabaticForm}
          onMixingChange={setMixingForm}
          onReactionChange={setReactionForm}
          onAdiabaticChange={setAdiabaticForm}
          onReset={handleReset}
          isLoading={isSimulating}
        />

        <div className="min-w-0 space-y-5">
          <CalorimetrySummaryCards
            mode={mode}
            mixingData={mixingData}
            reactionData={reactionData}
            adiabaticData={adiabaticData}
            isLoading={isSimulating}
          />
          <CalorimetryCharts
            mode={mode}
            mixingData={mixingData}
            reactionData={reactionData}
            adiabaticData={adiabaticData}
            isLoading={isSimulating}
          />
        </div>
      </div>

      <CalorimetryTheorySection />
    </div>
  )
}
