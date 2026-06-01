import { useState, useEffect, useMemo } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import {
  fetchContracts, fetchContractStats,
  fetchProjects,
  formatNaira, stateName, type Contract, type ContractStats,
} from '../lib/api'

/* ------------------------------------------------------------------ */
/*  Unified row type                                                   */
/* ------------------------------------------------------------------ */
interface LedgerRow {
  id: number
  type: 'project' | 'contract'
  title: string
  amount: number | null
  source: string
  state_id: number | null
  status: string
  date: string | null
  subtitle: string
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */
export default function LedgerPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const urlSource = searchParams.get('source') || ''
  const urlType = searchParams.get('type') || ''

  const [contracts, setContracts] = useState<Contract[]>([])
  const [projects, setProjects] = useState<any[]>([])
  const [contractStats, setContractStats] = useState<ContractStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeSource, setActiveSource] = useState(urlSource)
  const [activeType, setActiveType] = useState<'all' | 'project' | 'contract'>(
    urlType === 'project' || urlType === 'contract' ? urlType : 'all'
  )
  const [page, setPage] = useState(1)
  const pageSize = 25

  /* Sync URL -> state */
  useEffect(() => {
    setActiveSource(urlSource)
    if (urlType === 'project' || urlType === 'contract') setActiveType(urlType)
  }, [urlSource, urlType])

  /* Fetch data */
  useEffect(() => {
    async function load() {
      setLoading(true)
      try {
        // For project-only sources, skip fetching contracts to avoid empty results
        const projectOnlySources = ['World Bank', 'budget_office', 'tracka']
        const isProjectOnly = activeSource && projectOnlySources.includes(activeSource)

        const [cData, pData, csData] = await Promise.all([
          isProjectOnly
            ? Promise.resolve([])
            : fetchContracts({ page, page_size: pageSize, data_source: activeSource === 'NOCOPO' ? 'NOCOPO' : undefined }),
          fetchProjects({ page, page_size: pageSize, source: activeSource || undefined }),
          fetchContractStats(),
        ])
        setContracts(cData)
        setProjects(pData)
        setContractStats(csData)
      } catch (err) {
        console.error('Ledger load failed:', err)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [page, activeSource, activeType])

  /* Build source tabs dynamically from actual data */
  const sourceTabs = useMemo(() => {
    const tabs: { id: string; label: string }[] = [{ id: '', label: 'All' }]

    // Sources from contract stats
    if (contractStats) {
      for (const s of contractStats.source_breakdown) {
        if (!tabs.find(t => t.id === s.source)) {
          tabs.push({ id: s.source, label: s.source })
        }
      }
    }

    // Known project-only sources
    const knownProjectSources = ['World Bank', 'budget_office', 'tracka']
    for (const s of knownProjectSources) {
      if (!tabs.find(t => t.id === s)) {
        tabs.push({ id: s, label: s })
      }
    }

    return tabs
  }, [contractStats])

  /* Normalise into unified rows */
  const rows: LedgerRow[] = useMemo(() => {
    const result: LedgerRow[] = []

    const projectOnlySources = ['World Bank', 'budget_office', 'tracka']

    if (activeType === 'all' || activeType === 'project') {
      for (const p of projects) {
        if (activeSource && p.source !== activeSource) continue
        result.push({
          id: p.id,
          type: 'project',
          title: p.title || 'Untitled Project',
          amount: p.budget_allocated,
          source: p.source || '-',
          state_id: p.state_id,
          status: p.status,
          date: p.start_date,
          subtitle: p.mda_name || '',
        })
      }
    }

    if (activeType === 'all' || activeType === 'contract') {
      // Skip contracts if source is project-only
      if (!activeSource || !projectOnlySources.includes(activeSource)) {
        for (const c of contracts) {
          result.push({
            id: c.id,
            type: 'contract',
            title: c.title || 'Untitled Contract',
            amount: c.amount,
            source: c.data_source || '-',
            state_id: c.state_id,
            status: c.status || '',
            date: c.award_date,
            subtitle: c.supplier || '',
          })
        }
      }
    }

    // Sort: highest amount first
    result.sort((a, b) => (b.amount || 0) - (a.amount || 0))
    return result
  }, [projects, contracts, activeSource, activeType])

  /* Handle source tab click */
  const handleSourceClick = (sourceId: string) => {
    setActiveSource(sourceId)
    setPage(1)
    const params: Record<string, string> = {}
    if (sourceId) params.source = sourceId
    if (activeType !== 'all') params.type = activeType
    setSearchParams(params)
  }

  /* Handle type tab click */
  const handleTypeClick = (t: 'all' | 'project' | 'contract') => {
    setActiveType(t)
    setPage(1)
    const params: Record<string, string> = {}
    if (activeSource) params.source = activeSource
    if (t !== 'all') params.type = t
    setSearchParams(params)
  }

  return (
    <div className="min-h-screen">
      {/* Header */}
      <section className="border-b-[3px] border-ink-deep bg-ink-deep py-6">
        <div className="max-w-[1200px] mx-auto px-4">
          <h1 className="font-masthead text-3xl text-ivory-surface">
            Public Ledger
          </h1>
          <p className="text-ink-faint mt-2">
            Unified view of all tracked government projects and procurement contracts
          </p>
        </div>
      </section>

      {/* Type tabs */}
      <section className="border-b-[1px] border-ink-deep bg-parchment">
        <div className="max-w-[1200px] mx-auto px-4 py-2 flex gap-2 items-center">
          <span className="text-label-caps text-ink-muted mr-2">Record Type:</span>
          {(['all', 'project', 'contract'] as const).map(t => (
            <button
              key={t}
              onClick={() => handleTypeClick(t)}
              className={`px-3 py-1 font-mono text-xs border ${
                activeType === t
                  ? 'bg-ink-deep text-ivory-surface border-ink-deep'
                  : 'border-ink-mid text-ink-mid'
              }`}
            >
              {t === 'all' ? 'ALL' : t === 'project' ? 'PROJECTS' : 'CONTRACTS'}
            </button>
          ))}
        </div>
      </section>

      {/* Source tabs */}
      <section className="border-b-[1px] border-ink-deep bg-cream-page">
        <div className="max-w-[1200px] mx-auto px-4 py-2 flex gap-2 items-center overflow-x-auto">
          <span className="text-label-caps text-ink-muted mr-2">Source:</span>
          {sourceTabs.map(s => (
            <button
              key={s.id}
              onClick={() => handleSourceClick(s.id)}
              className={`px-3 py-1 font-mono text-xs border shrink-0 ${
                activeSource === s.id
                  ? 'bg-ink-deep text-ivory-surface border-ink-deep'
                  : 'border-ink-mid text-ink-mid'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </section>

      {/* Table */}
      <section className="max-w-[1200px] mx-auto px-4 py-6">
        {loading ? (
          <div className="text-center py-16 text-ink-muted">Loading ledger data...</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16 border border-ink-deep bg-ivory-surface">
            <div className="text-data-sm text-ink-muted">
              {activeSource
                ? `No records found for source "${activeSource}" on this page. Try a different source or type filter.`
                : 'No records found'}
            </div>
          </div>
        ) : (
          <>
            <div className="text-data-sm text-ink-muted mb-4">
              Showing {rows.length} record{rows.length !== 1 ? 's' : ''}
              {activeSource ? ` from ${activeSource}` : ''}
              {activeType !== 'all' ? ` (${activeType}s)` : ''}
            </div>

            <div className="border border-ink-deep bg-ivory-surface overflow-x-auto">
              <table className="w-full text-left text-data-sm">
                <thead>
                  <tr className="border-b-[3px] border-ink-deep bg-cream-page">
                    <th className="py-3 px-4 text-label-caps text-ink-deep font-normal w-16">Type</th>
                    <th className="py-3 px-4 text-label-caps text-ink-deep font-normal">Title</th>
                    <th className="py-3 px-4 text-label-caps text-ink-deep font-normal text-right w-28">Amount</th>
                    <th className="py-3 px-4 text-label-caps text-ink-deep font-normal w-24">Source</th>
                    <th className="py-3 px-4 text-label-caps text-ink-deep font-normal w-22">State</th>
                    <th className="py-3 px-4 text-label-caps text-ink-deep font-normal w-20">Status</th>
                    <th className="py-3 px-4 text-label-caps text-ink-deep font-normal w-22">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr
                      key={`${r.type}-${r.id}`}
                      onClick={() => navigate(`/${r.type === 'project' ? 'projects' : 'contracts'}/${r.id}`)}
                      className={`border-b border-selection cursor-pointer transition-colors ${
                        i % 2 === 0 ? '' : 'bg-cream-page/50'
                      } hover:bg-parchment`}
                    >
                      {/* Type badge */}
                      <td className="py-3 px-4">
                        <span
                          className={`font-mono text-xs px-1.5 py-0.5 ${
                            r.type === 'project'
                              ? 'text-ink-deep bg-ink-mid/10'
                              : 'text-oxblood bg-oxblood/10'
                          }`}
                        >
                          {r.type === 'project' ? 'PROJ' : 'CONT'}
                        </span>
                      </td>

                      {/* Title */}
                      <td className="py-3 px-4 max-w-[350px]">
                        <div className="text-sm text-ink-deep truncate">{r.title}</div>
                        {r.subtitle && (
                          <div className="font-mono text-xs text-ink-faint truncate">{r.subtitle}</div>
                        )}
                      </td>

                      {/* Amount */}
                      <td className="py-3 px-4 text-right font-mono text-sm text-ink-deep whitespace-nowrap">
                        {r.amount ? formatNaira(r.amount) : '-'}
                      </td>

                      {/* Source */}
                      <td className="py-3 px-4 font-mono text-xs text-ink-mid">{r.source}</td>

                      {/* State */}
                      <td className="py-3 px-4 font-mono text-xs text-ink-mid">
                        {stateName(r.state_id)}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4">
                        <span
                          className={`font-mono text-xs px-1.5 py-0.5 ${
                            r.type === 'contract' &&
                            (r.status === 'active' || r.status === 'awarded')
                              ? 'text-forest bg-forest/10'
                              : r.status === 'completed' || r.status === 'complete'
                              ? 'text-ink-muted bg-ink-mid/10'
                              : 'text-ink-faint bg-ink-faint/10'
                          }`}
                        >
                          {r.status || '-'}
                        </span>
                      </td>

                      {/* Date */}
                      <td className="py-3 px-4 font-mono text-xs text-ink-faint whitespace-nowrap">
                        {r.date ? r.date.slice(0, 10) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="mt-6 flex justify-between items-center text-sm text-ink-mid">
              <span>Page {page}</span>
              <div className="flex gap-2">
                <button
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="px-3 py-1 border border-ink-mid disabled:opacity-30 font-mono text-xs"
                >
                  Previous
                </button>
                <button
                  onClick={() => setPage(p => p + 1)}
                  className="px-3 py-1 border border-ink-mid font-mono text-xs"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
