import { BookMarked } from 'lucide-react'
import { MathBlock } from '../../components/MathBlock'

export function PfrTheorySection() {
  return (
    <section
      aria-labelledby="pfr-theory-heading"
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
    >
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5">
        <BookMarked className="h-4 w-4 text-blue-700" aria-hidden="true" />
        <h2 id="pfr-theory-heading" className="text-base font-semibold text-slate-950">
          Reaction Engineering Model &amp; Governing ODEs
        </h2>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <div className="space-y-3 text-sm leading-relaxed text-slate-600">
          <h3 className="text-sm font-semibold text-slate-900">
            1. Coupled PFR Mole, Energy &amp; Pressure-Drop Balances
          </h3>
          <p>
            Along a steady-state tubular reactor of volume <MathBlock latex="V" />, conversion{' '}
            <MathBlock latex="X(V)" />, temperature <MathBlock latex="T(V)" />, and dimensionless
            pressure <MathBlock latex="y = P/P_0" /> are integrated simultaneously with{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs text-slate-800">
              scipy.integrate.solve_ivp
            </code>
            :
          </p>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-slate-900">
            <MathBlock
              display
              latex="\begin{aligned} \frac{dX}{dV} &= \frac{-r_A(X, T, y)}{F_{A0}} \\ \frac{dT}{dV} &= \frac{Ua\,(T_a - T) + (-r_A)(-\Delta H_{\text{rxn}})}{F_{A0}\sum \Theta_i C_{p,i}} \\ \frac{dy}{dV} &= -\frac{\alpha_P}{2y}\frac{T}{T_0}(1 + \varepsilon X) \end{aligned}"
            />
          </div>
          <p>
            For gas-phase reactions, volumetric expansion{' '}
            <MathBlock latex="\varepsilon = y_{A0}\delta" /> and Ergun pressure drop{' '}
            <MathBlock latex="\alpha_P" /> directly scale molar concentrations{' '}
            <MathBlock latex="C_i = C_{A0}\frac{\Theta_i + \nu_i X}{1 + \varepsilon X}\frac{T_0}{T}y" />
            .
          </p>
        </div>

        <div className="space-y-3 text-sm leading-relaxed text-slate-600">
          <h3 className="text-sm font-semibold text-slate-900">
            2. Arrhenius, van &apos;t Hoff &amp; Levenspiel Sizing
          </h3>
          <p>
            Rate constants follow Arrhenius temperature dependence, while reversible reactions
            enforce thermodynamic equilibrium via van &apos;t Hoff{' '}
            <MathBlock latex="K_c(T)" />:
          </p>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-slate-900">
            <MathBlock
              display
              latex="\begin{aligned} -r_A &= k(T)\!\left(C_A^\alpha C_B^\beta - \frac{C_C^\gamma C_D^\delta}{K_c(T)}\right) \\ V_{\text{PFR}} &= \int_0^{X_{\text{target}}} \frac{F_{A0}}{-r_A}\,dX \quad\text{vs.}\quad V_{\text{CSTR}} = \frac{F_{A0} X_{\text{target}}}{(-r_A)_{\text{exit}}} \end{aligned}"
            />
          </div>
          <p>
            On the <strong>Levenspiel Plot</strong>, the PFR volume equals the shaded area under{' '}
            <MathBlock latex="F_{A0}/(-r_A)" />, whereas a single CSTR requires the enclosing
            rectangle—quantifying why PFRs need significantly less volume for positive-order
            kinetics.
          </p>
        </div>
      </div>
    </section>
  )
}
