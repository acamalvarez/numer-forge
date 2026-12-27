# NumerForge

**NumerForge** is an interactive engineering and chemistry numerical problem-solving workbench built on first-principles mathematical models, version-controlled JSON reference datasets, and interactive scientific visualizations.

Its flagship solver is an **Acid–Base Titration Curve & pH Equilibrium Simulator** powered by a unified exact charge-balance root solver (`scipy.optimize.brentq`) with water autoionization ($K_w = 1.0 \times 10^{-14}$ at 25 °C) and overflow-safe polyprotic fractional composition ($\alpha_i$) calculations.

---

## Architecture Overview

NumerForge is organized as a clean, database-free monorepo designed for modular expansion across chemical and process engineering domains:

```text
numer-forge/
├── backend/                     # Python 3.13+ · FastAPI · Pydantic v2 · NumPy · SciPy (managed by uv)
│   ├── pyproject.toml
│   ├── .env.example
│   ├── app/
│   │   ├── main.py              # FastAPI app factory, strict env-driven CORS, startup data validation
│   │   ├── config.py            # Environment-driven settings (no hardcoded secrets)
│   │   ├── data/
│   │   │   ├── compounds.json   # Curated 25 °C acid/base reference dataset
│   │   │   ├── problems.json    # Registered problem catalog metadata
│   │   │   └── store.py         # In-memory Pydantic-validated JSON loader
│   │   ├── schemas/
│   │   │   ├── catalog.py       # Catalog, compound, and health schemas
│   │   │   └── titration.py     # Titration request/response schemas & OpenAPI examples
│   │   ├── solvers/
│   │   │   └── acid_base.py     # Pure math solver (100% decoupled from FastAPI)
│   │   └── api/
│   │       ├── routes_catalog.py
│   │       └── routes_titration.py
│   └── tests/
│       ├── test_acid_base_solver.py
│       └── test_api.py
├── frontend/                    # React · TypeScript · Vite · Tailwind CSS · Plotly.js · KaTeX
│   ├── .env.example
│   └── src/
│       ├── lib/                 # Typed REST API client & CSV export utility
│       ├── types/               # TypeScript domain types mirroring backend schemas
│       ├── components/          # Shared Navbar, Layout, KaTeX MathBlock
│       ├── pages/               # CatalogPage (/) & TitrationPage (/problems/acid-base-titration)
│       └── features/titration/  # Controls, SummaryCards, Plotly TitrationCharts, KaTeX TheorySection
├── .env.example
├── .gitignore
└── README.md
```

### Key Design Principles
- **No database / no ORM:** Reference datasets (`compounds.json`, `problems.json`) are version-controlled JSON files validated into immutable in-memory Pydantic structures at startup.
- **Decoupled numerical solvers:** `backend/app/solvers/acid_base.py` uses immutable `@dataclass(frozen=True)` species value objects (`StrongAcid`, `StrongBase`, `WeakAcid`, `WeakBase`) and zero web-framework imports.
- **Exact charge-balance physics:** Solves $\Phi(\mathrm{pH}) = [\mathrm{H}^+] - K_w/[\mathrm{H}^+] + \sum Q_i(\mathrm{pH}) = 0$ on $\mathrm{pH} \in [-2, 16]$ with `scipy.optimize.brentq`, avoiding piecewise approximations that fail on dilute (e.g., $10^{-8}\text{ M HCl} \Rightarrow \mathrm{pH} \approx 6.98$) or polyprotic systems.
- **Adaptive volume grid:** Automatically refines sampling density around stoichiometric equivalence point(s) so steep vertical transitions and numerical first derivatives ($d\mathrm{pH}/dV$) render cleanly.

---

## Local Development

### Prerequisites
- **[`uv`](https://docs.astral.sh/uv/)** (automatically manages Python 3.13+ and the backend virtual environment)
- **Node.js 20+** and **npm**

### 1. Start the Backend (`http://localhost:8000`)

```bash
cd backend
cp .env.example .env        # Optional: customize CORS_ORIGINS
uv sync --python 3.13
uv run uvicorn app.main:app --reload --port 8000
```

Interactive OpenAPI / Swagger documentation is available at `http://localhost:8000/docs`.

### 2. Start the Frontend (`http://localhost:5173`)

```bash
cd frontend
cp .env.example .env        # Optional: set VITE_API_BASE_URL (Vite also proxies /api in dev)
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Running Tests & Quality Checks

### Backend (`pytest` + `ruff`)
```bash
cd backend
uv run pytest -v
uv run ruff check .
```

### Frontend (`tsc` + Vite build + `oxlint`)
```bash
cd frontend
npm run build
npm run lint
```

---

## REST API Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health status and loaded dataset counts |
| `GET` | `/api/problems` | Registered NumerForge solver catalog |
| `GET` | `/api/data/compounds` | Curated acid/base dataset (optional `?type=` filter) |
| `POST` | `/api/solvers/titration` | Run an exact aqueous titration simulation (curated or custom analyte) |
| `GET` | `/api/data/calorimetry` | Curated calorimetry materials, aqueous reactions, and combustion fuels |
| `POST` | `/api/solvers/calorimetry/mixing` | Solve adiabatic thermal mixing and ice–water latent-heat equilibrium |
| `POST` | `/api/solvers/calorimetry/reaction` | Solve coffee-cup reaction calorimetry and Newton cooling extrapolation |
| `POST` | `/api/solvers/calorimetry/adiabatic` | Solve NIST Shomate $C_p(T)$ adiabatic flame temperature and $\phi$-sweep |
| `GET` | `/api/data/pfr/reactions` | Curated liquid/gas PFR reaction kinetics presets |
| `POST` | `/api/solvers/pfr` | Integrate coupled PFR mole, energy, and Ergun pressure-drop ODEs |

---

## How to Add a New Solver to NumerForge

NumerForge is structured so new engineering modules (e.g., calorimetry, PFR reactors, McCabe–Thiele distillation, PID loop tuning) can be added without modifying existing solvers:

1. **Register metadata (`backend/app/data/problems.json`)**:
   Add or update a catalog entry with `slug`, `title`, `discipline`, `tags`, `summary`, `status: "available"`, and `route: "/problems/<slug>"`.
2. **Add pure numerical solver (`backend/app/solvers/<solver_name>.py`)**:
   Implement frozen dataclass domain objects and pure NumPy/SciPy numerical functions returning full-precision floats with zero FastAPI dependencies. Add dedicated unit tests in `backend/tests/test_<solver_name>_solver.py`.
3. **Define Pydantic v2 schemas (`backend/app/schemas/<solver_name>.py`)**:
   Create typed request/response models with strict physical bounds and OpenAPI examples.
4. **Add REST router (`backend/app/api/routes_<solver_name>.py`)**:
   Expose `POST /api/solvers/<solver_name>` and register the router in `backend/app/main.py`. Add integration & `422` validation tests in `backend/tests/test_api.py`.
5. **Add frontend feature module (`frontend/src/features/<solver_name>/`)**:
   Build self-contained controls, Plotly visualizations, and KaTeX theory components, wire a new page in `frontend/src/pages/`, and register the route in `frontend/src/App.tsx`.
