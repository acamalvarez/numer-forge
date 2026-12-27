import { BookMarked } from 'lucide-react'
import { MathBlock } from '../../components/MathBlock'
import type { TitrationResponse } from '../../types/numerforge'

interface TheorySectionProps {
  data: TitrationResponse | null
}

export function TheorySection({ data }: TheorySectionProps) {
  return (
    <section
      aria-labelledby="theory-heading"
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
    >
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5">
        <BookMarked className="h-4 w-4 text-blue-700" aria-hidden="true" />
        <h2 id="theory-heading" className="text-base font-semibold text-slate-950">
          Thermodynamic Model &amp; Governing Equations
        </h2>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        {/* Charge Balance + Kw */}
        <div className="space-y-3 text-sm leading-relaxed text-slate-600">
          <h3 className="text-sm font-semibold text-slate-900">
            1. Exact Unified Charge-Balance Solver
          </h3>
          <p>
            Rather than switching between piecewise textbook approximations that break down in
            dilute or polyprotic solutions, NumerForge enforces exact aqueous electroneutrality at
            every titrant volume <MathBlock latex="V_t" /> (accounting for dilution{' '}
            <MathBlock latex="V_{\text{tot}} = V_a + V_t" />):
          </p>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-slate-900">
            <MathBlock
              display
              latex="\Phi(\mathrm{pH}) = [\mathrm{H}^+] - \frac{K_w}{[\mathrm{H}^+]} + \sum_i Q_i(\mathrm{pH}) = 0"
            />
          </div>
          <p>
            Here <MathBlock latex="[\mathrm{H}^+] = 10^{-\mathrm{pH}}" /> and water autoionization
            at 25 °C is <MathBlock latex="K_w = [\mathrm{H}^+][\mathrm{OH}^-] = 1.0 \times 10^{-14}" />.
            Because <MathBlock latex="\Phi(\mathrm{pH})" /> is strictly monotonically decreasing on{' '}
            <MathBlock latex="\mathrm{pH} \in [-2, 16]" />, Brent&apos;s root-finding method (
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs text-slate-800">
              scipy.optimize.brentq
            </code>
            ) converges reliably to machine precision—even for ultra-dilute solutions such as{' '}
            <MathBlock latex="10^{-8}\ \mathrm{M\ HCl}" /> (exact{' '}
            <MathBlock latex="\mathrm{pH} \approx 6.98" />, never 8.0).
          </p>
        </div>

        {/* Polyprotic Alpha Fractions & Buffer Window */}
        <div className="space-y-3 text-sm leading-relaxed text-slate-600">
          <h3 className="text-sm font-semibold text-slate-900">
            2. Fractional Composition (<MathBlock latex="\alpha_k" />) &amp; Buffer Window
          </h3>
          <p>
            For an <MathBlock latex="n" />-protic weak acid{' '}
            <MathBlock latex="\mathrm{H}_n\mathrm{A}" /> with dissociation constants{' '}
            <MathBlock latex="K_{a,1}, \dots, K_{a,n}" />, the fractional abundance of species{' '}
            <MathBlock latex="\mathrm{H}_{n-k}\mathrm{A}^{k-}" /> is computed in overflow-safe
            log-space:
          </p>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-slate-900">
            <MathBlock
              display
              latex="\alpha_k(\mathrm{pH}) = \frac{[\mathrm{H}^+]^{n-k}\prod_{j=1}^{k} K_{a,j}}{\sum_{m=0}^{n} [\mathrm{H}^+]^{n-m}\prod_{j=1}^{m} K_{a,j}}, \quad Q_{\text{WA}} = -C_a' \sum_{k=1}^{n} k\,\alpha_k"
            />
          </div>
          <p>
            Near each half-equivalence point <MathBlock latex="V_{1/2}" />, the conjugate pair
            exhibits maximum buffering resistance described by the Henderson–Hasselbalch relation:
          </p>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-slate-900">
            <MathBlock
              display
              latex="\begin{aligned} \mathrm{pH} &= \mathrm{p}K_a + \log_{10}\!\left(\frac{\alpha_{k}}{\alpha_{k-1}}\right) \\ \text{Buffer Window} &: \mathrm{pH} \in [\mathrm{p}K_a - 1,\ \mathrm{p}K_a + 1] \end{aligned}"
            />
          </div>
        </div>
      </div>

      {/* Active System Summary Strip */}
      {data && (
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-slate-200/80 bg-slate-50 px-4 py-3 text-xs text-slate-700">
          <span>
            <strong className="font-semibold text-slate-900">Active System:</strong>{' '}
            {data.analyte.name} ({data.analyte.formula}) + {data.titrant.name} (
            {data.titrant.formula})
          </span>
          {data.analyte.pka_values && (
            <span className="font-mono">
              pK<sub>a</sub> = [{data.analyte.pka_values.join(', ')}]
            </span>
          )}
          {data.analyte.pkb_values && (
            <span className="font-mono">
              pK<sub>b</sub> = [{data.analyte.pkb_values.join(', ')}] (pK<sub>a,conj</sub> = [
              {data.analyte.pkb_values.map((v) => (14 - v).toFixed(2)).join(', ')}])
            </span>
          )}
        </div>
      )}
    </section>
  )
}
