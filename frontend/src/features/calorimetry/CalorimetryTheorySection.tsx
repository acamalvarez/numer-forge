import { BookMarked } from 'lucide-react'
import { MathBlock } from '../../components/MathBlock'

export function CalorimetryTheorySection() {
  return (
    <section
      aria-labelledby="cal-theory-heading"
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
    >
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5">
        <BookMarked className="h-4 w-4 text-blue-700" aria-hidden="true" />
        <h2 id="cal-theory-heading" className="text-base font-semibold text-slate-950">
          Thermodynamic Model &amp; Governing Equations
        </h2>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <div className="space-y-3 text-sm leading-relaxed text-slate-600">
          <h3 className="text-sm font-semibold text-slate-900">
            1. First-Law Adiabatic Enthalpy Balance &amp; Phase Transitions
          </h3>
          <p>
            For any constant-pressure adiabatic calorimeter (no heat loss to surroundings,{' '}
            <MathBlock latex="Q_{\text{net}} = 0" />), total enthalpy is conserved across all
            sensible heating, latent phase transitions, reaction enthalpies, and calorimeter vessel
            capacity <MathBlock latex="C_{\text{cal}}" />:
          </p>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-slate-900">
            <MathBlock
              display
              latex="\sum_i \Delta H_{\text{sensible},i}(T_{\text{eq}}) + \Delta H_{\text{latent}} + \xi\,\Delta H^\circ_{\text{rxn}} + C_{\text{cal}}(T_{\text{eq}} - T_0) = 0"
            />
          </div>
          <p>
            When ice is mixed into liquid water, the enthalpy state relative to liquid water at{' '}
            <MathBlock latex="0\,^\circ\mathrm{C}" /> captures the latent heat of fusion (
            <MathBlock latex="\Delta H_{\text{fus}} = 333.55\ \mathrm{J/g}" />
            ). Whenever total system enthalpy lies within{' '}
            <MathBlock latex="[-M_{\text{H}_2\text{O}}\Delta H_{\text{fus}},\ 0]" />, equilibrium
            pins identically at <MathBlock latex="T_{\text{eq}} = 0.00\,^\circ\mathrm{C}" /> on the
            two-phase plateau.
          </p>
        </div>

        <div className="space-y-3 text-sm leading-relaxed text-slate-600">
          <h3 className="text-sm font-semibold text-slate-900">
            2. NIST Shomate <MathBlock latex="C_p^\circ(T)" /> Integration &amp; Adiabatic Flame
          </h3>
          <p>
            At high combustion temperatures, gas heat capacities rise dramatically due to
            vibrational excitation. NumerForge integrates piecewise NIST Shomate polynomials
            analytically (<MathBlock latex="t = T\,[\mathrm{K}]/1000" />) and solves for{' '}
            <MathBlock latex="T_{\text{ad}}" /> with{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs text-slate-800">
              scipy.optimize.brentq
            </code>
            :
          </p>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-slate-900">
            <MathBlock
              display
              latex="\begin{aligned} C_p^\circ(T) &= A + Bt + Ct^2 + Dt^3 + \frac{E}{t^2} \\ \sum_{p} n_p \int_{T_{\text{ref}}}^{T_{\text{ad}}} C_{p,p}^\circ(T)\,dT &= -\Delta H_c^\circ(T_{\text{ref}}) + \Delta H_{\text{preheat}}(T_0) \end{aligned}"
            />
          </div>
          <p>
            Comparing the exact Shomate root against a constant-<MathBlock latex="C_p(298\ \mathrm{K})" />{' '}
            assumption highlights why room-temperature heat capacities overpredict adiabatic flame
            temperatures by hundreds of Kelvin.
          </p>
        </div>
      </div>
    </section>
  )
}
