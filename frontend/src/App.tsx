import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { CalorimetryPage } from './pages/CalorimetryPage'
import { CatalogPage } from './pages/CatalogPage'
import { PfrPage } from './pages/PfrPage'
import { TitrationPage } from './pages/TitrationPage'

export default function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<CatalogPage />} />
          <Route path="/problems/acid-base-titration" element={<TitrationPage />} />
          <Route path="/problems/calorimetry-enthalpy" element={<CalorimetryPage />} />
          <Route path="/problems/pfr-reactor-sizing" element={<PfrPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  )
}
