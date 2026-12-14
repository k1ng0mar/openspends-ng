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
  const geolocated = mapProjects.filter((p: any) => p.latitude && p.longitude).length

  return (
    <div className="min-h-screen">
      {/* === HERO: what this is, the money, the source === */}
      <section className="bg-ink-deep py-10">
        <div className="max-w-[1200px] mx-auto px-4 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-xl">
            <h1 className="font-masthead text-4xl text-ivory-surface">
              Where Nigeria&rsquo;s money goes.
            </h1>
            <p className="text-ink-faint mt-3 max-w-lg">
              Federal, state, and local government spending tracked by ministry,
              project, and location. Built from public records.
            </p>
          </div>
          <div className="text-right">
            <div className="text-label-caps text-ink-faint">Total allocated</div>
            <div className="font-mono text-5xl font-bold text-forest tabular-nums mt-1">
              {loading ? '...' : formatNaira(contractTotal)}
            </div>
            <div className="text-data-sm text-ink-faint mt-2">
              {loading ? '...' : `across ${projectCount.toLocaleString()} projects and ${contractCount.toLocaleString()} contracts`}
            </div>
          </div>
        </div>
      </section>

      {/* === STAT GRID (all numbers link to their source) === */}
      <section className="max-w-[1200px] mx-auto px-4 py-10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Link to="/ledger?type=project" className="p-5 bg-ivory-surface border border-edge rounded-lg block hover:bg-parchment transition-colors">
            <div className="text-label-caps text-ink-muted mb-2">Projects tracked</div>
            <div className="text-data-lg text-ink-deep">
              {loading ? '...' : projectCount.toLocaleString()}
            </div>
            <div className="text-data-sm text-ink-faint mt-1">Federal and state</div>
          </Link>

          <Link to="/contracts" className="p-5 bg-ivory-surface border border-edge rounded-lg block hover:bg-parchment transition-colors">
            <div className="text-label-caps text-ink-muted mb-2">Procurement contracts</div>
            <div className="text-data-lg text-ink-deep">
              {loading ? '...' : contractCount.toLocaleString()}
            </div>
            <div className="text-data-sm text-ink-faint mt-1">Value: {formatNaira(contractTotal)}</div>
          </Link>

          <Link to="/ledger" className="p-5 bg-ivory-surface border border-edge rounded-lg block hover:bg-parchment transition-colors">
            <div className="text-label-caps text-ink-muted mb-2">Total allocated</div>
            <div className="text-data-lg text-forest">
              {loading ? '...' : formatNaira(contractTotal)}
            </div>
            <div className="text-data-sm text-ink-faint mt-1">From all tracked records</div>
          </Link>

          <Link to="/ledger" className="p-5 bg-ivory-surface border border-edge rounded-lg block hover:bg-parchment transition-colors">
            <div className="text-label-caps text-ink-muted mb-2">Data sources</div>
            <div className="text-data-lg text-ink-deep">
              {loading ? '...' : sourceBreakdown.length}
            </div>
            <div className="text-data-sm text-ink-faint mt-1">Active procurement sources</div>
          </Link>
        </div>
      </section>

      {/* === SOURCES === */}
      <section className="max-w-[1200px] mx-auto px-4 pb-10">
        <h2 className="font-masthead text-2xl text-ink-deep mb-4">Data sources</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {sourceBreakdown.length > 0 ? (
            sourceBreakdown.map((s) => (
              <Link
                key={s.source}
                to={s.source === 'NOCOPO' ? '/contracts?source=NOCOPO' : `/ledger?source=${encodeURIComponent(s.source)}`}
                className="border border-edge bg-ivory-surface rounded-lg p-4 block hover:bg-parchment transition-colors"
              >
                <div className="text-label-caps text-ink-muted mb-1">
                  {sourceLabel(s.source)}
                </div>
                <div className="font-mono text-3xl font-bold text-ink-deep tabular-nums">
                  {s.count.toLocaleString()}
                </div>
                <div className="text-data-sm text-ink-faint mt-1">
                  {sourceDesc(s.source)}
                </div>
              </Link>
            ))
          ) : (
            loading ? (
              <div className="col-span-4 text-ink-muted text-sm py-8 text-center">
                Loading source data
              </div>
            ) : (
              <div className="col-span-4 text-ink-muted text-sm py-8 text-center">
                No source data available
              </div>
            )
          )}
        </div>
      </section>

      {/* === MAP PREVIEW === */}
      <section className="max-w-[1200px] mx-auto px-4 pb-12">
        <h2 className="font-masthead text-2xl text-ink-deep mb-4">Project map</h2>
        <div className="border border-edge rounded-lg overflow-hidden relative bg-surface-low" style={{ height: '400px' }}>
          <ProjectMap projects={mapProjects} />
        </div>
        <p className="text-data-sm text-ink-faint mt-2">
          {mapLoading ? 'Loading map' : `${geolocated} projects with geolocation data`}
        </p>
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
    case 'World Bank': return 'World Bank project portfolio in Nigeria'
    case 'budget_office': return 'Federal budget datasets'
    case 'tracka': return 'Civic project tracking'
    default: return 'Public records'
  }
}
