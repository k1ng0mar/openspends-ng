import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { fetchProjectStats, fetchContractStats, fetchProjects, formatNaira, type ProjectStats, type ContractStats } from '../lib/api'
import ProjectMap from '../components/map/ProjectMap'

export default function HomePage() {
  const [projectStats, setProjectStats] = useState<ProjectStats | null>(null)
  const [contractStats, setContractStats] = useState<ContractStats | null>(null)
  const [mapProjects, setMapProjects] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [mapLoading, setMapLoading] = useState(true)

  useEffect(() => {
    async function loadData() {
      try {
        const [pStats, cStats] = await Promise.all([
          fetchProjectStats(),
          fetchContractStats(),
        ])
        setProjectStats(pStats)
        setContractStats(cStats)
      } catch (err) {
        console.error('Failed to load home data:', err)
      } finally {
        setLoading(false)
      }
    }
    loadData()

    // Also load geolocated projects for the mini map
    async function loadMapData() {
      try {
        const data = await fetchProjects({ has_location: true, page_size: 100 })
        setMapProjects(data || [])
      } catch (err) {
        console.error('Failed to load map data:', err)
      } finally {
        setMapLoading(false)
      }
    }
    loadMapData()
  }, [])

  const projectCount = projectStats?.total_projects || 0
  const contractCount = contractStats?.total_contracts || 0
  const contractTotal = contractStats?.total_amount || 0
  const sourceBreakdown = projectStats?.source_breakdown || []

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

      {/* === STAT GRID (all numbers clickable to source) === */}
      <section className="border-b-[1px] border-ink-deep bg-cream-page">
        <div className="max-w-[1200px] mx-auto px-4 py-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-0 divide-x divide-y md:divide-y-0 divide-ink-deep">
            {/* Projects Tracked -> /ledger?type=project */}
            <Link to="/ledger?type=project" className="p-6 bg-ivory-surface block hover:bg-parchment transition-colors">
              <div className="text-label-caps text-ink-muted mb-2">
                Projects Tracked
              </div>
              <div className="text-data-lg text-ink-deep">
                {loading ? '---' : projectCount.toLocaleString()}
              </div>
              <div className="text-data-sm text-ink-faint mt-1">
                Across federal and state
              </div>
            </Link>

            {/* Procurement Contracts -> /contracts */}
            <Link to="/contracts" className="p-6 bg-ivory-surface block hover:bg-parchment transition-colors">
              <div className="text-label-caps text-ink-muted mb-2">
                Procurement Contracts
              </div>
              <div className="text-data-lg text-ink-deep">
                {loading ? '---' : contractCount.toLocaleString()}
              </div>
              <div className="text-data-sm text-ink-faint mt-1">
                Value: {formatNaira(contractTotal)}
              </div>
            </Link>

            {/* Total Value -> /ledger */}
            <Link to="/ledger" className="p-6 bg-ivory-surface block hover:bg-parchment transition-colors">
              <div className="text-label-caps text-ink-muted mb-2">
                Total Allocated
              </div>
              <div className="text-data-lg text-ink-deep">
                {loading ? '---' : formatNaira(contractTotal)}
              </div>
              <div className="text-data-sm text-ink-faint mt-1">
                From all tracked records
              </div>
            </Link>

            {/* Data Sources -> /ledger */}
            <Link to="/ledger" className="p-6 bg-ivory-surface block hover:bg-parchment transition-colors">
              <div className="text-label-caps text-ink-muted mb-2">
                Data Sources
              </div>
              <div className="text-data-lg text-ink-deep">
                {loading ? '---' : sourceBreakdown.length}
              </div>
              <div className="text-data-sm text-ink-faint mt-1">
                Active procurement sources
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* === SOURCES SECTION === */}
      <section className="border-b-[1px] border-ink-deep bg-cream-page">
        <div className="max-w-[1200px] mx-auto px-4 py-6">
          <h2 className="font-masthead text-xl text-ink-deep mb-4">Data Sources</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {sourceBreakdown.length > 0 ? (
              sourceBreakdown.map((s) => (
                <Link
                  key={s.source}
                  to={s.source === 'NOCOPO' ? '/contracts?source=NOCOPO' : `/ledger?source=${encodeURIComponent(s.source)}`}
                  className="border border-ink-deep p-4 block hover:bg-parchment transition-colors"
                >
                  <div className="font-mono text-xs text-ink-muted mb-1">
                    {sourceLabel(s.source)}
                  </div>
                  <div className="font-mono text-2xl text-ink-deep">
                    {s.count.toLocaleString()}
                  </div>
                  <div className="text-data-sm text-ink-faint">
                    {sourceDesc(s.source)}
                  </div>
                </Link>
              ))
            ) : (
              loading ? (
                <div className="col-span-4 text-ink-muted font-mono text-sm">
                  Loading source data...
                </div>
              ) : (
                <div className="col-span-4 text-ink-muted font-mono text-sm">
                  No source data available
                </div>
              )
            )}
          </div>
        </div>
      </section>

      {/* === MAP PREVIEW === */}
      <section className="border-b-[1px] border-ink-deep">
        <div className="max-w-[1200px] mx-auto px-4 py-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="font-masthead text-xl text-ink-deep">Project Map</h2>
            <Link to="/map" className="text-nav-label text-ink-muted hover:text-ink-deep underline underline-offset-2">
              VIEW FULL MAP
            </Link>
          </div>
          <div className="aspect-[2/1] border border-ink-deep relative">
            <ProjectMap projects={mapProjects} height="100%" />
          </div>
          <p className="text-data-sm text-ink-faint mt-2">
            {mapLoading ? 'Loading...' : `${mapProjects.filter((p: any) => p.latitude && p.longitude).length} projects with geolocation data`}
          </p>
        </div>
      </section>
    </div>
  )
}

function sourceLabel(source: string): string {
  switch (source) {
    case 'NOCOPO': return 'NOCOPO OCDS'
    case 'World Bank': return 'World Bank'
    case 'budget_office': return 'Budget Office'
    case 'tracka': return 'Tracka'
    default: return source
  }
}

function sourceDesc(source: string): string {
  switch (source) {
    case 'NOCOPO': return 'Federal procurement contracts'
    case 'World Bank': return 'Nigeria project portfolio'
    case 'budget_office': return 'Federal budget datasets'
    case 'tracka': return 'Civic project tracking'
    default: return 'Public records'
  }
}
