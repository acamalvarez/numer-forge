import type {
  AdiabaticFlameRequest,
  AdiabaticFlameResponse,
  CalorimetryReferenceResponse,
  CompoundRecord,
  CompoundType,
  PfrReactionRecord,
  PfrSimulationRequest,
  PfrSimulationResponse,
  ProblemMetadata,
  ReactionCalorimetryRequest,
  ReactionCalorimetryResponse,
  ThermalMixingRequest,
  ThermalMixingResponse,
  TitrationRequest,
  TitrationResponse,
} from '../types/numerforge'

const RAW_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() ?? ''
export const API_BASE_URL = RAW_BASE.replace(/\/+$/, '')

/** URL to the FastAPI Swagger documentation (/docs). */
export const API_DOCS_URL = API_BASE_URL ? `${API_BASE_URL}/docs` : 'http://localhost:8000/docs'

export class ApiError extends Error {
  status: number
  details: string[]

  constructor(status: number, message: string, details: string[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

interface FastApiValidationItem {
  loc?: Array<string | number>
  msg?: string
}

function parseErrorPayload(status: number, payload: unknown): ApiError {
  if (payload && typeof payload === 'object' && 'detail' in payload) {
    const detail = (payload as { detail: unknown }).detail
    if (typeof detail === 'string') {
      return new ApiError(status, detail, [detail])
    }
    if (Array.isArray(detail)) {
      const messages = detail.map((item) => {
        const entry = item as FastApiValidationItem
        const loc = Array.isArray(entry.loc)
          ? entry.loc.filter((seg) => seg !== 'body').join('.')
          : ''
        const msg = entry.msg ?? 'Invalid value'
        return loc ? `${loc}: ${msg}` : msg
      })
      return new ApiError(status, messages[0] ?? 'Validation error', messages)
    }
  }
  return new ApiError(status, `Request failed with status ${status}`)
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path}`
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  })

  const text = await response.text()
  let parsed: unknown = null
  if (text) {
    try {
      parsed = JSON.parse(text)
    } catch {
      parsed = null
    }
  }

  if (!response.ok) {
    throw parseErrorPayload(response.status, parsed)
  }

  return parsed as T
}

export function fetchProblems(signal?: AbortSignal): Promise<ProblemMetadata[]> {
  return requestJson<ProblemMetadata[]>('/api/problems', { signal })
}

export function fetchCompounds(
  type?: CompoundType,
  signal?: AbortSignal,
): Promise<CompoundRecord[]> {
  const query = type ? `?type=${encodeURIComponent(type)}` : ''
  return requestJson<CompoundRecord[]>(`/api/data/compounds${query}`, { signal })
}

export function simulateTitration(
  payload: TitrationRequest,
  signal?: AbortSignal,
): Promise<TitrationResponse> {
  return requestJson<TitrationResponse>('/api/solvers/titration', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  })
}

export function fetchCalorimetryReference(
  signal?: AbortSignal,
): Promise<CalorimetryReferenceResponse> {
  return requestJson<CalorimetryReferenceResponse>('/api/data/calorimetry', { signal })
}

export function simulateThermalMixing(
  payload: ThermalMixingRequest,
  signal?: AbortSignal,
): Promise<ThermalMixingResponse> {
  return requestJson<ThermalMixingResponse>('/api/solvers/calorimetry/mixing', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  })
}

export function simulateReactionCalorimetry(
  payload: ReactionCalorimetryRequest,
  signal?: AbortSignal,
): Promise<ReactionCalorimetryResponse> {
  return requestJson<ReactionCalorimetryResponse>('/api/solvers/calorimetry/reaction', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  })
}

export function simulateAdiabaticFlame(
  payload: AdiabaticFlameRequest,
  signal?: AbortSignal,
): Promise<AdiabaticFlameResponse> {
  return requestJson<AdiabaticFlameResponse>('/api/solvers/calorimetry/adiabatic', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  })
}

export function fetchPfrReactions(signal?: AbortSignal): Promise<PfrReactionRecord[]> {
  return requestJson<PfrReactionRecord[]>('/api/data/pfr/reactions', { signal })
}

export function simulatePfr(
  payload: PfrSimulationRequest,
  signal?: AbortSignal,
): Promise<PfrSimulationResponse> {
  return requestJson<PfrSimulationResponse>('/api/solvers/pfr', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  })
}
