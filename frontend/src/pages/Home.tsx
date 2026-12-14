import { useState, useEffect } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  fetchProjectStats,
  fetchContractStats,
  fetchProjects,
  fetchContracts,
  formatNaira,
  stateName,
  type Project,
  type Contract,
} from '../lib/api'
import { hasMapboxToken } from '../lib/mapbox'
import ProjectMap from '../components/map/ProjectMap'

interface RecordRow {
  key: string
  href: string
  title: string
  subtitle: string
  state_id: number | null
  source: string
  date: string | null
  amount: number | null
}

const SOURCES = [
  { id: 'NOCOPO', label: 'NOCOPO OCDS', desc: 'Federal procurement, 2021 onward' },
  { id: 'World Bank', label: 'World Bank', desc: 'Nigeria project portfolio' },
  { id: 'budget_office', label: 'Budget Office', desc: 'Federal budget datasets' },
  { id: 'tracka', label: 'Tracka', desc: 'Civic project tracking' },
]

export default function HomePage() {
  const [rows, setRows] = useState<RecordRow[]>([])
  const [sourceCounts, setSourceCounts] = useState<Record<string, number>>({})
  const [summary, setSummary] = useState<{ projects: number; contracts: number; total: number | null } | null>(null)
  const [mapProjects, setMapProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const navigate = useNavigate()

  async function load() {
    setLoading(true)
    setFailed(false)

    const [projectsRes, contractsRes, projectStatsRes, contractStatsRes] = await Promise.allSettled([
      fetchProjects({ page: 1, page_size: 12 }),
      fetchContracts({ page: 1, page_size: 12, sort_by: 'amount' }),
      fetchProjectStats(),
      fetchContractStats(),
    ])

    const projects: Project[] = projectsRes.status === 'fulfilled' ? projectsRes.value : []
    const contracts: Contract[] = contractsRes.status === 'fulfilled' ? contractsRes.value : []

    if (projectsRes.status === 'rejected' && contractsRes.status === 'rejected') {
      setFailed(true)
      setRows([])
      setMapProjects([])
      setLoading(false)
      return
    }

    const merged: RecordRow[] = [
      ...contracts.map((c) => ({
        key: `contract-${c.id}`,
        href: `/contracts/${c.id}`,
        title: c.title || 'Untitled contract',
        subtitle: c.supplier || 'Supplier not listed',
        state_id: c.state_id,
        source: c.data_source || 'Public record',
        date: c.award_date,
        amount: c.amount,
      })),
      ...projects.map((p) => ({
        key: `project-${p.id}`,
        href: `/projects/${p.id}`,
        title: p.title || 'Untitled project',
        subtitle: p.mda_name || 'Ministry not listed',
        state_id: p.state_id,
        source: p.source || 'Public record',
        date: p.start_date,
        amount: p.budget_allocated,
      })),
    ]
      .sort((a, b) => (b.amount || 0) - (a.amount || 0))
      .slice(0, 10)

    setRows(merged)
    setMapProjects(projects.filter((p) => p.latitude && p.longitude))

    if (projectStatsRes.status === 'fulfilled') {
      setSummary((prev) => ({
        projects: projectStatsRes.value.total_projects,
        contracts: prev?.contracts ?? 0,
        total: prev?.total ?? null,
      }))
      const counts: Record<string, number> = {}
      for (const s of projectStatsRes.value.source_breakdown || []) counts[s.source] = s.count
      setSourceCounts(counts)
    }
    if (contractStatsRes.status === 'fulfilled') {
      setSummary((prev) => ({
        projects: prev?.projects ?? 0,
        contracts: contractStatsRes.value.total_contracts,
        total: contractStatsRes.value.total_amount,
      }))
    }

    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  function search(e: FormEvent) {
    e.preventDefault()
    const q = query.trim()
    navigate(q ? `/ledger?q=${encodeURIComponent(q)}` : '/ledger')
  }

  const totalLabel = summary
    ? `${summary.projects.toLocaleString()} projects, ${summary.contracts.toLocaleString()} contracts`
    : 'Federal, state and local records'

  return (
    <div className="min-h-screen">
      <section className="max-w-[1200px] mx-auto px-4 pt-12">
        <h1 className="font-masthead text-[34px] leading-[1.15] text-ink-deep max-w-2xl">
          Where Nigeria's money goes
        </h1>
        <p className="text-ink-muted mt-3 max-w-xl">
          Every government project and procurement contract we can verify, in one ledger,
          with the source and location attached to each line.
        </p>

        <form onSubmit={search} role="search" className="mt-6 flex gap-2 max-w-xl">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ministry, contractor, state or keyword"
            aria-label="Search the ledger"
            className="flex-1 h-11 px-3.5 text-[15px] bg-ivory-surface border border-edge rounded-md text-ink-deep placeholder:text-ink-faint focus:outline-none focus:border-forest focus:ring-1 focus:ring-forest/30"
          />
          <button
            type="submit"
            className="h-11 px-5 bg-forest text-white text-[15px] font-medium rounded-md hover:bg-forest/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2"
          >
            Search
          </button>
        </form>

        <p className="text-sm text-ink-faint mt-3">
          {loading ? 'Counting records' : totalLabel}
          {summary?.total ? `, ${formatNaira(summary.total)} in recorded value` : ''}
        </p>
      </section>

      <section className="max-w-[1200px] mx-auto px-4 pt-10">
        <div className="flex items-baseline justify-between gap-4 mb-3">
          <h2 className="font-masthead text-xl text-ink-deep">Recent records</h2>
          <Link to="/ledger" className="text-sm text-forest hover:underline underline-offset-2">
            Open the full ledger
          </Link>
        </div>

        <div className="border border-edge bg-ivory-surface rounded-lg overflow-hidden">
          {loading ? (
            <div className="py-16 text-center text-sm text-ink-muted">Loading records</div>
          ) : failed ? (
            <div className="py-14 px-6 text-center">
              <p className="text-ink-deep font-medium">Records unavailable</p>
              <p className="text-sm text-ink-muted mt-1 max-w-md mx-auto">
                The records API did not respond, so there is nothing to show. This is a
                data service problem, not an empty ledger.
              </p>
              <button
                onClick={load}
                className="mt-4 h-9 px-4 border border-edge rounded-md text-sm text-ink-deep hover:bg-parchment"
              >
                Try again
              </button>
            </div>
          ) : rows.length === 0 ? (
            <div className="py-14 px-6 text-center">
              <p className="text-ink-deep font-medium">No records yet</p>
              <p className="text-sm text-ink-muted mt-1">
                Records appear here once an ingestion run has loaded them.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-edge bg-cream-page">
                    <th className="py-2.5 px-4 font-medium text-ink-muted">Record</th>
                    <th className="py-2.5 px-4 font-medium text-ink-muted w-32">State</th>
                    <th className="py-2.5 px-4 font-medium text-ink-muted w-40">Source</th>
                    <th className="py-2.5 px-4 font-medium text-ink-muted w-28">Date</th>
                    <th className="py-2.5 px-4 font-medium text-ink-muted text-right w-32">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.key}
                      onClick={() => navigate(r.href)}
                      className="border-b border-selection last:border-0 cursor-pointer hover:bg-parchment transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="text-ink-deep truncate max-w-[420px]">{r.title}</div>
                        <div className="text-xs text-ink-faint truncate max-w-[420px]">{r.subtitle}</div>
                      </td>
                      <td className="py-3 px-4 text-ink-muted">{stateName(r.state_id)}</td>
                      <td className="py-3 px-4 text-ink-muted">{r.source}</td>
                      <td className="py-3 px-4 text-ink-muted whitespace-nowrap">
                        {r.date ? r.date.slice(0, 10) : 'Not dated'}
                      </td>
                      <td className="py-3 px-4 text-right text-ink-deep tabular-nums whitespace-nowrap">
                        {r.amount ? formatNaira(r.amount) : 'Not stated'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <section className="max-w-[1200px] mx-auto px-4 pt-10">
        <h2 className="font-masthead text-xl text-ink-deep mb-3">Data sources</h2>
        <ul className="border-t border-edge">
          {SOURCES.map((s) => (
            <li key={s.id} className="border-b border-edge py-3.5 flex items-baseline justify-between gap-4">
              <div>
                <Link
                  to={s.id === 'NOCOPO' ? '/contracts' : `/ledger?source=${encodeURIComponent(s.id)}`}
                  className="text-ink-deep font-medium hover:text-forest hover:underline underline-offset-2"
                >
                  {s.label}
                </Link>
                <p className="text-sm text-ink-muted mt-0.5">{s.desc}</p>
              </div>
              <span className="text-sm text-ink-muted tabular-nums whitespace-nowrap">
                {sourceCounts[s.id] != null
                  ? `${sourceCounts[s.id].toLocaleString()} records`
                  : 'count unavailable'}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {hasMapboxToken && mapProjects.length > 0 && (
        <section className="max-w-[1200px] mx-auto px-4 pt-10 pb-14">
          <h2 className="font-masthead text-xl text-ink-deep mb-3">Projects with a location</h2>
          <div className="border border-edge rounded-lg overflow-hidden bg-surface-low" style={{ height: '360px' }}>
            <ProjectMap projects={mapProjects} />
          </div>
        </section>
      )}

      <div className="pb-14" />
    </div>
  )
}
