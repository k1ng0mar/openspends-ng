import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { fetchContracts, fetchContractStats, type Contract, type ContractStats, formatNaira, stateName } from '../lib/api'

export default function ContractsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [contracts, setContracts] = useState<Contract[]>([])
  const [stats, setStats] = useState<ContractStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [sourceFilter, setSourceFilter] = useState<string>(searchParams.get('source') || '')
  const [sortBy, setSortBy] = useState('amount')
  const pageSize = 20

  useEffect(() => {
    async function load() {
      setLoading(true)
      try {
        const [contractData, statsData] = await Promise.all([
          fetchContracts({ page, page_size: pageSize, data_source: sourceFilter || undefined, sort_by: sortBy }),
          fetchContractStats(),
        ])
        setContracts(contractData)
        setStats(statsData)
      } catch (err) {
        console.error('Failed to load contracts:', err)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [page, sourceFilter, sortBy])

  return (
    <div className="min-h-screen">
      {/* Header */}
      <section className="border-b border-edge bg-ivory-surface py-6">
        <div className="max-w-[1200px] mx-auto px-4">
          <h1 className="font-masthead text-3xl text-ink-deep">
            Procurement contracts
          </h1>
          <p className="text-ink-muted mt-2">
            {stats ? `${stats.total_contracts.toLocaleString()} contracts from NOCOPO OCDS ` : ''}
            {stats?.total_amount ? `\u00B7 ${formatNaira(stats.total_amount)} total` : ''}
          </p>
        </div>
      </section>

      {/* Stats summary */}
      {stats && (
        <section className="border-b border-edge">
          <div className="max-w-[1200px] mx-auto px-4 py-3 flex flex-wrap gap-x-8 gap-y-1 text-sm text-ink-muted">
            <span>
              Total value{' '}
              <span className="text-ink-deep tabular-nums font-medium">{formatNaira(stats.total_amount || 0)}</span>
            </span>
            <span>
              Average{' '}
              <span className="text-ink-deep tabular-nums font-medium">{formatNaira(stats.avg_amount || 0)}</span>
            </span>
            <span>
              Largest{' '}
              <span className="text-ink-deep tabular-nums font-medium">{formatNaira(stats.max_amount || 0)}</span>
            </span>
          </div>
        </section>
      )}

      {/* Source breakdown */}
      {stats && stats.source_breakdown.length > 0 && (
        <section className="border-b border-edge bg-parchment">
          <div className="max-w-[1200px] mx-auto px-4 flex gap-1 items-center overflow-x-auto">
            <button
              onClick={() => { setSourceFilter(''); setPage(1); setSearchParams({}) }}
              className={`px-3 py-2.5 text-sm border-b-2 -mb-px whitespace-nowrap transition-colors ${
                !sourceFilter
                  ? 'text-ink-deep font-semibold border-forest'
                  : 'text-ink-muted border-transparent hover:text-ink-deep'
              }`}
            >
              All sources
            </button>
            {stats.source_breakdown.map(s => (
              <button
                key={s.source}
                onClick={() => { setSourceFilter(s.source); setPage(1); setSearchParams({ source: s.source }) }}
                className={`px-3 py-2.5 text-sm border-b-2 -mb-px whitespace-nowrap transition-colors ${
                  sourceFilter === s.source
                    ? 'text-ink-deep font-semibold border-forest'
                    : 'text-ink-muted border-transparent hover:text-ink-deep'
                }`}
              >
                {s.source} <span className="text-ink-faint tabular-nums">{s.count.toLocaleString()}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Table */}
      <section className="max-w-[1200px] mx-auto px-4 py-6">
        <div className="overflow-x-auto">
          <table className="w-full text-left font-body">
            <thead>
              <tr className="border-b border-edge text-label-caps text-ink-muted">
                <th className="py-2 pr-4">Title</th>
                <th className="py-2 pr-4 text-right cursor-pointer" onClick={() => setSortBy(sortBy === 'amount' ? 'title' : 'amount')}>
                  Amount {sortBy === 'amount' ? '\u25BC' : ''}
                </th>
                <th className="py-2 pr-4">Supplier</th>
                <th className="py-2 pr-4">State</th>
                <th className="py-2 pr-4">Method</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">Date</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="py-8 text-center text-ink-muted">Loading...</td></tr>
              ) : contracts.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-ink-muted">No contracts found</td></tr>
              ) : (
                contracts.map(c => (
                  <tr key={c.id} className="border-b border-ink-mid/20 hover:bg-parchment">
                    <td className="py-3 pr-4 max-w-[350px]">
                      <div className="font-body text-sm text-ink-deep truncate">{c.title || '-'}</div>
                      <div className="font-mono text-xs text-ink-faint">{c.ocid?.slice(-16) || ''}</div>
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-sm text-ink-deep whitespace-nowrap">
                      {c.amount ? formatNaira(c.amount) : '-'}
                    </td>
                    <td className="py-3 pr-4 text-sm text-ink-deep max-w-[200px] truncate">{c.supplier || '-'}</td>
                    <td className="py-3 pr-4 font-mono text-xs text-ink-mid">{stateName(c.state_id)}</td>
                    <td className="py-3 pr-4 font-mono text-xs text-ink-mid">{(c.procurement_method || '-').slice(0, 20)}</td>
                    <td className="py-3 pr-4">
                      <span className={`font-mono text-xs px-1.5 py-0.5 ${
                        c.status === 'active' || c.status === 'awarded' ? 'text-forest bg-forest/10' :
                        c.status === 'complete' || c.status === 'completed' ? 'text-ink-muted bg-ink-mid/10' :
                        'text-ink-faint bg-ink-faint/10'
                      }`}>
                        {c.status || '-'}
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-ink-faint whitespace-nowrap">
                      {c.award_date ? c.award_date.slice(0, 10) : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {stats && (
          <div className="mt-6 flex justify-between items-center text-sm text-ink-mid">
            <span>Page {page} of {Math.ceil(stats.total_contracts / pageSize)}</span>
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
                disabled={page >= Math.ceil((stats?.total_contracts || 0) / pageSize)}
                className="px-3 py-1 border border-ink-mid disabled:opacity-30 font-mono text-xs"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
