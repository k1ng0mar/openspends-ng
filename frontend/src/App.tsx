import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Header from './components/layout/Header'
import Footer from './components/layout/Footer'
import HomePage from './pages/Home'
import MdaDetailPage from './pages/MdaDetail'
import ProjectListPage from './pages/ProjectList'
import AnalyticsPage from './pages/Analytics'
import MapPage from './pages/Map'
import ContractsPage from './pages/Contracts'
import LedgerPage from './pages/Ledger'
import ContractDetailPage from './pages/ContractDetail'
import ProjectDetailPage from './pages/ProjectDetail'

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-cream-page text-ink-body flex flex-col font-body">
        <Header />
        <main className="flex-1 relative">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/mdas/:id" element={<MdaDetailPage />} />
            <Route path="/projects" element={<ProjectListPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/map" element={<MapPage />} />
            <Route path="/contracts" element={<ContractsPage />} />
            <Route path="/contracts/:id" element={<ContractDetailPage />} />
            <Route path="/projects/:id" element={<ProjectDetailPage />} />
            <Route path="/ledger" element={<LedgerPage />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </BrowserRouter>
  )
}
