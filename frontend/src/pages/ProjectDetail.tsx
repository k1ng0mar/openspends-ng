import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { fetchProject, formatNaira, stateName, sourceUrl, type Project } from '../lib/api'

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [project, setProject] = useState<Project | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    setLoading(true)
    fetchProject(Number(id))
      .then(setProject)
      .catch((err) => setError(err?.response?.data?.detail || 'Project not found'))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) {
    return (
      <div className="min-h-screen">
        <section className="border-b-[3px] border-ink-deep bg-ink-deep py-6">
          <div className="max-w-[800px] mx-auto px-4">
            <div className="text-ink-faint mt-2">Loading project record...</div>
          </div>
        </section>
      </div>
    )
  }

  if (error || !project) {
    return (
      <div className="min-h-screen">
        <section className="border-b-[3px] border-ink-deep bg-ink-deep py-6">
          <div className="max-w-[800px] mx-auto px-4">
            <h1 className="font-masthead text-3xl text-ivory-surface">Project Not Found</h1>
            <p className="text-ink-faint mt-2">{error || 'No project found with that ID'}</p>
            <Link to="/projects" className="text-ink-faint underline mt-4 inline-block">&larr; Back to projects</Link>
          </div>
        </section>
      </div>
    )
  }

  const srcUrl = sourceUrl(project.source || '')
  const variance = project.budget_allocated && project.spent
    ? ((project.spent - project.budget_allocated) / project.budget_allocated * 100).toFixed(1)
    : null

  const rows: [string, string | number | null][] = [
    ['Project ID', project.id],
    ['Title', project.title],
    ['Ministry', project.mda_name || '-'],
    ['State', project.state || stateName(project.state_id)],
    ['Contractor', project.contractor],
    ['Status', project.status],
    ['Start Date', project.start_date ? project.start_date.slice(0, 10) : '-'],
    ['End Date', project.end_date ? project.end_date.slice(0, 10) : '-'],
    ['Budget Allocated', project.budget_allocated ? formatNaira(project.budget_allocated) : '-'],
    ['Spent', project.spent ? formatNaira(project.spent) : '-'],
    ['Variance', variance ? `${variance}%` : '-'],
    ['Source', project.source],
  ]

  return (
    <div className="min-h-screen">
      {/* Header */}
      <section className="border-b-[3px] border-ink-deep bg-ink-deep py-6">
        <div className="max-w-[800px] mx-auto px-4">
          <Link to="/projects" className="text-ink-faint font-mono text-xs hover:underline">&larr; Back to Projects</Link>
          <h1 className="font-masthead text-2xl text-ivory-surface mt-2">
            {project.title || 'Untitled Project'}
          </h1>
          {project.mda_name && (
            <p className="text-ink-faint mt-1 font-mono text-sm">{project.mda_name}</p>
          )}
        </div>
      </section>

      {/* Receipt Card */}
      <section className="max-w-[800px] mx-auto px-4 py-8">
        <div className="border border-ink-deep bg-ivory-surface">
          {/* Receipt header */}
          <div className="border-b-[3px] border-ink-deep px-6 py-4 bg-cream-page">
            <div className="font-masthead text-lg text-ink-deep">PROJECT DETAILS</div>
            <div className="font-mono text-xs text-ink-faint mt-1">PROJECT #{project.id}</div>
          </div>

          {/* Receipt rows */}
          <div className="divide-y divide-ink-mid/20">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between px-6 py-3">
                <span className="font-mono text-xs text-ink-muted uppercase tracking-wider">{label}</span>
                <span
                  className={`font-mono text-sm text-right max-w-[60%] break-words ${
                    label === 'Variance' && variance && Math.abs(parseFloat(variance)) > 10
                      ? 'text-oxblood'
                      : 'text-ink-deep'
                  }`}
                >
                  {value != null ? String(value) : '-'}
                </span>
              </div>
            ))}
          </div>

          {/* Receipt footer */}
          <div className="border-t-[3px] border-ink-deep px-6 py-4 bg-cream-page">
            <div className="flex justify-between items-center">
              <span className="font-mono text-xs text-ink-muted">BUDGET ALLOCATED</span>
              <span className="font-masthead text-xl text-ink-deep">
                {project.budget_allocated ? formatNaira(project.budget_allocated) : '-'}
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
