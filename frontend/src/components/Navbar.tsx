import { BookOpen, ExternalLink, Menu, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { API_DOCS_URL } from '../lib/api'

export function Navbar() {
  const { pathname } = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)

  const isCatalog = pathname === '/'
  const isTitration = pathname.startsWith('/problems/acid-base-titration')
  const isCalorimetry = pathname.startsWith('/problems/calorimetry-enthalpy')
  const isPfr = pathname.startsWith('/problems/pfr-reactor-sizing')

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="flex items-center gap-2.5 text-slate-900 no-underline transition-opacity hover:opacity-85"
          onClick={() => setMobileOpen(false)}
        >
          <span
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white shadow-xs"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 18c3 0 4.5-1.5 5.5-6s2.5-6 5.5-6h5" strokeLinecap="round" />
              <circle cx="9.5" cy="12" r="2" fill="currentColor" />
            </svg>
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-base font-semibold tracking-tight text-slate-950">NumerForge</span>
            <span className="mt-0.5 font-mono text-[11px] font-medium text-slate-500">
              Engineering Workbench
            </span>
          </span>
        </Link>

        {/* Primary desktop navigation */}
        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          <Link
            to="/"
            aria-current={isCatalog ? 'page' : undefined}
            className="nf-nav-link inline-flex h-16 items-center px-3 text-sm font-medium text-slate-700 transition-colors hover:text-slate-950"
          >
            Problem Catalog
          </Link>
          <Link
            to="/problems/acid-base-titration"
            aria-current={isTitration ? 'page' : undefined}
            className="nf-nav-link inline-flex h-16 items-center px-3 text-sm font-medium text-slate-700 transition-colors hover:text-slate-950"
          >
            Titration
          </Link>
          <Link
            to="/problems/calorimetry-enthalpy"
            aria-current={isCalorimetry ? 'page' : undefined}
            className="nf-nav-link inline-flex h-16 items-center px-3 text-sm font-medium text-slate-700 transition-colors hover:text-slate-950"
          >
            Calorimetry
          </Link>
          <Link
            to="/problems/pfr-reactor-sizing"
            aria-current={isPfr ? 'page' : undefined}
            className="nf-nav-link inline-flex h-16 items-center px-3 text-sm font-medium text-slate-700 transition-colors hover:text-slate-950"
          >
            PFR Reactor
          </Link>
          <a
            href={API_DOCS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-2 inline-flex min-h-10 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-950"
          >
            <BookOpen className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <span>API Docs</span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          </a>
        </nav>

        {/* Mobile menu button */}
        <button
          type="button"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 md:hidden"
          aria-expanded={mobileOpen}
          aria-controls="mobile-primary-nav"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Narrow mobile navigation drawer */}
      {mobileOpen && (
        <nav
          id="mobile-primary-nav"
          aria-label="Mobile Primary"
          className="border-t border-slate-200 bg-white px-4 py-3 md:hidden"
        >
          <ul className="flex flex-col gap-1">
            <li>
              <Link
                to="/"
                aria-current={isCatalog ? 'page' : undefined}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-slate-800 hover:bg-slate-100 aria-[current=page]:bg-blue-50 aria-[current=page]:text-blue-700"
              >
                Problem Catalog
              </Link>
            </li>
            <li>
              <Link
                to="/problems/acid-base-titration"
                aria-current={isTitration ? 'page' : undefined}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-slate-800 hover:bg-slate-100 aria-[current=page]:bg-blue-50 aria-[current=page]:text-blue-700"
              >
                Acid–Base Titration
              </Link>
            </li>
            <li>
              <Link
                to="/problems/calorimetry-enthalpy"
                aria-current={isCalorimetry ? 'page' : undefined}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-slate-800 hover:bg-slate-100 aria-[current=page]:bg-blue-50 aria-[current=page]:text-blue-700"
              >
                Calorimetry
              </Link>
            </li>
            <li>
              <Link
                to="/problems/pfr-reactor-sizing"
                aria-current={isPfr ? 'page' : undefined}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-slate-800 hover:bg-slate-100 aria-[current=page]:bg-blue-50 aria-[current=page]:text-blue-700"
              >
                PFR Reactor
              </Link>
            </li>
            <li>
              <a
                href={API_DOCS_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-11 items-center justify-between rounded-md px-3 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                <span>OpenAPI / Swagger Docs</span>
                <ExternalLink className="h-4 w-4 text-slate-400" aria-hidden="true" />
              </a>
            </li>
          </ul>
        </nav>
      )}
    </header>
  )
}
