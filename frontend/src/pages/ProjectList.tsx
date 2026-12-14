import { useState, useEffect } from 'react';
import { fetchProjects, fetchProjectStats, type Project } from '../lib/api';

export default function ProjectListPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'incomplete' | 'completed'>('all');

  useEffect(() => {
    async function loadData() {
      try {
        const [data, stats] = await Promise.allSettled([fetchProjects(), fetchProjectStats()]);
        if (data.status === 'fulfilled') setProjects(data.value);
        if (stats.status === 'fulfilled') setTotal(stats.value.total_projects);
      } catch (err) {
        console.error('Failed to load projects:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const formatNaira = (amount: number) => {
    if (amount >= 1e12) return `₦${(amount / 1e12).toFixed(1)}T`;
    if (amount >= 1e9) return `₦${(amount / 1e9).toFixed(1)}B`;
    if (amount >= 1e6) return `₦${(amount / 1e6).toFixed(1)}M`;
    return `₦${amount.toLocaleString()}`;
  };

  const isCompleted = (p: Project) => p.status === 'completed' || p.status === 'complete';

  const filteredProjects = projects.filter(p => {
    if (statusFilter === 'all') return true;
    return statusFilter === 'completed' ? isCompleted(p) : !isCompleted(p);
  });

  return (
    <div className="min-h-screen bg-cream-page">
      {/* Header */}
      <section className="border-b border-edge bg-ivory-surface py-8">
        <div className="max-w-[1200px] mx-auto px-4">
          <h1 className="font-masthead text-3xl text-ink-deep">Capital projects</h1>
          <p className="text-ink-muted mt-2">
            Tracked government projects, by state and ministry.
          </p>
        </div>
      </section>

      {/* Filters */}
      <section className="border-b border-edge bg-ivory-surface">
        <div className="max-w-[1200px] mx-auto px-4 flex gap-1">
          {(['all', 'incomplete', 'completed'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setStatusFilter(f)}
              className={`px-3 py-3 text-sm border-b-2 -mb-px transition-colors ${
                statusFilter === f
                  ? 'text-ink-deep font-semibold border-forest'
                  : 'text-ink-muted border-transparent hover:text-ink-deep'
              }`}
            >
              {f === 'all' ? 'All' : f === 'incomplete' ? 'Incomplete' : 'Completed'}
            </button>
          ))}
        </div>
      </section>

      {/* Results */}
      <section className="max-w-[1200px] mx-auto px-4 py-8">
        {loading ? (
          <div className="text-center py-16">
            <div className="text-data-lg text-ink-deep">Loading project data...</div>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="text-center py-16 border border-edge bg-ivory-surface">
            <div className="text-data-sm text-ink-muted">No projects found</div>
          </div>
        ) : (
          <>
            <div className="text-data-sm text-ink-muted mb-4">
              Showing {filteredProjects.length} of {(total ?? projects.length).toLocaleString()} projects
            </div>
            
            <div className="border border-edge bg-ivory-surface overflow-x-auto">
              <table className="w-full text-left text-data-sm zebra-stripe">
                <thead>
                  <tr className="border-b-2 border-edge bg-cream-page">
                    <th className="py-3 px-4 text-label-caps text-ink-deep font-normal">Project ID</th>
                    <th className="py-3 px-4 text-label-caps text-ink-deep font-normal">Title</th>
                    <th className="py-3 px-4 text-label-caps text-ink-deep font-normal">Ministry</th>
                    <th className="py-3 px-4 text-label-caps text-ink-deep font-normal">State</th>
                    <th className="py-3 px-4 text-label-caps text-ink-deep font-normal text-right">Allocated</th>
                    <th className="py-3 px-4 text-label-caps text-ink-deep font-normal text-right">Spent</th>
                    <th className="py-3 px-4 text-label-caps text-ink-deep font-normal text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProjects.map((p) => {
                    const done = isCompleted(p);
                    
                    return (
                      <tr key={p.id} className="border-b border-selection hover:bg-selection">
                        <td className="py-3 px-4 font-mono text-ink-muted">{p.id}</td>
                        <td className="py-3 px-4 text-ink-deep">{p.title || 'Untitled'}</td>
                        <td className="py-3 px-4 text-ink-muted">{p.mda_name || 'N/A'}</td>
                        <td className="py-3 px-4 text-ink-muted">{p.state || 'N/A'}</td>
                        <td className="py-3 px-4 text-right font-mono">{formatNaira(p.budget_allocated || 0)}</td>
                        <td className="py-3 px-4 text-right font-mono">{formatNaira(p.spent || 0)}</td>
                        <td className={`py-3 px-4 text-center font-mono ${done ? 'text-forest' : 'text-oxblood'}`}>
                          {done ? 'COMPLETED' : 'INCOMPLETE'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Export */}
      <section className="border-t border-edge bg-cream-page py-6">
        <div className="max-w-[1200px] mx-auto px-4 flex gap-0 divide-x divide-edge">
          <button className="px-4 py-2 text-nav-label text-ink-deep hover:bg-selection transition-colors">
            EXPORT CSV
          </button>
          <button className="px-4 py-2 text-nav-label text-ink-deep hover:bg-selection transition-colors">
            EXPORT JSON
          </button>
        </div>
      </section>
    </div>
  );
}
