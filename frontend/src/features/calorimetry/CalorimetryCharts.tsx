import { Download } from 'lucide-react'
import Plotly from 'plotly.js-dist-min'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  downloadAdiabaticCsv,
  downloadMixingCsv,
  downloadReactionCsv,
} from '../../lib/csv'
import type {
  AdiabaticFlameResponse,
  CalorimetryMode,
  EnergyTerm,
  ReactionCalorimetryResponse,
  ThermalMixingResponse,
} from '../../types/numerforge'

type ChartTab = 'sweep' | 'breakdown' | 'auxiliary'

interface CalorimetryChartsProps {
  mode: CalorimetryMode
  mixingData: ThermalMixingResponse | null
  reactionData: ReactionCalorimetryResponse | null
  adiabaticData: AdiabaticFlameResponse | null
  isLoading: boolean
}

const BASE_FONT = {
  family: 'IBM Plex Sans, ui-sans-serif, system-ui, sans-serif',
  size: 12,
  color: '#334155',
}

const CP_COLORS = ['#1d4ed8', '#0f766e', '#d97706', '#7c3aed']

function barColor(category: EnergyTerm['category'], val: number): string {
  if (category === 'latent') return '#7c3aed'
  if (category === 'calorimeter') return '#64748b'
  return val < 0 ? '#1d4ed8' : '#0f766e'
}

