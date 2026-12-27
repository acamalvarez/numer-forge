import { AlertCircle, AlertTriangle, ChevronLeft } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PfrCharts } from '../features/pfr/PfrCharts'
import { PfrControls, type PfrFormState } from '../features/pfr/PfrControls'
import { PfrSummaryCards } from '../features/pfr/PfrSummaryCards'
import { PfrTheorySection } from '../features/pfr/PfrTheorySection'
import { ApiError, fetchPfrReactions, simulatePfr } from '../lib/api'
import type {
  PfrReactionRecord,
  PfrSimulationRequest,
  PfrSimulationResponse,
} from '../types/numerforge'

function formFromPreset(rec: PfrReactionRecord): PfrFormState {
  return {
    mode: 'preset',
    reactionId: rec.id,
    customName: 'Custom Exothermic Reaction',
    customPhase: 'liquid',
    customReversible: false,
    customOrderA: '1.0',
    customKRef: '0.01',
    customTRefK: '300',
    customEaKj: '50',
    customDeltaHKj: '-45',
    customKcRef: '5.0',
    customCpMix: '1000',
    thermalMode: rec.default_thermal_mode,
    fa0: String(rec.default_fa0_mol_per_s),
    ca0: String(rec.default_ca0_mol_per_l),
    thetaB: String(rec.default_theta_b),
    ya0: String(rec.default_ya0),
    t0K: String(rec.default_t0_k),
    volumeL: String(rec.default_volume_l),
    targetConversion: String(rec.default_target_conversion),
    uaWPerLK: String(rec.default_ua_w_per_l_k),
    taK: String(rec.default_ta_k),
    alphaP: String(rec.default_alpha_p_per_l),
  }
}

const INITIAL_FORM: PfrFormState = {
  mode: 'preset',
  reactionId: 'acetic_anhydride_hydrolysis',
  customName: 'Custom Exothermic Reaction',
  customPhase: 'liquid',
  customReversible: false,
  customOrderA: '1.0',
  customKRef: '0.01',
  customTRefK: '300',
  customEaKj: '50',
  customDeltaHKj: '-45',
  customKcRef: '5.0',
  customCpMix: '1000',
  thermalMode: 'isothermal',
  fa0: '0.05',
  ca0: '1.0',
  thetaB: '22',
  ya0: '1.0',
  t0K: '298.15',
  volumeL: '40',
  targetConversion: '0.80',
  uaWPerLK: '60',
  taK: '298.15',
  alphaP: '0',
}

function numOrNull(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const val = Number(trimmed)
  return Number.isFinite(val) ? val : null
}

function buildPfrRequest(
  form: PfrFormState,
  ready: boolean,
): { request: PfrSimulationRequest | null; error: string | null } {
  if (!ready) return { request: null, error: null }

  const fa0 = numOrNull(form.fa0)
  const ca0 = numOrNull(form.ca0)
  const thetaB = numOrNull(form.thetaB)
  const ya0 = numOrNull(form.ya0)
  const t0K = numOrNull(form.t0K)
  const volumeL = numOrNull(form.volumeL)
  const targetX = numOrNull(form.targetConversion)
  const ua = numOrNull(form.uaWPerLK)
  const taK = numOrNull(form.taK)
  const alphaP = numOrNull(form.alphaP)

  if (
    fa0 === null ||
    ca0 === null ||
    thetaB === null ||
    ya0 === null ||
    t0K === null ||
    volumeL === null ||
    targetX === null ||
    ua === null ||
    taK === null ||
    alphaP === null
  ) {
    return { request: null, error: 'Enter valid numeric values for all reactor parameters.' }
  }

  const base = {
    thermal_mode: form.thermalMode,
    fa0_mol_per_s: fa0,
    ca0_mol_per_l: ca0,
    theta_b: thetaB,
    ya0,
    t0_k: t0K,
    reactor_volume_l: volumeL,
    target_conversion: targetX,
    ua_w_per_l_k: ua,
    ta_k: taK,
    alpha_p_per_l: alphaP,
  }

  if (form.mode === 'preset') {
    return { request: { ...base, reaction_id: form.reactionId }, error: null }
  }

  const orderA = numOrNull(form.customOrderA)
  const kRef = numOrNull(form.customKRef)
  const tRefK = numOrNull(form.customTRefK)
  const ea = numOrNull(form.customEaKj)
  const dh = numOrNull(form.customDeltaHKj)
  const cpMix = numOrNull(form.customCpMix)
  if (
    orderA === null ||
    kRef === null ||
    tRefK === null ||
    ea === null ||
    dh === null ||
    cpMix === null
  ) {
    return { request: null, error: 'Enter valid numeric values for custom kinetics.' }
  }

  return {
    request: {
      ...base,
      custom_reaction: {
        name: form.customName.trim() || 'Custom Reaction',
        phase: form.customPhase,
        reversible: false,
        nu_b: 0,
        nu_c: 1,
        nu_d: 0,
        order_a: orderA,
        order_b: 0,
        order_c: 0,
        order_d: 0,
        k_ref: kRef,
        t_ref_k: tRefK,
        ea_kj_per_mol: ea,
        delta_h_rxn_kj_per_mol: dh,
        cp_mix_j_per_mol_a_k: cpMix,
      },
    },
    error: null,
  }
}

