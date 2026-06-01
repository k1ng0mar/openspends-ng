import { useState, useEffect, useMemo } from 'react';
import { fetchProjects, formatNaira, type Project } from '../lib/api';

type SortKey = 'count' | 'allocated' | 'spent' | 'variance';
type PageSize = 50 | 100 | 250 | 500 | 1000;

export default function AnalyticsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortKey, setSortKey] = useState<SortKey>('allocated');
  const [sortAsc, setSortAsc] = useState(false);
  const [pageSize, setPageSize] = useState<PageSize>(50);
  const [page, setPage] = useState(1);

  useEffect(() => {
    async function loadData() {
      try {
        const data = await fetchProjects();
        setProjects(data);
      } catch (err) {
        console.error('Failed to load analytics data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const totalBudget = useMemo(
    () => projects.reduce((acc, p) => acc + (p.budget_allocated || 0), 0),
    [projects]
  );
  const totalSpent = useMemo(
    () => projects.reduce((acc, p) => acc + (p.spent || 0), 0),
    [projects]
  );

  // Group by MDA
  const mdaRows = useMemo(() => {
    const stats: Record<string, { allocated: number; spent: number; count: number }> = {};
    for (const p of projects) {
      const mda = p.mda_name || 'Unknown';
      if (!stats[mda]) stats[mda] = { allocated: 0, spent: 0, count: 0 };
      stats[mda].allocated += p.budget_allocated || 0;
      stats[mda].spent += p.spent || 0;
      stats[mda].count += 1;
    }
    return Object.entries(stats);
  }, [projects]);

  // Sort MDA rows
  const sortedRows = useMemo(() => {
    const sorted = [...mdaRows];
    sorted.sort((a, b) => {
      const aStat = a[1];
      const bStat = b[1];
      let cmp = 0;
      switch (sortKey) {
        case 'count':
          cmp = aStat.count - bStat.count;
          break;
        case 'allocated':
          cmp = aStat.allocated - bStat.allocated;
          break;
        case 'spent':
          cmp = aStat.spent - bStat.spent;
          break;
        case 'variance': {
          const aVar = aStat.allocated > 0
            ? Math.abs((aStat.spent - aStat.allocated) / aStat.allocated)
            : 0;
          const bVar = bStat.allocated > 0
            ? Math.abs((bStat.spent - bStat.allocated) / bStat.allocated)
            : 0;
          cmp = aVar - bVar;
          break;
        }
      }
      return sortAsc ? cmp : -cmp;
    });
    return sorted;
  }, [mdaRows, sortKey, sortAsc]);

  // Paginate
  const pageRows = sortedRows.slice(0, page * pageSize);
  const showingAll = page * pageSize >= sortedRows.length;

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const SortIcon = ({ column }: { column: SortKey }) => {
    if (sortKey !== column) return <span className="ml-1 text-ink-faint">&#x2195;</span>;
    return <span className="ml-1">{sortAsc ? '\u25B2' : '\u25BC'}</span>;
  };

  return (
    <div className="min-h-screen bg-cream-page">
      {/* Header */}
      <section className="border-b-[3px] border-ink-deep bg-ink-deep py-8">
        <div className="max-w-[1200px] mx-auto px-4">
          <div className="text-label-caps text-ink-faint mb-2">VARIANCE AUDIT</div>
          <h1 className="font-masthead text-3xl text-ivory-surface">Analysis Dashboard</h1>
          <p className="text-ink-faint mt-2">
            Budget vs spending variance, ministry comparisons, and fiscal breakdowns.
          </p>
        </div>
      </section>

      {loading ? (
        <div className="text-center py-16">
          <div className="text-data-lg text-ink-deep">Loading analytics...</div>
        </div>
      ) : (
        <>
          {/* Summary Stats */}
          <section className="border-b border-ink-deep bg-ivory-surface">
            <div className="max-w-[1200px] mx-auto px-4 py-8">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-0 divide-x divide-y md:divide-y-0 divide-ink-deep">
                <div className="p-6">
                  <div className="text-label-caps text-ink-muted mb-2">Total Tracked</div>
                  <div className="text-data-lg text-ink-deep">{projects.length}</div>
                  <div className="text-data-sm text-ink-faint mt-1">projects</div>
                </div>
                <div className="p-6">
                  <div className="text-label-caps text-ink-muted mb-2">Total Allocated</div>
                  <div className="text-data-lg text-ink-deep">{formatNaira(totalBudget)}</div>
                  <div className="text-data-sm text-ink-faint mt-1">across all MDAs</div>
                </div>
                <div className="p-6">
                  <div className="text-label-caps text-ink-muted mb-2">Total Spent</div>
                  <div className="text-data-lg text-ink-deep">{formatNaira(totalSpent)}</div>
                  <div className="text-data-sm text-ink-faint mt-1">actual expenditure</div>
                </div>
              </div>
            </div>
          </section>

          {/* MDA Breakdown */}
          <section className="max-w-[1200px] mx-auto px-4 py-8">
            {/* Controls row */}
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-masthead text-xl text-ink-deep">Ministry Breakdown</h2>
              <div className="flex items-center gap-3">
                <span className="text-label-caps text-ink-muted">Rows:</span>
                <select
                  value={pageSize}
                  onChange={(e) => { setPageSize(Number(e.target.value) as PageSize); setPage(1) }}
                  className="border border-ink-deep bg-ivory-surface px-3 py-1 font-mono text-xs text-ink-deep"
                >
                  {[50, 100, 250, 500, 1000].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                  <option value={sortedRows.length}>All ({sortedRows.length})</option>
                </select>
              </div>
            </div>

            <div className="border border-ink-deep bg-ivory-surface overflow-x-auto">
              <table className="w-full text-left text-data-sm zebra-stripe">
                <thead>
                  <tr className="border-b-[3px] border-ink-deep bg-cream-page">
                    <th className="py-3 px-4 text-label-caps text-ink-deep font-normal">Ministry / Agency</th>
                    <th
                      className="py-3 px-4 text-label-caps text-ink-deep font-normal text-right cursor-pointer hover:bg-selection"
                      onClick={() => handleSort('count')}
                    >
                      Projects<SortIcon column="count" />
                    </th>
                    <th
                      className="py-3 px-4 text-label-caps text-ink-deep font-normal text-right cursor-pointer hover:bg-selection"
                      onClick={() => handleSort('allocated')}
                    >
                      Allocated<SortIcon column="allocated" />
                    </th>
                    <th
                      className="py-3 px-4 text-label-caps text-ink-deep font-normal text-right cursor-pointer hover:bg-selection"
                      onClick={() => handleSort('spent')}
                    >
                      Spent<SortIcon column="spent" />
                    </th>
                    <th
                      className="py-3 px-4 text-label-caps text-ink-deep font-normal text-right cursor-pointer hover:bg-selection"
                      onClick={() => handleSort('variance')}
                    >
                      Variance<SortIcon column="variance" />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map(([mda, stats]) => {
                    const v = stats.allocated > 0 
                      ? ((stats.spent - stats.allocated) / stats.allocated * 100).toFixed(1)
                      : '0.0';
                    const isOver = parseFloat(v) > 0;
                    
                    return (
                      <tr key={mda} className="border-b border-selection hover:bg-selection">
                        <td className="py-3 px-4 text-ink-deep">{mda}</td>
                        <td className="py-3 px-4 text-right font-mono">{stats.count}</td>
                        <td className="py-3 px-4 text-right font-mono">{formatNaira(stats.allocated)}</td>
                        <td className="py-3 px-4 text-right font-mono">{formatNaira(stats.spent)}</td>
                        <td className={`py-3 px-4 text-right font-mono ${isOver ? 'text-oxblood' : 'text-forest'}`}>
                          {isOver ? '+' : ''}{v}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="mt-6 flex justify-between items-center text-sm text-ink-mid">
              <span>
                Showing {pageRows.length} of {sortedRows.length} ministries
              </span>
              <div className="flex gap-2 items-center">
                {!showingAll && page * pageSize < sortedRows.length && (
                  <button
                    onClick={() => setPage(p => p + 1)}
                    className="px-3 py-1 border border-ink-mid font-mono text-xs"
                  >
                    Load More ({Math.min(pageSize, sortedRows.length - page * pageSize)})
                  </button>
                )}
                {page > 1 && (
                  <button
                    onClick={() => setPage(1)}
                    className="px-3 py-1 border border-ink-mid font-mono text-xs"
                  >
                    Show Less
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Charts Placeholder */}
          <section className="max-w-[1200px] mx-auto px-4 py-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-0 divide-y md:divide-y-0 md:divide-x divide-ink-deep">
              <div className="p-6 border border-ink-deep bg-ivory-surface">
                <div className="text-label-caps text-ink-muted mb-4">Budget vs Spending</div>
                <div className="h-48 bg-cream-page border border-selection flex items-center justify-center">
                  <span className="text-data-sm text-ink-faint">Chart visualization pending</span>
                </div>
              </div>
              <div className="p-6 border border-ink-deep bg-ivory-surface">
                <div className="text-label-caps text-ink-muted mb-4">State Distribution</div>
                <div className="h-48 bg-cream-page border border-selection flex items-center justify-center">
                  <span className="text-data-sm text-ink-faint">Chart visualization pending</span>
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
