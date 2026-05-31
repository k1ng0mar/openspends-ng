import { useState, useEffect } from 'react'
import { fetchProjects, fetchContractStats, formatNaira, type Project, type ContractStats } from '../lib/api'
import ProjectMap from '../components/map/ProjectMap'

export default function HomePage() {
  const [projects, setProjects] = useState<Project[]>([])
  const [contractStats, setContractStats] = useState<ContractStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadData() {
      try {
        const [projData, cStats] = await Promise.all([
          fetchProjects({ page_size: 100 }),
          fetchContractStats(),
        ])
        setProjects(projData)
        setContractStats(cStats)
      } catch (err) {
        console.error('Failed to load home data:', err)
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [])

  const totalBudget = projects.reduce((acc, p) => acc + (p.budget_allocated || 0), 0)
  const totalSpent = projects.reduce((acc, p) => acc + (p.spent || 0), 0)
  const projectCount = projects.length
  const contractCount = contractStats?.total_contracts || 0
  const contractTotal = contractStats?.total_amount || 0
  const overUtilized = projects.filter(p => (p.spent || 0) > (p.budget_allocated || 0) * 1.1).length
  const variance = totalBudget > 0 ? ((totalSpent - totalBudget) / totalBudget * 100).toFixed(1) : '0.0'

  return (
    <div className="min-h-screen">
      {/* === MASTHEAD SECTION === */}
      <section className="border-b-[3px] border-ink-deep bg-ink-deep py-8">
        <div className="max-w-[1200px] mx-auto px-4">
          <h1 className="font-masthead text-3xl text-ivory-surface">
            Nigeria Budget Transparency Dashboard
          </h1>
          <p className="text-ink-faint mt-2 max-w-2xl">
            Federal, state, and local government spending tracked by ministry,
            project, and geolocation. Sourced from public records.
          </p>
        </div>
      </section>

      {/* === STAT GRID === */}
      <section className="border-b-[1px] border-ink-deep bg-cream-page">
        <div className="max-w-[1200px] mx-auto px-4 py-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-0 divide-x divide-y md:divide-y-0 divide-ink-deep">
            {/* Projects Tracked */}
            <div className="p-6 bg-ivory-surface">
              <div className="text-label-caps text-ink-muted mb-2">
                Projects Tracked
              </div>
              <div className="text-data-lg text-ink-deep">
                {loading ? '---' : projectCount.toLocaleString()}
              </div>
              <div className="text-data-sm text-ink-faint mt-1">
                Across federal and state
              </div>
            </div>

            {/* Contracts */}
            <div className="p-6 bg-ivory-surface">
              <div className="text-label-caps text-ink-muted mb-2">
                Procurement Contracts
              </div>
              <div className="text-data-lg text-ink-deep">
                {loading ? '---' : contractCount.toLocaleString()}
              </div>
              <div className="text-data-sm text-ink-faint mt-1">
                value: {formatNaira(contractTotal)}
              </div>
            </div>

            {/* Total Allocated */}
            <div className="p-6 bg-ivory-surface">
              <div className="text-label-caps text-ink-muted mb-2">
                Budget Allocated
              </div>
              <div className="text-data-lg text-ink-deep">
                {loading ? '---' : formatNaira(totalBudget)}
              </div>
              <div className="text-data-sm text-ink-faint mt-1">
                Across all tracked projects
              </div>
            </div>

            {/* Over-Utilized */}
            <div className="p-6 bg-ivory-surface">
              <div className="text-label-caps text-ink-muted mb-2">
                Over-Utilized
              </div>
              <div className="text-data-lg text-oxblood">
                {loading ? '---' : overUtilized}
              </div>
              <div className="text-data-sm text-ink-faint mt-1">
                Budget variance alerts
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* === SOURCES SECTION === */}
      <section className="border-b-[1px] border-ink-deep bg-cream-page">
        <div className="max-w-[1200px] mx-auto px-4 py-6">
          <h2 className="font-masthead text-xl text-ink-deep mb-4">Data Sources</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="border border-ink-deep p-4">
              <div className="font-mono text-xs text-ink-muted mb-1">NOCOPO OCDS</div>
              <div className="font-mono text-2xl text-ink-deep">17,620</div>
              <div className="text-data-sm text-ink-faint">Federal procurement contracts</div>
            </div>
            <div className="border border-ink-deep p-4">
              <div className="font-mono text-xs text-ink-muted mb-1">World Bank</div>
              <div className="font-mono text-2xl text-ink-deep">268</div>
              <div className="text-data-sm text-ink-faint">Nigeria project portfolio</div>
            </div>
            <div className="border border-ink-deep p-4">
              <div className="font-mono text-xs text-ink-muted mb-1">openstates.ng</div>
              <div className="font-mono text-2xl text-ink-deep">557</div>
              <div className="text-data-sm text-ink-faint">State budget datasets</div>
            </div>
            <div className="border border-ink-deep p-4">
              <div className="font-mono text-xs text-ink-muted mb-1">IATI</div>
              <div className="font-mono text-2xl text-ink-deep">50</div>
              <div className="text-data-sm text-ink-faint">Development aid activities</div>
            </div>
          </div>
        </div>
      </section>

      {/* === MAP SECTION === */}
      <section className="border-b-[1px] border-ink-deep">
        <div className="max-w-[1200px] mx-auto px-4 py-6">
          <h2 className="font-masthead text-xl text-ink-deep mb-4">Spatial Ledger</h2>
          <div className="aspect-[2/1] bg-ink-faint/10">
            <ProjectMap compact />
          </div>
          <p className="text-data-sm text-ink-faint mt-2">
            Map shows projects with geolocation data. Not all records include coordinates.
          </p>
        </div>
      </section>
    </div>
  )
}
