import { Download } from 'lucide-react'
import Plotly from 'plotly.js-dist-min'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { downloadTitrationCsv } from '../../lib/csv'
import type { TitrationResponse } from '../../types/numerforge'

type ChartTab = 'titration' | 'derivative' | 'species'

interface TitrationChartsProps {
  data: TitrationResponse | null
  isLoading: boolean
}

const SPECIES_COLORS = ['#1d4ed8', '#0f766e', '#d97706', '#7c3aed', '#be123c', '#0369a1']

const BASE_LAYOUT_FONT = {
  family: 'IBM Plex Sans, ui-sans-serif, system-ui, sans-serif',
  size: 12,
  color: '#334155',
}

export function TitrationCharts({ data, isLoading }: TitrationChartsProps) {
  const [activeTab, setActiveTab] = useState<ChartTab>('titration')
  const plotContainerRef = useRef<HTMLDivElement | null>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const idPrefix = useId()

  const hasSpecies = Boolean(data?.species_fractions && Object.keys(data.species_fractions).length > 0)

  const tabs: Array<{ id: ChartTab; label: string; badge?: string }> = useMemo(
    () => [
      { id: 'titration', label: 'Titration Curve' },
      { id: 'derivative', label: 'First Derivative (dpH/dV)' },
      {
        id: 'species',
        label: 'Species Distribution (α)',
        badge: hasSpecies ? undefined : 'Weak only',
      },
    ],
    [hasSpecies],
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
    const el = plotContainerRef.current
    if (!el || !data) return
    if (activeTab === 'species' && !hasSpecies) {
      Plotly.purge(el)
      return
    }

    const traces: Plotly.Data[] = []
    const shapes: Partial<Plotly.Shape>[] = []
    const annotations: Partial<Plotly.Annotation>[] = []

    const xMax = data.max_titrant_volume_ml

    if (activeTab === 'titration') {
      // Shaded buffer region(s) for weak analytes
      data.key_points.buffer_regions.forEach((region, idx) => {
        const y0 = Math.max(0, region.ph_min)
        const y1 = Math.min(14, region.ph_max)
        shapes.push({
          type: 'rect',
          xref: 'x',
          yref: 'y',
          x0: 0,
          x1: xMax,
          y0,
          y1,
          fillcolor: 'rgba(15, 118, 110, 0.08)',
          line: { width: 0 },
          layer: 'below',
        })
        annotations.push({
          x: xMax * 0.985,
          y: region.pka,
          xref: 'x',
          yref: 'y',
          text:
            data.key_points.buffer_regions.length === 1
              ? `Buffer (pKa ± 1)`
              : `Buffer ${idx + 1}`,
          showarrow: false,
          xanchor: 'right',
          font: { size: 11, color: '#0f766e' },
          bgcolor: 'rgba(255,255,255,0.75)',
          borderpad: 2,
        })
      })

      // Neutral pH = 7 reference line
      shapes.push({
        type: 'line',
        xref: 'x',
        yref: 'y',
        x0: 0,
        x1: xMax,
        y0: 7,
        y1: 7,
        line: { color: '#94a3b8', width: 1, dash: 'dot' },
      })

      // Main pH curve
      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: `pH (${data.analyte.formula})`,
        x: data.volumes_ml,
        y: data.ph_values,
        line: { color: '#1d4ed8', width: 2.75 },
        hovertemplate: '<b>V</b> = %{x:.3f} mL<br><b>pH</b> = %{y:.3f}<extra></extra>',
      })

      // Initial point marker
      traces.push({
        type: 'scatter',
        mode: 'markers',
        name: 'Initial Point',
        x: [data.key_points.initial.volume_ml],
        y: [data.key_points.initial.ph],
        marker: { color: '#0f172a', size: 8, symbol: 'circle' },
        hovertemplate:
          '<b>Initial</b><br>V = %{x:.2f} mL<br>pH = %{y:.2f}<extra></extra>',
      })

      // Half-equivalence markers
      const visibleHalfEq = data.key_points.half_equivalence_points.filter(
        (pt) => pt.volume_ml <= xMax,
      )
      if (visibleHalfEq.length > 0) {
        traces.push({
          type: 'scatter',
          mode: 'markers',
          name: 'Half-Equivalence',
          x: visibleHalfEq.map((p) => p.volume_ml),
          y: visibleHalfEq.map((p) => p.ph),
          marker: { color: '#0f766e', size: 9, symbol: 'diamond', line: { color: '#fff', width: 1.5 } },
          text: visibleHalfEq.map((p) => p.label),
          hovertemplate:
            '<b>%{text}</b><br>V₁/₂ = %{x:.2f} mL<br>pH = %{y:.2f}<extra></extra>',
        })
      }

      // Equivalence markers + vertical guide lines
      const visibleEq = data.key_points.equivalence_points.filter((pt) => pt.volume_ml <= xMax)
      if (visibleEq.length > 0) {
        visibleEq.forEach((pt, idx) => {
          shapes.push({
            type: 'line',
            xref: 'x',
            yref: 'y',
            x0: pt.volume_ml,
            x1: pt.volume_ml,
            y0: 0,
            y1: pt.ph,
            line: { color: 'rgba(180, 83, 9, 0.45)', width: 1.25, dash: 'dash' },
          })
          annotations.push({
            x: pt.volume_ml,
            y: pt.ph,
            xref: 'x',
            yref: 'y',
            text:
              visibleEq.length === 1
                ? `Eq (${pt.volume_ml.toFixed(1)} mL, pH ${pt.ph.toFixed(2)})`
                : `Eq ${idx + 1} (${pt.volume_ml.toFixed(1)} mL)`,
            showarrow: true,
            arrowhead: 0,
            ax: idx % 2 === 0 ? 44 : -48,
            ay: -24,
            font: { size: 11, color: '#92400e', family: 'IBM Plex Mono, monospace' },
            bgcolor: 'rgba(255, 251, 235, 0.92)',
            bordercolor: '#fcd34d',
            borderwidth: 1,
            borderpad: 3,
          })
        })

        traces.push({
          type: 'scatter',
          mode: 'markers',
          name: 'Equivalence Point',
          x: visibleEq.map((p) => p.volume_ml),
          y: visibleEq.map((p) => p.ph),
          marker: { color: '#b45309', size: 10, symbol: 'circle', line: { color: '#fff', width: 2 } },
          text: visibleEq.map((p) => p.label),
          hovertemplate:
            '<b>%{text}</b><br>Veq = %{x:.2f} mL<br>pH = %{y:.2f}<extra></extra>',
        })
      }

      const phMin = Math.min(0, Math.floor(Math.min(...data.ph_values) - 0.5))
      const phMax = Math.max(14, Math.ceil(Math.max(...data.ph_values) + 0.5))

      const layout: Partial<Plotly.Layout> = {
        font: BASE_LAYOUT_FONT,
        paper_bgcolor: '#ffffff',
        plot_bgcolor: '#ffffff',
        margin: { l: 58, r: 24, t: 24, b: 54 },
        xaxis: {
          title: { text: `Titrant Volume Added, ${data.titrant.formula} (mL)`, standoff: 10 },
          range: [0, xMax],
          gridcolor: '#f1f5f9',
          zerolinecolor: '#cbd5e1',
        },
        yaxis: {
          title: { text: 'pH', standoff: 8 },
          range: [phMin, phMax],
          dtick: 2,
          gridcolor: '#f1f5f9',
          zerolinecolor: '#cbd5e1',
        },
        shapes,
        annotations,
        legend: {
          orientation: 'h',
          yanchor: 'bottom',
          y: 1.02,
          xanchor: 'left',
          x: 0,
          font: { size: 11 },
        },
        hovermode: 'closest',
      }

      Plotly.react(el, traces, layout, {
        responsive: true,
        displaylogo: false,
        modeBarButtonsToRemove: ['lasso2d', 'select2d'],
        toImageButtonOptions: {
          format: 'png',
          filename: `numerforge-titration-${data.analyte.formula}`,
          height: 600,
          width: 960,
          scale: 2,
        },
      })
    } else if (activeTab === 'derivative') {
      const visibleEq = data.key_points.equivalence_points.filter((pt) => pt.volume_ml <= xMax)
      visibleEq.forEach((pt, idx) => {
        shapes.push({
          type: 'line',
          xref: 'x',
          yref: 'paper',
          x0: pt.volume_ml,
          x1: pt.volume_ml,
          y0: 0,
          y1: 1,
          line: { color: 'rgba(180, 83, 9, 0.55)', width: 1.4, dash: 'dash' },
        })
        annotations.push({
          x: pt.volume_ml,
          y: 0.98,
          xref: 'x',
          yref: 'paper',
          text:
            visibleEq.length === 1
              ? `Veq = ${pt.volume_ml.toFixed(2)} mL`
              : `Veq,${idx + 1} = ${pt.volume_ml.toFixed(1)} mL`,
          showarrow: false,
          yanchor: 'top',
          xanchor: 'left',
          xshift: 6,
          font: { size: 11, color: '#92400e', family: 'IBM Plex Mono, monospace' },
          bgcolor: 'rgba(255,255,255,0.85)',
        })
      })

      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: 'dpH/dV',
        x: data.volumes_ml,
        y: data.dph_dv,
        line: { color: '#0f766e', width: 2.25 },
        fill: 'tozeroy',
        fillcolor: 'rgba(15, 118, 110, 0.08)',
        hovertemplate: '<b>V</b> = %{x:.3f} mL<br><b>dpH/dV</b> = %{y:.3f} mL⁻¹<extra></extra>',
      })

      const layout: Partial<Plotly.Layout> = {
        font: BASE_LAYOUT_FONT,
        paper_bgcolor: '#ffffff',
        plot_bgcolor: '#ffffff',
        margin: { l: 64, r: 24, t: 24, b: 54 },
        xaxis: {
          title: { text: `Titrant Volume Added, ${data.titrant.formula} (mL)`, standoff: 10 },
          range: [0, xMax],
          gridcolor: '#f1f5f9',
          zerolinecolor: '#cbd5e1',
        },
        yaxis: {
          title: { text: 'First Derivative, dpH/dV (mL⁻¹)', standoff: 8 },
          gridcolor: '#f1f5f9',
          zerolinecolor: '#94a3b8',
        },
        shapes,
        annotations,
        showlegend: false,
        hovermode: 'x unified',
      }

      Plotly.react(el, traces, layout, {
        responsive: true,
        displaylogo: false,
        modeBarButtonsToRemove: ['lasso2d', 'select2d'],
        toImageButtonOptions: {
          format: 'png',
          filename: `numerforge-derivative-${data.analyte.formula}`,
          height: 600,
          width: 960,
          scale: 2,
        },
      })
    } else if (activeTab === 'species' && data.species_fractions) {
      const entries = Object.entries(data.species_fractions)
      entries.forEach(([speciesName, values], idx) => {
        traces.push({
          type: 'scatter',
          mode: 'lines',
          name: `α(${speciesName})`,
          x: data.volumes_ml,
          y: values,
          line: { color: SPECIES_COLORS[idx % SPECIES_COLORS.length], width: 2.4 },
          hovertemplate: `<b>${speciesName}</b><br>V = %{x:.2f} mL<br>α = %{y:.4f}<extra></extra>`,
        })
      })

      data.key_points.half_equivalence_points
        .filter((pt) => pt.volume_ml <= xMax)
        .forEach((pt) => {
          shapes.push({
            type: 'line',
            xref: 'x',
            yref: 'y',
            x0: pt.volume_ml,
            x1: pt.volume_ml,
            y0: 0,
            y1: 1,
            line: { color: 'rgba(100, 116, 139, 0.45)', width: 1.2, dash: 'dot' },
          })
        })

      const layout: Partial<Plotly.Layout> = {
        font: BASE_LAYOUT_FONT,
        paper_bgcolor: '#ffffff',
        plot_bgcolor: '#ffffff',
        margin: { l: 60, r: 24, t: 24, b: 54 },
        xaxis: {
          title: { text: `Titrant Volume Added, ${data.titrant.formula} (mL)`, standoff: 10 },
          range: [0, xMax],
          gridcolor: '#f1f5f9',
          zerolinecolor: '#cbd5e1',
        },
        yaxis: {
          title: { text: 'Species Mole Fraction (α)', standoff: 8 },
          range: [-0.02, 1.04],
          dtick: 0.2,
          gridcolor: '#f1f5f9',
          zerolinecolor: '#cbd5e1',
        },
        shapes,
        legend: {
          orientation: 'h',
          yanchor: 'bottom',
          y: 1.02,
          xanchor: 'left',
          x: 0,
          font: { size: 12 },
        },
        hovermode: 'x unified',
      }

      Plotly.react(el, traces, layout, {
        responsive: true,
        displaylogo: false,
        modeBarButtonsToRemove: ['lasso2d', 'select2d'],
        toImageButtonOptions: {
          format: 'png',
          filename: `numerforge-species-${data.analyte.formula}`,
          height: 600,
          width: 960,
          scale: 2,
        },
      })
    }
  }, [activeTab, data, hasSpecies])

  // Keep Plotly sized cleanly on container resize
  useEffect(() => {
    const el = plotContainerRef.current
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
      {/* Header: Accessible Tablist + CSV Download */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 pt-2 sm:px-5">
        <div
          role="tablist"
          aria-label="Titration chart views"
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
                className="nf-tab flex min-h-11 shrink-0 items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-950"
              >
                <span>{tab.label}</span>
                {tab.badge && (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-500">
                    {tab.badge}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div className="pb-2">
          <button
            type="button"
            disabled={!data}
            onClick={() => data && downloadTitrationCsv(data)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Chart Panel */}
      <div
        role="tabpanel"
        aria-labelledby={`${idPrefix}-tab-${activeTab}`}
        className="relative p-3 sm:p-4"
      >
        {activeTab === 'species' && data && !hasSpecies ? (
          <div className="flex h-[420px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-6 text-center">
            <p className="text-sm font-semibold text-slate-800">
              Complete Dissociation — No Weak Equilibrium Species
            </p>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-600">
              <strong>{data.analyte.name}</strong> ({data.analyte.formula}) is modeled as a strong
              electrolyte that dissociates 100% across all aqueous pH values. Select a weak or
              polyprotic analyte (such as Acetic Acid, Phosphoric Acid, or Ammonia) to inspect
              fractional composition α curves.
            </p>
          </div>
        ) : (
          <div className="relative">
            {isLoading && !data && (
              <div className="flex h-[420px] items-center justify-center text-sm text-slate-500">
                Computing exact equilibrium curve…
              </div>
            )}
            <div
              ref={plotContainerRef}
              className="h-[420px] w-full sm:h-[450px]"
              aria-label="Interactive Plotly titration visualization"
            />
          </div>
        )}
      </div>

      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
        <span>
          {data
            ? `${data.analyte_volume_ml} mL of ${data.analyte_concentration_m} M ${data.analyte.name} (${data.analyte.formula}) titrated with ${data.titrant_concentration_m} M ${data.titrant.name} (${data.titrant.formula}) — ${data.volumes_ml.length} adaptive grid points.`
            : 'Configure analyte and titrant parameters to generate an exact titration curve.'}
        </span>
        <span className="font-mono text-[11px] text-slate-400">
          Hover to inspect · Drag to zoom · Modebar to save PNG
        </span>
      </figcaption>
    </figure>
  )
}
