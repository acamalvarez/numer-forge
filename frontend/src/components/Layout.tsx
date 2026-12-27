import type { ReactNode } from 'react'
import { API_DOCS_URL } from '../lib/api'
import { Navbar } from './Navbar'

interface LayoutProps {
  children: ReactNode
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-900">
      <a
        href="#main-heading"
        className="visually-hidden fixed top-2 left-2 z-50 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-md"
      >
        Skip to main content
      </a>

      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p>
            <span className="font-semibold text-slate-700">NumerForge</span> — Exact numerical
            solvers for chemical &amp; process engineering. Aqueous standard state: 25 °C (K
            <sub>w</sub> = 1.0 × 10<sup>−14</sup>).
          </p>
          <a
            href={API_DOCS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-blue-700 hover:decoration-blue-700"
          >
            REST API Reference (/docs)
          </a>
        </div>
      </footer>
    </div>
  )
}