export function PfrPage() {
  const [reactions, setReactions] = useState<PfrReactionRecord[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [form, setForm] = useState<PfrFormState>(INITIAL_FORM)
  const [result, setResult] = useState<PfrSimulationResponse | null>(null)
  const [isSimulating, setIsSimulating] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Plug Flow Reactor (PFR) Conversion & Sizing | NumerForge'
    const controller = new AbortController()
    fetchPfrReactions(controller.signal)
      .then((list) => {
        setReactions(list)
        setLoadError(null)
        if (list.length > 0) {
          setForm(formFromPreset(list[0]))
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setLoadError(
          err instanceof ApiError
            ? err.message
            : 'Unable to load PFR reaction presets from backend API.',
        )
      })
    return () => controller.abort()
  }, [])

  const { request, error: formError } = useMemo(
    () => buildPfrRequest(form, reactions.length > 0),
    [form, reactions.length],
  )
  const requestKey = useMemo(() => (request ? JSON.stringify(request) : null), [request])

  useEffect(() => {
    if (!request || !requestKey) return

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setIsSimulating(true)
      setApiError(null)
      simulatePfr(request, controller.signal)
        .then((res) => setResult(res))
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return
          setApiError(
            err instanceof ApiError
              ? err.details.join(' · ') || err.message
              : 'PFR ODE integration failed.',
          )
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsSimulating(false)
        })
    }, 200)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey])

  const handleReset = () => {
    const first = reactions[0]
    setForm(first ? formFromPreset(first) : INITIAL_FORM)
  }

  return (
    <div className="space-y-6">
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
              Plug Flow Reactor (PFR) Conversion &amp; Sizing
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Coupled 1D mole, energy, and Ergun pressure-drop ODE integration with Levenspiel PFR
              vs. CSTR sizing.
            </p>
          </div>
          <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-600">
            Reaction Engineering · SciPy ODE Integrator
          </span>
        </div>
      </div>

      {(loadError || formError || apiError) && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">Simulation Error</p>
            <p className="mt-0.5">{loadError ?? formError ?? apiError}</p>
          </div>
        </div>
      )}

      {result?.terminated_early && result.termination_reason && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">Integration Guard Triggered</p>
            <p className="mt-0.5">{result.termination_reason}</p>
          </div>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[350px_minmax(0,1fr)]">
        <PfrControls
          reactions={reactions}
          form={form}
          onChange={setForm}
          onSelectPreset={(rec) => setForm(formFromPreset(rec))}
          onReset={handleReset}
          isLoading={isSimulating}
        />

        <div className="min-w-0 space-y-5">
          <PfrSummaryCards data={result} isLoading={isSimulating} />
          <PfrCharts data={result} isLoading={isSimulating} />
        </div>
      </div>

      <PfrTheorySection />
    </div>
  )
}
