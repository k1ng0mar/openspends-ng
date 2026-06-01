import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { fetchContract, formatNaira, stateName, sourceUrl, type Contract } from '../lib/api'

export default function ContractDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [contract, setContract] = useState<Contract | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    setLoading(true)
    fetchContract(Number(id))
      .then(setContract)
      .catch((err) => setError(err?.response?.data?.detail || 'Contract not found'))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) {
    return (
      <div className="min-h-screen">
        <section className="border-b-[3px] border-ink-deep bg-ink-deep py-6">
          <div className="max-w-[800px] mx-auto px-4">
            <div className="text-ink-faint mt-2">Loading contract record...</div>
          </div>
        </section>
      </div>
    )
  }

  if (error || !contract) {
    return (
      <div className="min-h-screen">
        <section className="border-b-[3px] border-ink-deep bg-ink-deep py-6">
          <div className="max-w-[800px] mx-auto px-4">
            <h1 className="font-masthead text-3xl text-ivory-surface">Contract Not Found</h1>
            <p className="text-ink-faint mt-2">{error || 'No contract found with that ID'}</p>
            <Link to="/contracts" className="text-ink-faint underline mt-4 inline-block">&larr; Back to contracts</Link>
          </div>
        </section>
      </div>
    )
  }

  const srcUrl = sourceUrl(contract.data_source || '', contract.source_hash)
  const rows: [string, string | number | null][] = [
    ['Contract ID', contract.id],
    ['OCID', contract.ocid],
    ['Title', contract.title],
    ['Amount', contract.amount ? formatNaira(contract.amount) : '-'],
    ['Supplier', contract.supplier],
    ['State', stateName(contract.state_id)],
    ['Location', contract.location],
    ['Procurement Method', contract.procurement_method],
    ['Status', contract.status],
    ['Award Date', contract.award_date ? contract.award_date.slice(0, 10) : '-'],
    ['Data Source', contract.data_source],
  ]

  return (
    <div className="min-h-screen">
      {/* Header */}
      <section className="border-b-[3px] border-ink-deep bg-ink-deep py-6">
        <div className="max-w-[800px] mx-auto px-4">
          <Link to="/contracts" className="text-ink-faint font-mono text-xs hover:underline">&larr; Back to Contracts</Link>
          <h1 className="font-masthead text-2xl text-ivory-surface mt-2">
            {contract.title || 'Untitled Contract'}
          </h1>
          {contract.supplier && (
            <p className="text-ink-faint mt-1 font-mono text-sm">{contract.supplier}</p>
          )}
        </div>
      </section>

      {/* Receipt Card */}
      <section className="max-w-[800px] mx-auto px-4 py-8">
        <div className="border border-ink-deep bg-ivory-surface">
          {/* Receipt header */}
          <div className="border-b-[3px] border-ink-deep px-6 py-4 bg-cream-page">
            <div className="font-masthead text-lg text-ink-deep">CONTRACT DETAILS</div>
            <div className="font-mono text-xs text-ink-faint mt-1">CONTRACT #{contract.id}</div>
          </div>

          {/* Receipt rows */}
          <div className="divide-y divide-ink-mid/20">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between px-6 py-3">
                <span className="font-mono text-xs text-ink-muted uppercase tracking-wider">{label}</span>
                <span className="font-mono text-sm text-ink-deep text-right max-w-[60%] break-words">
                  {value != null ? String(value) : '-'}
                </span>
              </div>
            ))}
          </div>

          {/* Receipt footer */}
          <div className="border-t-[3px] border-ink-deep px-6 py-4 bg-cream-page">
            <div className="flex justify-between items-center">
              <span className="font-mono text-xs text-ink-muted">GRAND TOTAL</span>
              <span className="font-masthead text-xl text-ink-deep">
                {contract.amount ? formatNaira(contract.amount) : '-'}
              </span>
            </div>
          </div>
        </div>

        {/* Source link */}
        {srcUrl && (
          <div className="mt-6 border border-ink-deep p-4">
            <div className="text-label-caps text-ink-muted mb-1">SOURCE</div>
            <a
              href={srcUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-sm text-oxblood underline underline-offset-2 break-all"
            >
              {srcUrl}
            </a>
          </div>
        )}
      </section>
    </div>
  )
}
