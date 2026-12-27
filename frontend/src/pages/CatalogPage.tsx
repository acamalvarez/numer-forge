import { ArrowRight, Beaker, Clock, Cpu, FlaskConical } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, fetchProblems } from '../lib/api'
import type { ProblemMetadata } from '../types/numerforge'

export function CatalogPage() {
  const [problems, setProblems] = useState<ProblemMetadata[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Problem Catalog | NumerForge'
    const controller = new AbortController()

    fetchProblems(controller.signal)
      .then((data) => {
        setProblems(data)
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        const msg =
          err instanceof ApiError
            ? err.message
            : 'Unable to load the problem catalog from the NumerForge API.'
        setError(msg)
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })

    return () => controller.abort()
  }, [])

  const available = problems.filter((p) => p.status === 'available')
  const upcoming = problems.filter((p) => p.status !== 'available')

  return (
    <div className="space-y-10">
      {/* Header introduction */}
      <section className="border-b border-slate-200 pb-8">
        <div className="max-w-3xl">
          <p className="font-mono text-xs font-medium tracking-wider text-blue-700 uppercase">
            Numerical Engineering &amp; Chemistry Workbench
          </p>
          <h1
            id="main-heading"
            tabIndex={-1}
            className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl"
          >
            First-principles solvers without black-box approximations.
          </h1>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            NumerForge pairs decoupled SciPy numerical engines with version-controlled reference
            datasets and interactive scientific plots. Select an active module below to explore
            exact equilibrium curves, derivatives, and analytical milestones.
          </p>
        </div>

        <dl className="mt-6 grid max-w-2xl grid-cols-3 gap-4 border-t border-slate-200/80 pt-5 text-sm">
          <div>
            <dt className="text-xs font-medium text-slate-500">Solver Engine</dt>
            <dd className="mt-0.5 font-mono font-medium text-slate-900">SciPy + NumPy</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Data Architecture</dt>
            <dd className="mt-0.5 font-mono font-medium text-slate-900">JSON + Pydantic v2</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Active Modules</dt>
            <dd className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
              {loading ? '—' : `${available.length} / ${problems.length}`}
            </dd>
          </div>
        </dl>
      </section>

      {/* Error state */}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <p className="font-semibold">Backend connection error</p>
          <p className="mt-1">{error}</p>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && (
        <div className="grid gap-5 md:grid-cols-2" aria-busy="true" aria-label="Loading problems">
          {[1, 2].map((key) => (
            <div
              key={key}
              className="h-52 animate-pulse rounded-xl border border-slate-200 bg-white p-6"
            >
              <div className="h-4 w-32 rounded bg-slate-200" />
              <div className="mt-4 h-6 w-3/4 rounded bg-slate-200" />
              <div className="mt-3 h-4 w-full rounded bg-slate-100" />
              <div className="mt-2 h-4 w-5/6 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      )}

      {/* Active Flagship Solvers */}
      {!loading && available.length > 0 && (
        <section aria-labelledby="active-solvers-heading" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2
              id="active-solvers-heading"
              className="text-sm font-semibold tracking-wide text-slate-900 uppercase"
            >
              Active Solvers
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {available.map((problem) => (
              <article
                key={problem.slug}
                className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-xs transition-all hover:border-slate-300 hover:shadow-md"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                      <FlaskConical className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                      {problem.discipline}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 font-mono text-xs font-medium text-emerald-800 ring-1 ring-emerald-200/80">
                      Available
                    </span>
                  </div>

                  <h3 className="mt-4 text-xl font-semibold tracking-tight text-slate-950">
                    {problem.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{problem.summary}</p>

                  <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Topics">
                    {problem.tags.map((tag) => (
                      <li
                        key={tag}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-600"
                      >
                        {tag}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 border-t border-slate-100 pt-4">
                  <Link
                    to={problem.route ?? `/problems/${problem.slug}`}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
                  >
                    <span>Open Simulator</span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Planned Roadmap Modules */}
      {!loading && upcoming.length > 0 && (
        <section aria-labelledby="roadmap-heading" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2
              id="roadmap-heading"
              className="text-sm font-semibold tracking-wide text-slate-600 uppercase"
            >
              Planned Engineering Modules
            </h2>
            <span className="font-mono text-xs text-slate-500">Modular solver architecture</span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {upcoming.map((problem) => (
              <article
                key={problem.slug}
                className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white/70 p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                      {problem.discipline.includes('Control') ? (
                        <Cpu className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      ) : (
                        <Beaker className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      )}
                      {problem.discipline}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      Planned
                    </span>
                  </div>

                  <h3 className="mt-3 text-base font-semibold text-slate-800">{problem.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{problem.summary}</p>
                </div>

                <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Planned topics">
                  {problem.tags.map((tag) => (
                    <li
                      key={tag}
                      className="rounded border border-slate-200/80 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-500"
                    >
                      {tag}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
