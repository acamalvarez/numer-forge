import { AlertCircle, ChevronLeft } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { SummaryCards } from '../features/titration/SummaryCards'
import { TheorySection } from '../features/titration/TheorySection'
import { TitrationCharts } from '../features/titration/TitrationCharts'
import {
  TitrationControls,
  type TitrationFormState,
  type ValidationErrors,
} from '../features/titration/TitrationControls'
import { ApiError, fetchCompounds, simulateTitration } from '../lib/api'
import type { CompoundRecord, TitrationRequest, TitrationResponse } from '../types/numerforge'

const DEFAULT_FORM: TitrationFormState = {
  mode: 'dataset',
  analyteId: 'acetic_acid',
  customName: 'Custom Weak Acid',
  customType: 'weak_acid',
  customPkInput: '4.76',
  analyteConc: '0.1',
  analyteVolume: '25',
  titrantId: 'naoh',
  titrantConc: '0.1',
  maxVolume: '',
}

function parsePositiveNumber(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const num = Number(trimmed)
  if (!Number.isFinite(num) || num <= 0) return null
  return num
}

function parsePkList(raw: string): { values?: number[]; error?: string } {
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)

  if (parts.length === 0) {
    return { error: 'Enter at least one pKa/pKb value.' }
  }
  if (parts.length > 6) {
    return { error: 'Maximum of 6 dissociation steps supported.' }
  }

  const values: number[] = []
  for (const part of parts) {
    const val = Number(part)
    if (!Number.isFinite(val)) {
      return { error: `Invalid numeric value "${part}".` }
    }
    if (val < -5 || val > 18) {
      return { error: 'Each value must be between -5 and 18.' }
    }
    values.push(val)
  }

  return { values }
}

function validateAndBuildRequest(
  form: TitrationFormState,
  compoundsReady: boolean,
): { request: TitrationRequest | null; errors: ValidationErrors } {
  const errors: ValidationErrors = {}

  const analyteConc = parsePositiveNumber(form.analyteConc)
  if (analyteConc === null) {
    errors.analyteConc = 'Enter a concentration > 0 M.'
  } else if (analyteConc > 20) {
    errors.analyteConc = 'Concentration must be ≤ 20 M.'
  }

  const analyteVol = parsePositiveNumber(form.analyteVolume)
  if (analyteVol === null) {
    errors.analyteVolume = 'Enter a volume > 0 mL.'
  } else if (analyteVol > 10000) {
    errors.analyteVolume = 'Volume must be ≤ 10,000 mL.'
  }

  const titrantConc = parsePositiveNumber(form.titrantConc)
  if (titrantConc === null) {
    errors.titrantConc = 'Enter a concentration > 0 M.'
  } else if (titrantConc > 20) {
    errors.titrantConc = 'Concentration must be ≤ 20 M.'
  }

  let maxVol: number | undefined
  if (form.maxVolume.trim() !== '') {
    const parsedMax = parsePositiveNumber(form.maxVolume)
    if (parsedMax === null) {
      errors.maxVolume = 'Enter a volume > 0 mL or leave blank.'
    } else if (parsedMax > 50000) {
      errors.maxVolume = 'Max volume must be ≤ 50,000 mL.'
    } else {
      maxVol = parsedMax
    }
  }

  let pkValues: number[] | undefined
  if (
    form.mode === 'custom' &&
    (form.customType === 'weak_acid' || form.customType === 'weak_base')
  ) {
    const pkResult = parsePkList(form.customPkInput)
    if (pkResult.error) {
      errors.customPkInput = pkResult.error
    } else {
      pkValues = pkResult.values
    }
  }

  if (Object.keys(errors).length > 0 || !compoundsReady || !form.titrantId) {
    return { request: null, errors }
  }

  const basePayload = {
    analyte_concentration_m: analyteConc as number,
    analyte_volume_ml: analyteVol as number,
    titrant_id: form.titrantId,
    titrant_concentration_m: titrantConc as number,
    ...(maxVol !== undefined ? { max_titrant_volume_ml: maxVol } : {}),
  }

  if (form.mode === 'dataset') {
    return {
      request: { ...basePayload, analyte_id: form.analyteId },
      errors,
    }
  }

  return {
    request: {
      ...basePayload,
      custom_analyte: {
        name: form.customName.trim() || 'Custom Analyte',
        type: form.customType,
        ...(form.customType === 'weak_acid' ? { pka_values: pkValues } : {}),
        ...(form.customType === 'weak_base' ? { pkb_values: pkValues } : {}),
      },
    },
    errors,
  }
}

export function TitrationPage() {
  const [compounds, setCompounds] = useState<CompoundRecord[]>([])
  const [compoundsError, setCompoundsError] = useState<string | null>(null)
  const [form, setForm] = useState<TitrationFormState>(DEFAULT_FORM)
  const [result, setResult] = useState<TitrationResponse | null>(null)
  const [isSimulating, setIsSimulating] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Acid–Base Titration Simulator | NumerForge'
    const controller = new AbortController()

    fetchCompounds(undefined, controller.signal)
      .then((list) => {
        setCompounds(list)
        setCompoundsError(null)
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setCompoundsError(
          err instanceof ApiError
            ? err.message
            : 'Unable to load reference compounds from backend API.',
        )
      })

    return () => controller.abort()
  }, [])

  const { request, errors } = useMemo(
    () => validateAndBuildRequest(form, compounds.length > 0),
    [form, compounds.length],
  )

  const requestKey = useMemo(() => (request ? JSON.stringify(request) : null), [request])

  // Debounced live recalculation against POST /api/solvers/titration
  useEffect(() => {
    if (!request || !requestKey) {
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setIsSimulating(true)
      setApiError(null)

      simulateTitration(request, controller.signal)
        .then((response) => {
          setResult(response)
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return
          if (err instanceof ApiError) {
            setApiError(err.details.join(' · ') || err.message)
          } else {
            setApiError('Failed to compute titration curve. Verify the backend server is running.')
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setIsSimulating(false)
          }
        })
    }, 200)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey])

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Page Title */}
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
              Acid–Base Titration &amp; pH Equilibrium Simulator
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Exact charge-balance equilibrium curves, first derivatives, and fractional species
              compositions at 25 °C.
            </p>
          </div>
          <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-600">
            Analytical Chemistry · Brent Root Solver
          </span>
        </div>
      </div>

      {/* API / Dataset Error Alert */}
      {(compoundsError || apiError) && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">Simulation Error</p>
            <p className="mt-0.5">{compoundsError ?? apiError}</p>
          </div>
        </div>
      )}

      {/* Main Workbench Grid: Controls + Visualizations */}
      <div className="grid items-start gap-6 lg:grid-cols-[350px_minmax(0,1fr)]">
        <TitrationControls
          compounds={compounds}
          form={form}
          errors={errors}
          onChange={setForm}
          onReset={() => setForm(DEFAULT_FORM)}
          isLoading={isSimulating}
        />

        <div className="min-w-0 space-y-5">
          <SummaryCards data={result} isLoading={isSimulating} />
          <TitrationCharts data={result} isLoading={isSimulating} />
        </div>
      </div>

      {/* Theory & KaTeX Equations */}
      <TheorySection data={result} />
    </div>
  )
}