export function CalorimetryCharts({
  mode,
  mixingData,
  reactionData,
  adiabaticData,
  isLoading,
}: CalorimetryChartsProps) {
  const [activeTab, setActiveTab] = useState<ChartTab>('sweep')
  const plotRef = useRef<HTMLDivElement | null>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const idPrefix = useId()

  const activeData =
    mode === 'mixing' ? mixingData : mode === 'reaction' ? reactionData : adiabaticData

  const tabs: Array<{ id: ChartTab; label: string }> = useMemo(() => {
    if (mode === 'mixing') {
      return [
        { id: 'sweep', label: 'Equilibrium Temp Sweep' },
        { id: 'breakdown', label: 'Enthalpy Balance (∑ΔH = 0)' },
        { id: 'auxiliary', label: 'Ice Phase Fraction' },
      ]
    }
    if (mode === 'reaction') {
      return [
        { id: 'sweep', label: 'Molar Extent Sweep' },
        { id: 'breakdown', label: 'Enthalpy Balance (∑ΔH = 0)' },
        { id: 'auxiliary', label: 'Cooling Curve T(t)' },
      ]
    }
    return [
      { id: 'sweep', label: 'Shomate vs. Constant-Cp' },
      { id: 'breakdown', label: 'Enthalpy Balance (∑ΔH = 0)' },
      { id: 'auxiliary', label: 'NIST Shomate Cp(T)' },
    ]
  }, [mode])

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = tabs.length - 1

    if (nextIndex !== null) {
      event.preventDefault()
      setActiveTab(tabs[nextIndex].id)
      tabRefs.current[nextIndex]?.focus()
    }
  }

  const handleExportCsv = () => {
    if (mode === 'mixing' && mixingData) downloadMixingCsv(mixingData)
    else if (mode === 'reaction' && reactionData) downloadReactionCsv(reactionData)
    else if (mode === 'adiabatic' && adiabaticData) downloadAdiabaticCsv(adiabaticData)
  }

  useEffect(() => {
    const el = plotRef.current
    if (!el || !activeData) return

    const traces: Plotly.Data[] = []
    let layout: Partial<Plotly.Layout> = {}

    if (activeTab === 'breakdown') {
      const terms = activeData.energy_breakdown
      traces.push({
        type: 'bar',
        x: terms.map((t) => t.label),
        y: terms.map((t) => t.enthalpy_kj),
        marker: {
          color: terms.map((t) => barColor(t.category, t.enthalpy_kj)),
          line: { color: '#ffffff', width: 1 },
        },
        text: terms.map((t) => `${t.enthalpy_kj >= 0 ? '+' : ''}${t.enthalpy_kj.toFixed(2)} kJ`),
        textposition: 'outside',
        hovertemplate: '<b>%{x}</b><br>ΔH = %{y:.3f} kJ<extra></extra>',
      })

      layout = {
        font: BASE_FONT,
        paper_bgcolor: '#ffffff',
        plot_bgcolor: '#ffffff',
        margin: { l: 64, r: 24, t: 32, b: 84 },
        xaxis: { gridcolor: '#f1f5f9', tickangle: -15 },
        yaxis: {
          title: { text: 'Signed Enthalpy Change, ΔH (kJ)', standoff: 8 },
          gridcolor: '#f1f5f9',
          zerolinecolor: '#64748b',
          zerolinewidth: 1.5,
        },
        showlegend: false,
      }
    } else if (mode === 'mixing' && mixingData) {
      if (activeTab === 'sweep') {
        traces.push({
          type: 'scatter',
          mode: 'lines',
          name: 'Equilibrium T (°C)',
          x: mixingData.sweep.x_values,
          y: mixingData.sweep.eq_temp_c,
          line: { color: '#1d4ed8', width: 2.6 },
          hovertemplate: '<b>Mass</b> = %{x:.1f} g<br><b>T_eq</b> = %{y:.2f} °C<extra></extra>',
        })
        layout = {
          font: BASE_FONT,
          paper_bgcolor: '#ffffff',
          plot_bgcolor: '#ffffff',
          margin: { l: 60, r: 24, t: 24, b: 54 },
          xaxis: { title: { text: mixingData.sweep.x_label, standoff: 10 }, gridcolor: '#f1f5f9' },
          yaxis: {
            title: { text: 'Equilibrium Temperature (°C)', standoff: 8 },
            gridcolor: '#f1f5f9',
            zerolinecolor: '#94a3b8',
          },
          shapes: [
            {
              type: 'line',
              xref: 'paper',
              yref: 'y',
              x0: 0,
              x1: 1,
              y0: 0,
              y1: 0,
              line: { color: '#7c3aed', width: 1.2, dash: 'dot' },
            },
          ],
          showlegend: false,
        }
      } else {
        traces.push({
          type: 'scatter',
          mode: 'lines',
          name: 'Remaining Ice Fraction',
          x: mixingData.sweep.x_values,
          y: mixingData.sweep.ice_remaining_fraction.map((f) => f * 100),
          line: { color: '#7c3aed', width: 2.5 },
          fill: 'tozeroy',
          fillcolor: 'rgba(124, 58, 237, 0.08)',
          hovertemplate: '<b>Mass</b> = %{x:.1f} g<br><b>Solid Ice</b> = %{y:.1f}%<extra></extra>',
        })
        layout = {
          font: BASE_FONT,
          paper_bgcolor: '#ffffff',
          plot_bgcolor: '#ffffff',
          margin: { l: 60, r: 24, t: 24, b: 54 },
          xaxis: { title: { text: mixingData.sweep.x_label, standoff: 10 }, gridcolor: '#f1f5f9' },
          yaxis: {
            title: { text: 'Equilibrium Solid Ice Fraction (%)', standoff: 8 },
            range: [-2, 104],
            gridcolor: '#f1f5f9',
          },
          showlegend: false,
        }
      }
    } else if (mode === 'reaction' && reactionData) {
      if (activeTab === 'sweep') {
        traces.push({
          type: 'scatter',
          mode: 'lines',
          name: 'Adiabatic T_final (°C)',
          x: reactionData.sweep.moles_a_values,
          y: reactionData.sweep.final_temp_c,
          line: { color: '#1d4ed8', width: 2.6 },
          hovertemplate: '<b>n_A</b> = %{x:.4f} mol<br><b>T_final</b> = %{y:.2f} °C<extra></extra>',
        })
        layout = {
          font: BASE_FONT,
          paper_bgcolor: '#ffffff',
          plot_bgcolor: '#ffffff',
          margin: { l: 60, r: 24, t: 24, b: 54 },
          xaxis: { title: { text: 'Moles of Reactant A (mol)', standoff: 10 }, gridcolor: '#f1f5f9' },
          yaxis: { title: { text: 'Adiabatic Final Temperature (°C)', standoff: 8 }, gridcolor: '#f1f5f9' },
          showlegend: false,
        }
      } else {
        traces.push(
          {
            type: 'scatter',
            mode: 'lines',
            name: 'Measured T(t)',
            x: reactionData.cooling_curve.time_min,
            y: reactionData.cooling_curve.measured_temp_c,
            line: { color: '#1d4ed8', width: 2.5 },
            hovertemplate: '<b>t</b> = %{x:.2f} min<br><b>T_meas</b> = %{y:.2f} °C<extra></extra>',
          },
          {
            type: 'scatter',
            mode: 'lines',
            name: 'Linear Back-Extrapolation',
            x: reactionData.cooling_curve.time_min,
            y: reactionData.cooling_curve.extrapolated_temp_c,
            line: { color: '#b45309', width: 1.8, dash: 'dash' },
            hovertemplate: '<b>t</b> = %{x:.2f} min<br><b>T_extrap</b> = %{y:.2f} °C<extra></extra>',
          },
        )
        layout = {
          font: BASE_FONT,
          paper_bgcolor: '#ffffff',
          plot_bgcolor: '#ffffff',
          margin: { l: 60, r: 24, t: 28, b: 54 },
          xaxis: { title: { text: 'Elapsed Time, t (min)', standoff: 10 }, gridcolor: '#f1f5f9' },
          yaxis: { title: { text: 'Calorimeter Temperature (°C)', standoff: 8 }, gridcolor: '#f1f5f9' },
          legend: { orientation: 'h', yanchor: 'bottom', y: 1.02, x: 0 },
          hovermode: 'x unified',
        }
      }
    } else if (mode === 'adiabatic' && adiabaticData) {
      if (activeTab === 'sweep') {
        traces.push(
          {
            type: 'scatter',
            mode: 'lines',
            name: 'Exact Shomate Cp(T)',
            x: adiabaticData.sweep.equivalence_ratios,
            y: adiabaticData.sweep.exact_shomate_temp_k,
            line: { color: '#1d4ed8', width: 2.7 },
            hovertemplate: '<b>φ</b> = %{x:.2f}<br><b>T_ad (Shomate)</b> = %{y:.1f} K<extra></extra>',
          },
          {
            type: 'scatter',
            mode: 'lines',
            name: 'Naive Constant Cp (298 K)',
            x: adiabaticData.sweep.equivalence_ratios,
            y: adiabaticData.sweep.constant_cp_temp_k,
            line: { color: '#dc2626', width: 2, dash: 'dash' },
            hovertemplate: '<b>φ</b> = %{x:.2f}<br><b>T_ad (Const Cp)</b> = %{y:.1f} K<extra></extra>',
          },
          {
            type: 'scatter',
            mode: 'markers',
            name: 'Operating Point',
            x: [adiabaticData.equivalence_ratio],
            y: [adiabaticData.adiabatic_temp_k],
            marker: { color: '#b45309', size: 10, line: { color: '#fff', width: 2 } },
            hovertemplate:
              '<b>Selected φ = %{x:.2f}</b><br>T_ad = %{y:.1f} K<extra></extra>',
          },
        )
        layout = {
          font: BASE_FONT,
          paper_bgcolor: '#ffffff',
          plot_bgcolor: '#ffffff',
          margin: { l: 64, r: 24, t: 28, b: 54 },
          xaxis: { title: { text: 'Equivalence Ratio, φ (Lean → Stoichiometric)', standoff: 10 }, gridcolor: '#f1f5f9' },
          yaxis: { title: { text: 'Adiabatic Flame Temperature (K)', standoff: 8 }, gridcolor: '#f1f5f9' },
          legend: { orientation: 'h', yanchor: 'bottom', y: 1.02, x: 0 },
          hovermode: 'x unified',
        }
      } else {
        Object.entries(adiabaticData.cp_curves.species_cp_j_per_mol_k).forEach(([sp, vals], idx) => {
          traces.push({
            type: 'scatter',
            mode: 'lines',
            name: sp,
            x: adiabaticData.cp_curves.temperatures_k,
            y: vals,
            line: { color: CP_COLORS[idx % CP_COLORS.length], width: 2.3 },
            hovertemplate: `<b>${sp}</b><br>T = %{x:.0f} K<br>Cp = %{y:.2f} J/(mol·K)<extra></extra>`,
          })
        })
        layout = {
          font: BASE_FONT,
          paper_bgcolor: '#ffffff',
          plot_bgcolor: '#ffffff',
          margin: { l: 64, r: 24, t: 28, b: 54 },
          xaxis: { title: { text: 'Temperature, T (K)', standoff: 10 }, gridcolor: '#f1f5f9' },
          yaxis: { title: { text: 'Molar Heat Capacity, Cp°(T) [J/(mol·K)]', standoff: 8 }, gridcolor: '#f1f5f9' },
          legend: { orientation: 'h', yanchor: 'bottom', y: 1.02, x: 0 },
          hovermode: 'x unified',
        }
      }
    }

    Plotly.react(el, traces, layout, {
      responsive: true,
      displaylogo: false,
      modeBarButtonsToRemove: ['lasso2d', 'select2d'],
      toImageButtonOptions: {
        format: 'png',
        filename: `numerforge-calorimetry-${mode}-${activeTab}`,
        height: 600,
        width: 960,
        scale: 2,
      },
    })
  }, [activeData, activeTab, adiabaticData, mixingData, mode, reactionData])

  useEffect(() => {
    const el = plotRef.current
    if (!el) return
    const observer = new ResizeObserver(() => {
      if (el.clientWidth > 0 && el.classList.contains('js-plotly-plot')) {
        Plotly.Plots.resize(el)
      }
    })
    observer.observe(el)
    return () => {
      observer.disconnect()
      Plotly.purge(el)
    }
  }, [])

  return (
    <figure className="rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 pt-2 sm:px-5">
        <div
          role="tablist"
          aria-label="Calorimetry chart views"
          className="flex flex-nowrap gap-1 overflow-x-auto overflow-y-hidden"
        >
          {tabs.map((tab, idx) => {
            const selected = activeTab === tab.id
            return (
              <button
                key={tab.id}
                ref={(node) => {
                  tabRefs.current[idx] = node
                }}
                id={`${idPrefix}-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className="nf-tab flex min-h-11 shrink-0 items-center px-3.5 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-950"
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <div className="pb-2">
          <button
            type="button"
            disabled={!activeData}
            onClick={handleExportCsv}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div
        role="tabpanel"
        aria-labelledby={`${idPrefix}-tab-${activeTab}`}
        className="relative p-3 sm:p-4"
      >
        {isLoading && !activeData && (
          <div className="flex h-[420px] items-center justify-center text-sm text-slate-500">
            Solving adiabatic enthalpy balance…
          </div>
        )}
        <div
          ref={plotRef}
          className="h-[420px] w-full sm:h-[450px]"
          aria-label="Interactive Plotly calorimetry chart"
        />
      </div>

      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
        <span>
          {mode === 'mixing' && mixingData
            ? `Adiabatic mixing of ${mixingData.sample_name} in ${mixingData.bath_name} · T_eq = ${mixingData.equilibrium_temp_c.toFixed(2)} °C.`
            : mode === 'reaction' && reactionData
              ? `${reactionData.reaction_name} (${reactionData.equation}) · ΔT = ${reactionData.delta_t_c >= 0 ? '+' : ''}${reactionData.delta_t_c.toFixed(2)} °C.`
              : mode === 'adiabatic' && adiabaticData
                ? `${adiabaticData.fuel_name} (${adiabaticData.equation}) · T_ad = ${adiabaticData.adiabatic_temp_k.toFixed(1)} K vs. constant-Cp ${adiabaticData.constant_cp_temp_k.toFixed(1)} K.`
                : 'Adjust parameters to compute exact enthalpy balance.'}
        </span>
        <span className="font-mono text-[11px] text-slate-400">
          Hover to inspect · Drag to zoom · Modebar to save PNG
        </span>
      </figcaption>
    </figure>
  )
}
