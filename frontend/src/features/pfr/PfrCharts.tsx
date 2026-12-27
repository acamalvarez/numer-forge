import { Download } from 'lucide-react'
import Plotly from 'plotly.js-dist-min'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { downloadPfrCsv } from '../../lib/csv'
import type { PfrSimulationResponse } from '../../types/numerforge'

type PfrChartTab = 'profiles' | 'levenspiel' | 'concentrations' | 'thermal_pressure'

interface PfrChartsProps {
  data: PfrSimulationResponse | null
  isLoading: boolean
}

const BASE_FONT = {
  family: 'IBM Plex Sans, ui-sans-serif, system-ui, sans-serif',
  size: 12,
  color: '#334155',
}

const SPECIES_COLORS = ['#1d4ed8', '#0f766e', '#d97706', '#7c3aed']

export function PfrCharts({ data, isLoading }: PfrChartsProps) {
  const [activeTab, setActiveTab] = useState<PfrChartTab>('profiles')
  const plotRef = useRef<HTMLDivElement | null>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const idPrefix = useId()

  const tabs: Array<{ id: PfrChartTab; label: string }> = useMemo(
    () => [
      { id: 'profiles', label: 'Conversion & Temp' },
      { id: 'levenspiel', label: 'Levenspiel (PFR vs. CSTR)' },
      { id: 'concentrations', label: 'Concentrations & Rate' },
      { id: 'thermal_pressure', label: 'Heat Balance & P/P₀' },
    ],
    [],
  )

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

  useEffect(() => {
    const el = plotRef.current
    if (!el || !data) return

    const traces: Plotly.Data[] = []
    let layout: Partial<Plotly.Layout> = {}

    if (activeTab === 'profiles') {
      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: 'Conversion X(V)',
        x: data.volumes_l,
        y: data.conversions,
        line: { color: '#1d4ed8', width: 2.75 },
        hovertemplate: '<b>V</b> = %{x:.2f} L<br><b>X</b> = %{y:.4f}<extra></extra>',
      })

      if (data.equilibrium_conversions) {
        traces.push({
          type: 'scatter',
          mode: 'lines',
          name: 'Equilibrium X_eq(T)',
          x: data.volumes_l,
          y: data.equilibrium_conversions,
          line: { color: '#0f766e', width: 2, dash: 'dash' },
          hovertemplate: '<b>V</b> = %{x:.2f} L<br><b>X_eq</b> = %{y:.4f}<extra></extra>',
        })
      }

      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: 'Temperature T(V)',
        yaxis: 'y2',
        x: data.volumes_l,
        y: data.temperatures_k,
        line: { color: '#b45309', width: 2.3 },
        hovertemplate: '<b>V</b> = %{x:.2f} L<br><b>T</b> = %{y:.2f} K<extra></extra>',
      })

      const shapes: Partial<Plotly.Shape>[] = []
      const annotations: Partial<Plotly.Annotation>[] = []
      if (data.sizing.reached && data.sizing.pfr_volume_l !== null) {
        shapes.push({
          type: 'line',
          xref: 'x',
          yref: 'y',
          x0: data.sizing.pfr_volume_l,
          x1: data.sizing.pfr_volume_l,
          y0: 0,
          y1: data.sizing.target_conversion,
          line: { color: 'rgba(15, 118, 110, 0.55)', width: 1.4, dash: 'dot' },
        })
        annotations.push({
          x: data.sizing.pfr_volume_l,
          y: data.sizing.target_conversion,
          xref: 'x',
          yref: 'y',
          text: `V_PFR = ${data.sizing.pfr_volume_l.toFixed(2)} L`,
          showarrow: true,
          arrowhead: 0,
          ax: 44,
          ay: -24,
          font: { size: 11, color: '#0f766e', family: 'IBM Plex Mono, monospace' },
          bgcolor: 'rgba(240, 253, 250, 0.92)',
          bordercolor: '#5eead4',
          borderwidth: 1,
          borderpad: 3,
        })
      }

      layout = {
        font: BASE_FONT,
        paper_bgcolor: '#ffffff',
        plot_bgcolor: '#ffffff',
        margin: { l: 58, r: 66, t: 28, b: 54 },
        xaxis: { title: { text: 'Reactor Volume, V (L)', standoff: 10 }, gridcolor: '#f1f5f9' },
        yaxis: {
          title: { text: 'Conversion, X', standoff: 8 },
          range: [0, 1.04],
          gridcolor: '#f1f5f9',
        },
        yaxis2: {
          title: { text: 'Temperature, T (K)', standoff: 8 },
          overlaying: 'y',
          side: 'right',
          showgrid: false,
        },
        shapes,
        annotations,
        legend: { orientation: 'h', yanchor: 'bottom', y: 1.02, x: 0 },
        hovermode: 'x unified',
      }
    } else if (activeTab === 'levenspiel') {
      // Filter valid finite points and cap extreme asymptotes near equilibrium for readability
      const validPts: Array<{ x: number; y: number }> = []
      for (let i = 0; i < data.conversions.length; i += 1) {
        const yVal = data.levenspiel_y[i]
        if (yVal !== null && Number.isFinite(yVal) && yVal > 0) {
          validPts.push({ x: data.conversions[i], y: yVal })
        }
      }

      const targetX = data.sizing.target_conversion
      const targetPt =
        data.sizing.reached && data.sizing.cstr_volume_l !== null
          ? { x: targetX, y: data.sizing.cstr_volume_l / targetX }
          : null

      const yCap = targetPt
        ? Math.max(targetPt.y * 2.2, validPts[0]?.y ? validPts[0].y * 6 : 100)
        : validPts.length > 0
          ? Math.min(Math.max(...validPts.map((p) => p.y)), validPts[0].y * 12)
          : 100

      const clipped = validPts.filter((p) => p.y <= yCap)

      // Full Levenspiel curve
      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: 'F_A0 / (−r_A)',
        x: clipped.map((p) => p.x),
        y: clipped.map((p) => p.y),
        line: { color: '#1d4ed8', width: 2.6 },
        hovertemplate: '<b>X</b> = %{x:.3f}<br><b>F_A0/(−r_A)</b> = %{y:.2f} L<extra></extra>',
      })

      const shapes: Partial<Plotly.Shape>[] = []
      const annotations: Partial<Plotly.Annotation>[] = []

      if (data.sizing.reached && targetPt && data.sizing.pfr_volume_l !== null) {
        const pfrAreaPts = clipped.filter((p) => p.x <= targetX + 1e-6)
        traces.push({
          type: 'scatter',
          mode: 'lines',
          name: `PFR Area (${data.sizing.pfr_volume_l.toFixed(1)} L)`,
          x: pfrAreaPts.map((p) => p.x),
          y: pfrAreaPts.map((p) => p.y),
          fill: 'tozeroy',
          fillcolor: 'rgba(29, 78, 216, 0.14)',
          line: { width: 0 },
          hoverinfo: 'skip',
        })

        // CSTR Rectangle
        shapes.push({
          type: 'rect',
          xref: 'x',
          yref: 'y',
          x0: 0,
          x1: targetX,
          y0: 0,
          y1: targetPt.y,
          fillcolor: 'rgba(180, 83, 9, 0.06)',
          line: { color: '#b45309', width: 1.8, dash: 'dash' },
        })
        annotations.push({
          x: targetX * 0.5,
          y: targetPt.y,
          xref: 'x',
          yref: 'y',
          text: `CSTR Box = ${data.sizing.cstr_volume_l?.toFixed(1)} L (${data.sizing.cstr_to_pfr_ratio?.toFixed(2)}× PFR)`,
          showarrow: false,
          yshift: 12,
          font: { size: 11, color: '#92400e', family: 'IBM Plex Mono, monospace' },
          bgcolor: 'rgba(255, 251, 235, 0.92)',
          bordercolor: '#fcd34d',
          borderwidth: 1,
          borderpad: 3,
        })
      }

      layout = {
        font: BASE_FONT,
        paper_bgcolor: '#ffffff',
        plot_bgcolor: '#ffffff',
        margin: { l: 64, r: 24, t: 28, b: 54 },
        xaxis: {
          title: { text: 'Conversion, X', standoff: 10 },
          range: [0, Math.min(1.0, Math.max(data.outlet_conversion * 1.05, 0.1))],
          gridcolor: '#f1f5f9',
        },
        yaxis: {
          title: { text: 'Levenspiel Ordinate, F_A0 / (−r_A) [L]', standoff: 8 },
          rangemode: 'tozero',
          gridcolor: '#f1f5f9',
        },
        shapes,
        annotations,
        legend: { orientation: 'h', yanchor: 'bottom', y: 1.02, x: 0 },
        hovermode: 'closest',
      }
    } else if (activeTab === 'concentrations') {
      Object.entries(data.concentrations_m).forEach(([species, vals], idx) => {
        traces.push({
          type: 'scatter',
          mode: 'lines',
          name: `[${species}]`,
          x: data.volumes_l,
          y: vals,
          line: { color: SPECIES_COLORS[idx % SPECIES_COLORS.length], width: 2.3 },
          hovertemplate: `<b>${species}</b><br>V = %{x:.2f} L<br>C = %{y:.4f} mol/L<extra></extra>`,
        })
      })
      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: 'Rate −r_A',
        yaxis: 'y2',
        x: data.volumes_l,
        y: data.rates_mol_per_l_s,
        line: { color: '#64748b', width: 1.8, dash: 'dot' },
        hovertemplate: '<b>−r_A</b> = %{y:.5f} mol/(L·s)<extra></extra>',
      })

      layout = {
        font: BASE_FONT,
        paper_bgcolor: '#ffffff',
        plot_bgcolor: '#ffffff',
        margin: { l: 60, r: 72, t: 28, b: 54 },
        xaxis: { title: { text: 'Reactor Volume, V (L)', standoff: 10 }, gridcolor: '#f1f5f9' },
        yaxis: {
          title: { text: 'Concentration (mol/L)', standoff: 8 },
          rangemode: 'tozero',
          gridcolor: '#f1f5f9',
        },
        yaxis2: {
          title: { text: 'Reaction Rate −r_A [mol/(L·s)]', standoff: 8 },
          overlaying: 'y',
          side: 'right',
          rangemode: 'tozero',
          showgrid: false,
        },
        legend: { orientation: 'h', yanchor: 'bottom', y: 1.02, x: 0 },
        hovermode: 'x unified',
      }
    } else {
      traces.push(
        {
          type: 'scatter',
          mode: 'lines',
          name: 'Heat Gen Q_gen (W/L)',
          x: data.volumes_l,
          y: data.heat_gen_w_per_l,
          line: { color: '#dc2626', width: 2.3 },
          hovertemplate: '<b>Q_gen</b> = %{y:.1f} W/L<extra></extra>',
        },
        {
          type: 'scatter',
          mode: 'lines',
          name: 'Jacket Removal Q_rem (W/L)',
          x: data.volumes_l,
          y: data.heat_rem_w_per_l,
          line: { color: '#0f766e', width: 2.1, dash: 'dash' },
          hovertemplate: '<b>Q_rem</b> = %{y:.1f} W/L<extra></extra>',
        },
        {
          type: 'scatter',
          mode: 'lines',
          name: 'Pressure Ratio P/P₀',
          yaxis: 'y2',
          x: data.volumes_l,
          y: data.pressure_ratios,
          line: { color: '#1d4ed8', width: 2.3 },
          hovertemplate: '<b>P/P₀</b> = %{y:.3f}<extra></extra>',
        },
      )

      layout = {
        font: BASE_FONT,
        paper_bgcolor: '#ffffff',
        plot_bgcolor: '#ffffff',
        margin: { l: 64, r: 64, t: 28, b: 54 },
        xaxis: { title: { text: 'Reactor Volume, V (L)', standoff: 10 }, gridcolor: '#f1f5f9' },
        yaxis: { title: { text: 'Volumetric Heat Rate (W/L)', standoff: 8 }, gridcolor: '#f1f5f9' },
        yaxis2: {
          title: { text: 'Pressure Ratio, P/P₀', standoff: 8 },
          overlaying: 'y',
          side: 'right',
          range: [0, 1.08],
          showgrid: false,
        },
        legend: { orientation: 'h', yanchor: 'bottom', y: 1.02, x: 0 },
        hovermode: 'x unified',
      }
    }

    Plotly.react(el, traces, layout, {
      responsive: true,
      displaylogo: false,
      modeBarButtonsToRemove: ['lasso2d', 'select2d'],
      toImageButtonOptions: {
        format: 'png',
        filename: `numerforge-pfr-${activeTab}`,
        height: 600,
        width: 960,
        scale: 2,
      },
    })
  }, [activeTab, data])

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
          aria-label="PFR chart views"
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
            disabled={!data}
            onClick={() => data && downloadPfrCsv(data)}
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
        {isLoading && !data && (
          <div className="flex h-[420px] items-center justify-center text-sm text-slate-500">
            Integrating coupled PFR ODEs…
          </div>
        )}
        <div
          ref={plotRef}
          className="h-[420px] w-full sm:h-[450px]"
          aria-label="Interactive Plotly PFR simulation chart"
        />
      </div>

      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
        <span>
          {data
            ? `${data.reaction_name} (${data.equation}) · ${data.sizing.note}`
            : 'Configure reaction kinetics and reactor operating conditions.'}
        </span>
        <span className="font-mono text-[11px] text-slate-400">
          Hover to inspect · Drag to zoom · Modebar to save PNG
        </span>
      </figcaption>
    </figure>
  )
}
